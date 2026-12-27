'use server';

import crypto from 'node:crypto';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { createSandboxClient, graphHost } from '@/lib/ig/graph';
import { sendMail } from '@/lib/ig/mail';
import {
  addConversationNote,
  assignConversation,
  labelConversation,
  receiveDirectMessage,
  replyToConversation,
} from '@/lib/ig/inbox';
import { addLaunchGroup, createLaunch } from '@/lib/ig/launch';
import { publishDueGroupPosts, scheduleGroupPost } from '@/lib/ig/nurture';
import {
  refreshWorkspaceOccupancy,
} from '@/lib/wa/runtime';
import type { GroupMediaKind } from '@/lib/ig/types';
import { processComment, publishDuePosts } from '@/lib/ig/pipeline';
import {
  encryptSecret,
  hashPassword,
  hashToken,
  signSession,
  verifyPassword,
} from '@/lib/ig/secrets';
import { getStore } from '@/lib/ig/store';
import { canChangePlatformName } from '@/lib/ig/platform';
import { signupAllowed } from '@/lib/ig/production';
import { retryFailedPosts, schedulePosts } from '@/lib/ig/posts';
import { isHttpUrl } from '@/lib/ig/templates';
import { numberForAccount } from '@/lib/wa/whatsapp';
import type {
  Accent,
  AutomationDestination,
  AutomationKind,
  AutomationScope,
  DmFormat,
  LoginHost,
  MatchMode,
  MediaKind,
  OperatorRole,
  WorkspaceRole,
} from '@/lib/ig/types';
import {
  acceptWorkspaceInvite,
  canAccessWorkspace,
  canConnectNumber,
  canCreateLaunch,
  canReplyInbox,
  createWorkspace,
  renameWorkspace,
  defaultWorkspaceId,
  provisionOperator,
} from '@/lib/ig/workspace';

import {
  SESSION_COOKIE,
  accessTokenOf,
  clientFor,
  platformName,
  requestOrigin,
  requireAdmin,
  requirePanel,
  requireTeamManager,
  saoPauloInputToIso,
  sessionCookieOptions,
} from './server';

function denyIf(
  allowed: boolean,
  path: string,
  message: string
): void {
  if (!allowed) redirect(withQuery(path, 'erro', message));
}

function withQuery(path: string, key: string, value: string): string {
  return `${path}?${new URLSearchParams({ [key]: value }).toString()}`;
}

function clean(value: FormDataEntryValue | null, max = 500): string {
  return String(value ?? '')
    .trim()
    .slice(0, max);
}

async function setSession(
  operatorId: string,
  accountId: string | null,
  workspaceId: string | null = null
) {
  const jar = await cookies();
  const resolvedWorkspace =
    workspaceId ||
    getStore().read((db) => {
      const operator = db.operators.find((item) => item.id === operatorId);
      return operator ? defaultWorkspaceId(db, operator) : null;
    });
  jar.set(
    SESSION_COOKIE,
    signSession(operatorId, accountId, resolvedWorkspace),
    sessionCookieOptions()
  );
}

function workspaceRoleOf(value: string): WorkspaceRole | null {
  return value === 'owner' ||
    value === 'manager' ||
    value === 'agent' ||
    value === 'viewer'
    ? value
    : null;
}

export async function signup(formData: FormData) {
  const name = clean(formData.get('name'), 80);
  const email = clean(formData.get('email'), 160).toLowerCase();
  const password = String(formData.get('password') ?? '');
  if (name.length < 2) redirect('/cadastro?erro=Informe+seu+nome');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect('/cadastro?erro=E-mail+inválido');
  }
  if (password.length < 8) {
    redirect('/cadastro?erro=A+senha+precisa+ter+8+caracteres');
  }

  const store = getStore();
  if (!store.read((db) => signupAllowed(db.operators.length))) {
    redirect(
      withQuery('/cadastro', 'erro', 'O cadastro é feito somente por convite')
    );
  }
  const taken = store.read((db) =>
    db.operators.some((item) => item.email === email)
  );
  if (taken) redirect('/cadastro?erro=Já+existe+uma+conta+com+esse+e-mail');

  const now = new Date().toISOString();
  const isFirst = store.read((db) => db.operators.length === 0);
  const operator = {
    id: crypto.randomUUID(),
    name,
    email,
    passwordHash: hashPassword(password),
    role: (isFirst ? 'admin' : 'member') as OperatorRole,
    createdAt: now,
  };
  const provisioned = await store.transaction((db) => {
    if (!signupAllowed(db.operators.length)) return null;
    db.operators.push(operator);
    return provisionOperator(db, operator, now);
  });
  if (!provisioned) {
    redirect(
      withQuery('/cadastro', 'erro', 'O cadastro é feito somente por convite')
    );
  }
  await setSession(operator.id, provisioned.accountId, provisioned.workspaceId);
  redirect('/');
}

export async function login(formData: FormData) {
  const email = clean(formData.get('email'), 160).toLowerCase();
  const password = String(formData.get('password') ?? '');
  const operator = getStore().read(
    (db) => db.operators.find((item) => item.email === email) ?? null
  );
  if (!operator || !verifyPassword(password, operator.passwordHash)) {
    redirect('/entrar?erro=E-mail+ou+senha+incorretos');
  }
  const session = getStore().read((db) => {
    const workspaceId = defaultWorkspaceId(db, operator);
    const accountId =
      db.settings.find((item) => item.workspaceId === workspaceId && !item.archivedAt)?.id ?? null;
    return { workspaceId, accountId };
  });
  await setSession(operator.id, session.accountId, session.workspaceId);
  if (operator.role === 'admin') {
    const count = getStore().read((db) => db.workspaces.length);
    if (count > 1) redirect('/workspaces');
  }
  redirect('/');
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect('/entrar');
}

export async function requestPasswordReset(formData: FormData) {
  const email = clean(formData.get('email'), 160).toLowerCase();
  const origin = await requestOrigin();
  const name = platformName();
  const operator = getStore().read(
    (db) => db.operators.find((item) => item.email === email) ?? null
  );
  if (operator) {
    const token = crypto.randomBytes(24).toString('base64url');
    const now = new Date();
    await getStore().transaction((db) => {
      db.passwordResets = db.passwordResets.filter(
        (item) => item.operatorId !== operator.id || item.usedAt
      );
      db.passwordResets.push({
        id: crypto.randomUUID(),
        operatorId: operator.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
        usedAt: null,
        createdAt: now.toISOString(),
      });
    });
    await sendMail({
      to: operator.email,
      subject: `Redefinir senha — ${name}`,
      text: `Olá, ${operator.name}.\n\nPara criar uma nova senha no ${name}, abra:\n${origin}/redefinir-senha?token=${token}\n\nO link vale por uma hora.`,
    });
  }
  redirect(
    '/esqueci-senha?aviso=Se+esse+e-mail+existir,+enviamos+um+link+de+redefinição'
  );
}

export async function resetPassword(formData: FormData) {
  const token = clean(formData.get('token'), 120);
  const password = String(formData.get('password') ?? '');
  if (password.length < 8) {
    redirect(
      withQuery('/redefinir-senha', 'erro', 'A senha precisa ter 8 caracteres') +
        `&token=${encodeURIComponent(token)}`
    );
  }
  const tokenHash = hashToken(token);
  const now = new Date();
  const result = await getStore().transaction((db) => {
    const row = db.passwordResets.find(
      (item) =>
        item.tokenHash === tokenHash &&
        !item.usedAt &&
        new Date(item.expiresAt).getTime() >= now.getTime()
    );
    if (!row) return null;
    const operator = db.operators.find((item) => item.id === row.operatorId);
    if (!operator) return null;
    operator.passwordHash = hashPassword(password);
    row.usedAt = now.toISOString();
    return operator.id;
  });
  if (!result) {
    redirect('/redefinir-senha?erro=Link+inválido+ou+vencido');
  }
  redirect('/entrar?aviso=Senha+atualizada.+Entre+com+a+nova+senha');
}

export async function inviteMember(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  requireTeamManager(operator, workspace.id);
  const email = clean(formData.get('email'), 160).toLowerCase();
  const role = workspaceRoleOf(clean(formData.get('role'), 20));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect('/equipe?erro=E-mail+inválido');
  }
  if (!role || role === 'owner') {
    redirect('/equipe?erro=Papel+inválido');
  }
  const already = getStore().read((db) => {
    const existing = db.operators.find((item) => item.email === email);
    if (!existing) return false;
    return db.members.some(
      (item) =>
        item.operatorId === existing.id && item.workspaceId === workspace.id
    );
  });
  if (already) redirect('/equipe?erro=Esse+e-mail+já+está+neste+workspace');

  const token = crypto.randomBytes(24).toString('base64url');
  const now = new Date();
  await getStore().transaction((db) => {
    db.invites = db.invites.filter(
      (item) =>
        item.email !== email ||
        item.acceptedAt ||
        item.workspaceId !== workspace.id
    );
    db.invites.push({
      id: crypto.randomUUID(),
      email,
      role: 'member',
      workspaceId: workspace.id,
      workspaceRole: role,
      tokenHash: hashToken(token),
      invitedBy: operator.id,
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      acceptedAt: null,
      createdAt: now.toISOString(),
    });
  });
  const origin = await requestOrigin();
  const name = platformName();
  await sendMail({
    to: email,
    subject: `Convite para o ${name}`,
    text: `${operator.name} convidou você para o ${name}.\n\nAceite em:\n${origin}/convite/${token}\n\nO convite vale por 7 dias.`,
  });
  redirect('/equipe?aviso=Convite+enviado');
}

export async function acceptInvite(formData: FormData) {
  const token = clean(formData.get('token'), 120);
  const name = clean(formData.get('name'), 80);
  const password = String(formData.get('password') ?? '');
  if (name.length < 2) {
    redirect(`/convite/${token}?erro=Informe+seu+nome`);
  }
  if (password.length < 8) {
    redirect(`/convite/${token}?erro=A+senha+precisa+ter+8+caracteres`);
  }
  const tokenHash = hashToken(token);
  const now = new Date();
  const accepted = await getStore().transaction((db) => {
    const invite = db.invites.find(
      (item) =>
        item.tokenHash === tokenHash &&
        !item.acceptedAt &&
        new Date(item.expiresAt).getTime() >= now.getTime()
    );
    if (!invite || !invite.workspaceId) return null;
    const existing = db.operators.find((item) => item.email === invite.email);
    let operator = existing ?? null;
    if (operator) {
      if (!verifyPassword(password, operator.passwordHash)) return null;
    } else {
      operator = {
        id: crypto.randomUUID(),
        name,
        email: invite.email,
        passwordHash: hashPassword(password),
        role: 'member' as OperatorRole,
        createdAt: now.toISOString(),
      };
    }
    const joined = acceptWorkspaceInvite(db, {
      operator,
      workspaceId: invite.workspaceId,
      role: invite.workspaceRole || 'agent',
      now: now.toISOString(),
    });
    invite.acceptedAt = now.toISOString();
    return { operatorId: operator.id, ...joined };
  });
  if (!accepted) redirect('/entrar?erro=Convite+inválido+ou+vencido');
  await setSession(accepted.operatorId, accepted.accountId, accepted.workspaceId);
  redirect('/');
}

export async function switchAccount(formData: FormData) {
  const { operator, workspace, accounts } = await requirePanel();
  const accountId = clean(formData.get('accountId'), 80);
  const account = accounts.find((item) => item.id === accountId);
  if (!account) redirect('/conta?erro=Conta+não+encontrada');
  await setSession(operator.id, account.id, workspace.id);
  revalidatePath('/', 'layout');
  redirect('/conta?aviso=Conta+ativa+alterada');
}

export async function switchWorkspace(formData: FormData) {
  const { operator } = await requirePanel();
  const workspaceId = clean(formData.get('workspaceId'), 80);
  const accountId = await getStore().transaction((db) => {
    if (!canAccessWorkspace(db, operator, workspaceId)) return null;
    return (
      db.settings.find((item) => item.workspaceId === workspaceId && !item.archivedAt)?.id ?? null
    );
  });
  const allowed = getStore().read((db) =>
    canAccessWorkspace(db, operator, workspaceId)
  );
  if (!allowed) redirect('/?erro=Workspace+não+encontrado');
  await setSession(operator.id, accountId, workspaceId);
  revalidatePath('/', 'layout');
  redirect('/');
}

export async function openWorkspace(formData: FormData) {
  const { operator } = await requirePanel();
  requireAdmin(operator);
  const workspaceId = clean(formData.get('workspaceId'), 80);
  const accountId = getStore().read((db) => {
    if (!canAccessWorkspace(db, operator, workspaceId)) return undefined;
    return (
      db.settings.find((item) => item.workspaceId === workspaceId && !item.archivedAt)?.id ?? null
    );
  });
  if (accountId === undefined) redirect('/workspaces?erro=Workspace+não+encontrado');
  await setSession(operator.id, accountId, workspaceId);
  revalidatePath('/', 'layout');
  redirect('/');
}

export async function createClientWorkspace(formData: FormData) {
  const { operator } = await requirePanel();
  requireAdmin(operator);
  const name = clean(formData.get('name'), 80);
  const ownerEmail = clean(formData.get('ownerEmail'), 160).toLowerCase();
  if (name.length < 2) redirect('/workspaces?erro=Dê+um+nome+ao+cliente');
  const now = new Date().toISOString();
  const created = await getStore().transaction((db) => {
    const owner =
      db.operators.find((item) => item.email === ownerEmail) ??
      db.operators.find((item) => item.id === operator.id);
    if (!owner) return null;
    const workspace = createWorkspace(db, {
      name,
      ownerId: owner.id,
      now,
      clean: true,
    });
    if (owner.id !== operator.id) {
      db.members.push({
        workspaceId: workspace.id,
        operatorId: operator.id,
        role: 'manager',
        createdAt: now,
      });
    }
    return workspace.id;
  });
  if (!created) redirect('/workspaces?erro=Dono+não+encontrado');
  redirect('/workspaces?aviso=Workspace+criado');
}

export async function updateWorkspaceName(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  const workspaceId = clean(formData.get('workspaceId'), 80);
  const name = String(formData.get('name') ?? '');
  const fromList = formData.get('returnTo') === 'workspaces';
  const path = fromList ? '/workspaces' : '/configuracoes';
  if (!fromList && workspaceId !== workspace.id) {
    redirect(withQuery(path, 'erro', 'O workspace ativo mudou. Tente novamente.'));
  }
  const error = await getStore().transaction((db) => {
    const current = db.operators.find((item) => item.id === operator.id);
    if (!current) return 'Usuário não encontrado';
    return renameWorkspace(db, {
      operator: current,
      workspaceId,
      name,
      now: new Date().toISOString(),
    });
  });
  if (error) redirect(withQuery(path, 'erro', error));
  revalidatePath('/', 'layout');
  redirect(withQuery(path, 'aviso', 'Nome do workspace atualizado'));
}

export async function addInstagramAccount(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canConnectNumber(db, operator, workspace.id)),
    '/conta',
    'Seu papel não conecta conta'
  );
  const accountName = clean(formData.get('accountName'), 80) || 'Nova conta';
  const igUsername = clean(formData.get('igUsername'), 40).replace(/^@/, '');
  const now = new Date().toISOString();
  const accountId = crypto.randomUUID();
  await getStore().transaction((db) => {
    db.settings.push({
      id: accountId,
      operatorId: operator.id,
      workspaceId: workspace.id,
      sandbox: true,
      panelTitle: db.platformName,
      accountName,
      igUsername: igUsername || 'nova.conta',
      igUserId: '',
      pageId: '',
      graphVersion: 'v23.0',
      loginHost: 'facebook',
      appId: '',
      appSecretEnc: null,
      verifyToken: `ig_${crypto.randomBytes(16).toString('hex')}`,
      accessTokenEnc: null,
      baselineReached: 0,
      createdAt: now,
      updatedAt: now,
    });
  });
  await setSession(operator.id, accountId, workspace.id);
  revalidatePath('/', 'layout');
  redirect('/configuracoes?aviso=Conta+criada.+Ajuste+as+credenciais');
}

function automationInput(formData: FormData) {
  const name = clean(formData.get('name'), 80);
  const keyword = clean(formData.get('keyword'), 120);
  const requestedDestination = clean(formData.get('destination'), 20);
  const destination: AutomationDestination =
    requestedDestination === 'launch' || requestedDestination === 'whatsapp'
      ? requestedDestination
      : 'instagram';
  const whatsappMessage = clean(formData.get('whatsappMessage'), 500);
  const launchId = clean(formData.get('launchId'), 80) || null;
  const linkUrl = clean(formData.get('linkUrl'), 400);
  const publicReplyTemplate = clean(formData.get('publicReplyTemplate'), 800);
  const dmTemplate = clean(formData.get('dmTemplate'), 1500);
  const scope = clean(formData.get('scope'), 20) as AutomationScope;
  const postId = clean(formData.get('postId'), 80);
  const kind = clean(formData.get('kind'), 20) as AutomationKind;
  const accent = clean(formData.get('accent'), 20) as Accent;
  const matchMode = clean(formData.get('matchMode'), 20) as MatchMode;
  const dmFormat = clean(formData.get('dmFormat'), 20) as DmFormat;
  const buttonTitle = clean(formData.get('buttonTitle'), 20) || 'Abrir link';
  const cardTitle = clean(formData.get('cardTitle'), 80) || 'Seu material';
  const cardImageUrl = clean(formData.get('cardImageUrl'), 400);
  const followerOnly = formData.get('followerOnly') === 'on';
  const enabled = formData.get('enabled') === 'on';

  if (name.length < 2) return { error: 'Dê um nome à automação' };
  if (!keyword) return { error: 'Informe a palavra-chave' };
  if (destination === 'instagram' && !isHttpUrl(linkUrl))
    return { error: 'O link precisa começar com http ou https' };
  if (destination === 'launch' && !launchId)
    return { error: 'Escolha o lançamento que recebe o link estável' };
  if (!publicReplyTemplate || !dmTemplate) {
    return { error: 'Preencha a resposta pública e o direct' };
  }
  if (scope !== 'one_post' && scope !== 'all_posts') {
    return { error: 'Escolha o alcance' };
  }
  if (scope === 'one_post' && !postId) {
    return { error: 'Informe o id da publicação' };
  }
  if (kind !== 'post' && kind !== 'agent') return { error: 'Tipo inválido' };
  if (accent !== 'default' && accent !== 'black')
    return { error: 'Etiqueta inválida' };
  if (matchMode !== 'contains' && matchMode !== 'exact') {
    return { error: 'Modo de correspondência inválido' };
  }
  if (
    dmFormat !== 'text' &&
    dmFormat !== 'button' &&
    dmFormat !== 'quick_reply' &&
    dmFormat !== 'card'
  ) {
    return { error: 'Formato de direct inválido' };
  }
  if (cardImageUrl && !isHttpUrl(cardImageUrl)) {
    return { error: 'A imagem do card precisa de URL http' };
  }

  return {
    error: null,
    value: {
      name,
      keyword,
      linkUrl:
        destination === 'launch'
          ? linkUrl || 'https://exemplo.com/lancamento'
          : destination === 'whatsapp'
            ? ''
            : linkUrl,
      whatsappMessage: destination === 'whatsapp' ? whatsappMessage : '',
      destination,
      launchId: destination === 'launch' ? launchId : null,
      publicReplyTemplate,
      dmTemplate,
      scope,
      postId: scope === 'one_post' ? postId : null,
      kind,
      accent,
      matchMode,
      dmFormat,
      buttonTitle,
      cardTitle,
      cardImageUrl,
      followerOnly,
      enabled,
    },
  };
}

export async function createAutomation(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/automacoes',
    'Leitura não altera automação'
  );
  const parsed = automationInput(formData);
  if (!parsed.value) {
    redirect(withQuery('/automacoes/nova', 'erro', parsed.error ?? ''));
  }
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const saved = await getStore().transaction((db) => {
    if (parsed.value.destination === 'launch') {
      const launch = db.launches.find(
        (item) =>
          item.id === parsed.value.launchId &&
          item.workspaceId === settings.workspaceId
      );
      if (!launch) return false;
    }
    if (
      parsed.value.destination === 'whatsapp' &&
      !numberForAccount(db, settings.workspaceId, settings.id)
    ) {
      return false;
    }
    db.automations.push({
      id,
      operatorId: operator.id,
      accountId: settings.id,
      thumbnailHue: Math.floor(Math.random() * 360),
      disparos: 0,
      dmsSent: 0,
      clicks: 0,
      createdAt: now,
      updatedAt: now,
      ...parsed.value,
    });
    return true;
  });
  if (!saved) {
    redirect(
      withQuery(
        '/automacoes/nova',
        'erro',
        parsed.value.destination === 'whatsapp'
          ? 'Cadastre o WhatsApp desta conta antes de usar esse destino'
          : 'Lançamento não encontrado'
      )
    );
  }
  revalidatePath('/');
  redirect('/automacoes');
}

export async function updateAutomation(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/automacoes',
    'Leitura não altera automação'
  );
  const id = clean(formData.get('id'), 80);
  const parsed = automationInput(formData);
  if (!parsed.value) {
    redirect(
      withQuery(`/automacoes/${id}/editar`, 'erro', parsed.error ?? '')
    );
  }
  const found = await getStore().transaction((db) => {
    const row = db.automations.find(
      (item) => item.id === id && item.accountId === settings.id
    );
    if (!row) return false;
    if (parsed.value.destination === 'launch') {
      const launch = db.launches.find(
        (item) =>
          item.id === parsed.value.launchId &&
          item.workspaceId === settings.workspaceId
      );
      if (!launch) return false;
    }
    if (
      parsed.value.destination === 'whatsapp' &&
      !numberForAccount(db, settings.workspaceId, settings.id)
    ) {
      return 'whatsapp' as const;
    }
    Object.assign(row, parsed.value, { updatedAt: new Date().toISOString() });
    return true;
  });
  if (found === 'whatsapp') {
    redirect(
      withQuery(
        `/automacoes/${id}/editar`,
        'erro',
        'Cadastre o WhatsApp desta conta antes de usar esse destino'
      )
    );
  }
  if (!found) redirect('/automacoes');
  revalidatePath('/');
  redirect('/automacoes');
}

export async function toggleAutomation(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/automacoes',
    'Leitura não altera automação'
  );
  const id = clean(formData.get('id'), 80);
  const enabled = clean(formData.get('enabled'), 2) === '1';
  await getStore().transaction((db) => {
    const row = db.automations.find(
      (item) => item.id === id && item.accountId === settings.id
    );
    if (!row) return;
    row.enabled = enabled;
    row.updatedAt = new Date().toISOString();
  });
  revalidatePath('/');
  revalidatePath('/automacoes');
  revalidatePath('/resultados');
}

export async function deleteAutomation(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/automacoes',
    'Leitura não altera automação'
  );
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    db.automations = db.automations.filter(
      (item) => !(item.id === id && item.accountId === settings.id)
    );
  });
  revalidatePath('/');
  redirect('/automacoes');
}

export async function simulateComment(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/',
    'Leitura não simula comentário'
  );
  const text = clean(formData.get('text'), 500);
  const username =
    clean(formData.get('username'), 40).replace(/^@/, '') || 'maria';
  const mediaId = clean(formData.get('mediaId'), 80);
  const follower = clean(formData.get('follower'), 10);
  if (!text) redirect('/?erro=Escreva+o+comentário');
  const isFollower =
    follower === 'no' ? false : follower === 'unknown' ? null : true;

  const result = await processComment(getStore(), {
    operatorId: operator.id,
    accountId: settings.id,
    comment: {
      commentId: `sim_${crypto.randomUUID()}`,
      text,
      mediaId: mediaId || null,
      mediaProductType: 'FEED',
      commenterId: `sim_${username}`,
      username,
      commentedAt: new Date().toISOString(),
      isFollower,
    },
    source: 'comments',
    now: new Date(),
    origin: await requestOrigin(),
    client: createSandboxClient(),
    hasCredentials: true,
  });

  const reason = result.event?.reason;
  const outcome = result.event?.outcome;
  if (
    result.event?.automationId &&
    (outcome === 'sent' || outcome === 'gate')
  ) {
    redirect(
      `/automacoes/${result.event.automationId}/historico?aviso=${outcome}`
    );
  }
  redirect(withQuery('/', 'aviso', reason || outcome || 'ignorado'));
}

export async function addQuestion(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/perguntas',
    'Leitura não altera pergunta'
  );
  const prompt = clean(formData.get('prompt'), 240);
  if (prompt.length < 3) redirect('/perguntas?erro=Escreva+a+pergunta');
  await getStore().transaction((db) => {
    const position = db.questions.filter(
      (item) => item.accountId === settings.id
    ).length;
    db.questions.push({
      id: crypto.randomUUID(),
      operatorId: operator.id,
      accountId: settings.id,
      prompt,
      enabled: true,
      position,
    });
  });
  revalidatePath('/perguntas');
  redirect('/perguntas');
}

export async function toggleQuestion(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/perguntas',
    'Leitura não altera pergunta'
  );
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    const row = db.questions.find(
      (item) => item.id === id && item.accountId === settings.id
    );
    if (!row) return;
    row.enabled = !row.enabled;
  });
  revalidatePath('/perguntas');
}

export async function deleteQuestion(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/perguntas',
    'Leitura não altera pergunta'
  );
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    db.questions = db.questions.filter(
      (item) => !(item.id === id && item.accountId === settings.id)
    );
  });
  revalidatePath('/perguntas');
}

export async function createPost(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/posts',
    'Leitura não publica conteúdo'
  );
  const caption = clean(formData.get('caption'), 2200);
  let imageUrl = clean(formData.get('imageUrl'), 2000);
  const videoUrl = clean(formData.get('videoUrl'), 2000);
  const extraImages = clean(formData.get('imageUrls'), 20000);
  const submittedWorkspace = clean(formData.get('workspaceId'), 80);
  if (submittedWorkspace && submittedWorkspace !== workspace.id) {
    redirect(withQuery('/posts', 'erro', 'O workspace mudou. Abra o formulário novamente.'));
  }
  if (!imageUrl && formData.get('mediaKind') === 'carousel') {
    imageUrl =
      extraImages
        .split(/[\n,]+/)
        .map((item) => item.trim())
        .find(isHttpUrl) || '';
  }
  const mediaKind = clean(formData.get('mediaKind'), 20) as MediaKind;
  const when = saoPauloInputToIso(clean(formData.get('scheduledAt'), 20));
  const kind =
    mediaKind === 'carousel' ||
    mediaKind === 'reel' ||
    mediaKind === 'story' ||
    mediaKind === 'image'
      ? mediaKind
      : 'image';
  if (kind !== 'story' && caption.length < 2) {
    redirect('/posts?erro=Escreva+a+legenda');
  }
  if (!when) redirect('/posts?erro=Data+inválida');
  if (kind === 'reel' && !isHttpUrl(videoUrl)) {
    redirect('/posts?erro=O+Reel+precisa+de+uma+URL+de+vídeo');
  }
  if (kind === 'story' && !isHttpUrl(imageUrl) && !isHttpUrl(videoUrl)) {
    redirect('/posts?erro=O+story+precisa+de+imagem+ou+vídeo');
  }
  if ((kind === 'image' || kind === 'carousel') && !isHttpUrl(imageUrl)) {
    redirect('/posts?erro=A+imagem+precisa+de+uma+URL+http');
  }
  const imageUrls = [
    imageUrl,
    ...extraImages
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter((item) => item && item !== imageUrl),
  ].filter(isHttpUrl);
  if (kind === 'carousel' && imageUrls.length < 2) {
    redirect('/posts?erro=O+carrossel+precisa+de+pelo+menos+2+imagens');
  }
  if (kind === 'carousel' && imageUrls.length > 10) {
    redirect(withQuery('/posts', 'erro', 'O carrossel aceita até 10 imagens'));
  }
  const accountIds =
    formData.get('multiple') === '1'
      ? formData.getAll('accountIds').map(String)
      : [settings.id];
  let error = '';
  let count = 0;
  try {
    count = await getStore().transaction((db) => {
      if (!canReplyInbox(db, operator, workspace.id)) {
        throw new Error('Leitura não publica conteúdo');
      }
      return schedulePosts(db, {
        workspaceId: workspace.id,
        operatorId: operator.id,
        accountIds,
        content: {
          caption,
          imageUrl: imageUrl || imageUrls[0] || '',
          imageUrls: kind === 'carousel' ? imageUrls : imageUrl ? [imageUrl] : [],
          videoUrl,
          mediaKind: kind,
          scheduledAt: when,
        },
      }).length;
    });
  } catch (err) {
    error = err instanceof Error ? err.message : 'Não foi possível agendar';
  }
  if (error) redirect(withQuery('/posts', 'erro', error));
  revalidatePath('/posts');
  redirect(
    withQuery(
      '/posts',
      'aviso',
      count === 1 ? 'Publicação agendada.' : `Publicação agendada para ${count} contas.`
    )
  );
}

async function publishWorkspacePosts(
  workspaceId: string,
  operatorId: string,
  postIds?: string[]
) {
  const accounts = getStore().read((db) =>
    db.settings.filter(
      (item) => item.workspaceId === workspaceId && !item.archivedAt
    )
  );
  for (const account of accounts) {
    const now = new Date();
    const hasDue = getStore().read((db) =>
      db.posts.some(
        (post) =>
          post.accountId === account.id &&
          post.status === 'scheduled' &&
          (!postIds || postIds.includes(post.id)) &&
          new Date(post.scheduledAt).getTime() <= now.getTime()
      )
    );
    if (!hasDue) continue;
    const token = accessTokenOf(account);
    await publishDuePosts(
      getStore(),
      operatorId,
      clientFor(account, token),
      Boolean(token),
      now,
      account.id,
      postIds
    );
  }
}

export async function publishPost(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/posts',
    'Leitura não publica conteúdo'
  );
  const id = clean(formData.get('id'), 80);
  const ready = await getStore().transaction((db) => {
    const post = db.posts.find((item) => item.id === id);
    const account = db.settings.find(
      (item) =>
        item.id === post?.accountId &&
        item.workspaceId === workspace.id &&
        !item.archivedAt
    );
    if (!post || !account || post.status === 'published') return false;
    post.status = 'scheduled';
    post.scheduledAt = new Date().toISOString();
    post.error = null;
    return true;
  });
  if (ready) await publishWorkspacePosts(workspace.id, operator.id, [id]);
  revalidatePath('/posts');
  redirect('/posts');
}

export async function retryFailedPostsAction() {
  const { operator, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/posts',
    'Leitura não publica conteúdo'
  );
  const ids = await getStore().transaction((db) =>
    retryFailedPosts(db, workspace.id, new Date().toISOString())
  );
  if (ids.length) await publishWorkspacePosts(workspace.id, operator.id, ids);
  revalidatePath('/posts');
  redirect('/posts');
}

export async function publishDue() {
  const { operator, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/posts',
    'Leitura não publica conteúdo'
  );
  await publishWorkspacePosts(workspace.id, operator.id);
  revalidatePath('/posts');
  redirect('/posts');
}

export async function deletePost(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/posts',
    'Leitura não publica conteúdo'
  );
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    const accounts = new Set(
      db.settings
        .filter((item) => item.workspaceId === workspace.id)
        .map((item) => item.id)
    );
    db.posts = db.posts.filter(
      (item) => !(item.id === id && accounts.has(item.accountId))
    );
  });
  revalidatePath('/posts');
}

export async function saveSettings(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canConnectNumber(db, operator, workspace.id)),
    '/configuracoes',
    'Seu papel não conecta número nem credencial'
  );
  const platform = clean(formData.get('platformName'), 80);
  const accountName = clean(formData.get('accountName'), 80);
  const igUsername = clean(formData.get('igUsername'), 40).replace(/^@/, '');
  const igUserId = clean(formData.get('igUserId'), 40);
  const pageId = clean(formData.get('pageId'), 40);
  const graphVersion = clean(formData.get('graphVersion'), 16) || 'v23.0';
  const loginHost = clean(formData.get('loginHost'), 20) as LoginHost;
  const appId = clean(formData.get('appId'), 40);
  const verifyToken = clean(formData.get('verifyToken'), 120);
  const appSecret = String(formData.get('appSecret') ?? '');
  const accessToken = String(formData.get('accessToken') ?? '');
  const sandbox = formData.get('sandbox') === 'on';

  const canRenamePlatform = getStore().read((db) =>
    canChangePlatformName(db, operator.id)
  );
  if (canRenamePlatform && platform.length < 2) {
    redirect('/configuracoes?erro=Dê+um+nome+à+plataforma');
  }
  if (loginHost !== 'facebook' && loginHost !== 'instagram') {
    redirect('/configuracoes?erro=Tipo+de+login+inválido');
  }
  if (!/^v\d+\.\d+$/.test(graphVersion)) {
    redirect('/configuracoes?erro=Versão+da+API+no+formato+v23.0');
  }
  if (verifyToken.length < 8) {
    redirect(
      '/configuracoes?erro=O+token+de+verificação+precisa+ter+8+caracteres'
    );
  }

  await getStore().transaction((db) => {
    const row = db.settings.find((item) => item.id === settings.id);
    if (!row) return;
    if (canChangePlatformName(db, operator.id)) {
      db.platformName = platform;
      for (const item of db.settings) item.panelTitle = platform;
    }
    row.accountName = accountName;
    row.igUsername = igUsername;
    row.igUserId = igUserId;
    row.pageId = pageId;
    row.graphVersion = graphVersion;
    row.loginHost = loginHost;
    row.appId = appId;
    row.verifyToken = verifyToken;
    row.sandbox = sandbox;
    row.updatedAt = new Date().toISOString();
    if (appSecret.trim()) row.appSecretEnc = encryptSecret(appSecret.trim());
    if (accessToken.trim())
      row.accessTokenEnc = encryptSecret(accessToken.trim());
  });
  revalidatePath('/', 'layout');
  revalidatePath('/entrar');
  revalidatePath('/cadastro');
  redirect('/configuracoes?aviso=salvo');
}

export async function clearCredentials() {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canConnectNumber(db, operator, workspace.id)),
    '/configuracoes',
    'Seu papel não conecta número nem credencial'
  );
  await getStore().transaction((db) => {
    const row = db.settings.find((item) => item.id === settings.id);
    if (!row) return;
    row.appSecretEnc = null;
    row.accessTokenEnc = null;
    row.updatedAt = new Date().toISOString();
  });
  revalidatePath('/configuracoes');
  redirect('/configuracoes?aviso=credenciais_removidas');
}

export async function testConnection(formData?: FormData) {
  const panel = await requirePanel();
  const { operator, workspace } = panel;
  denyIf(
    getStore().read((db) => canConnectNumber(db, operator, workspace.id)),
    '/conta',
    'Seu papel não conecta conta'
  );
  const requested = formData ? clean(formData.get('accountId'), 80) : '';
  const settings = requested
    ? panel.accounts.find((item) => item.id === requested)
    : panel.settings;
  if (!settings) return redirect('/conta?erro=Conta+não+encontrada');
  if (settings.sandbox) {
    redirect(
      '/conta?aviso=Modo+demonstração:+a+conta+é+local+e+não+chama+a+Meta'
    );
  }
  const token = accessTokenOf(settings);
  if (!token || !settings.igUserId) {
    redirect('/conta?erro=Cole+o+token+e+o+id+da+conta+em+Configurações');
  }
  const url = new URL(
    `${graphHost(settings.loginHost)}/${settings.graphVersion}/${settings.igUserId}`
  );
  url.searchParams.set('fields', 'id,username');
  let aviso = '';
  let erro = '';
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await response.json()) as {
      username?: string;
      error?: { message?: string };
    };
    if (!response.ok) {
      erro = (json.error?.message || 'A Meta recusou a consulta').slice(0, 180);
    } else {
      const time = new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date());
      aviso = `Conexão verificada com @${json.username || settings.igUsername} às ${time}.`;
    }
  } catch (error) {
    erro = (error instanceof Error ? error.message : 'Falha de rede').slice(
      0,
      180
    );
  }
  if (erro) redirect(withQuery('/conta', 'erro', erro));
  redirect(withQuery('/conta', 'aviso', aviso));
}

export async function createLaunchAction(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  const allowed = getStore().read((db) =>
    canCreateLaunch(db, operator, workspace.id)
  );
  if (!allowed) {
    redirect(withQuery('/lancamentos', 'erro', 'Seu papel não cria lançamento'));
  }
  const name = clean(formData.get('name'), 80);
  const capacity = Number(clean(formData.get('capacity'), 8) || '100');
  const margin = Number(clean(formData.get('margin'), 8) || '0');
  if (name.length < 2) {
    redirect(withQuery('/lancamentos', 'erro', 'Dê um nome ao lançamento'));
  }
  if (!Number.isFinite(capacity) || capacity < 1) {
    redirect(withQuery('/lancamentos', 'erro', 'A capacidade precisa ser pelo menos 1'));
  }
  const id = await getStore().transaction((db) => {
    const launch = createLaunch(db, {
      workspaceId: workspace.id,
      accountId: settings.id,
      operatorId: operator.id,
      name,
      capacity,
      margin: Number.isFinite(margin) ? margin : 0,
      now: new Date().toISOString(),
    });
    return launch.id;
  });
  revalidatePath('/lancamentos');
  revalidatePath('/workspaces');
  redirect(`/lancamentos/${id}`);
}

export async function addLaunchGroupAction(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  const allowed = getStore().read((db) =>
    canCreateLaunch(db, operator, workspace.id)
  );
  if (!allowed) {
    redirect(withQuery('/lancamentos', 'erro', 'Seu papel não cadastra grupo'));
  }
  const launchId = clean(formData.get('launchId'), 80);
  const name = clean(formData.get('name'), 80);
  const inviteUrl = clean(formData.get('inviteUrl'), 400);
  if (!name) {
    redirect(withQuery(`/lancamentos/${launchId}`, 'erro', 'Dê um nome ao grupo'));
  }
  if (!isHttpUrl(inviteUrl)) {
    redirect(
      withQuery(`/lancamentos/${launchId}`, 'erro', 'O convite precisa ser um link http')
    );
  }
  const saved = await getStore().transaction((db) => {
    const launch = db.launches.find(
      (item) => item.id === launchId && item.workspaceId === workspace.id
    );
    if (!launch) return false;
    addLaunchGroup(db, {
      launchId,
      name,
      inviteUrl,
      now: new Date().toISOString(),
    });
    return true;
  });
  if (!saved) redirect('/lancamentos');
  revalidatePath(`/lancamentos/${launchId}`);
  redirect(`/lancamentos/${launchId}?aviso=Grupo+cadastrado`);
}

export async function scheduleGroupPostAction(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  const allowed = getStore().read((db) =>
    canCreateLaunch(db, operator, workspace.id)
  );
  if (!allowed) {
    redirect(withQuery('/grupos', 'erro', 'Seu papel não programa conteúdo'));
  }
  const launchId = clean(formData.get('launchId'), 80);
  const body = clean(formData.get('body'), 2000);
  const mediaKind = clean(formData.get('mediaKind'), 20) as GroupMediaKind;
  const mediaUrl = clean(formData.get('mediaUrl'), 400);
  const scheduled = saoPauloInputToIso(clean(formData.get('scheduledAt'), 40));
  if (!body) redirect(withQuery('/grupos', 'erro', 'Escreva o conteúdo'));
  if (
    mediaKind !== 'text' &&
    mediaKind !== 'image' &&
    mediaKind !== 'audio' &&
    mediaKind !== 'video' &&
    mediaKind !== 'file'
  ) {
    redirect(withQuery('/grupos', 'erro', 'Tipo de conteúdo inválido'));
  }
  if (mediaKind !== 'text' && mediaUrl && !isHttpUrl(mediaUrl)) {
    redirect(withQuery('/grupos', 'erro', 'A mídia precisa de URL http'));
  }
  if (!scheduled) {
    redirect(withQuery('/grupos', 'erro', 'Informe o horário'));
  }
  const saved = await getStore().transaction((db) =>
    Boolean(
      scheduleGroupPost(db, {
        workspaceId: workspace.id,
        launchId,
        operatorId: operator.id,
        body,
        mediaKind,
        mediaUrl,
        scheduledAt: scheduled,
        now: new Date().toISOString(),
      })
    )
  );
  if (!saved) redirect(withQuery('/grupos', 'erro', 'Lançamento não encontrado'));
  revalidatePath('/grupos');
  redirect('/grupos?aviso=Conteúdo+programado');
}

export async function publishDueGroupPostsAction() {
  const { operator, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canCreateLaunch(db, operator, workspace.id)),
    '/grupos',
    'Seu papel não envia conteúdo de grupo'
  );
  const { sendGroupPost } = await import('@/lib/wa/runtime');
  await publishDueGroupPosts(
    getStore(),
    new Date(),
    sendGroupPost,
    workspace.id
  );
  revalidatePath('/grupos');
  redirect('/grupos?aviso=Envios+vencidos+processados');
}

export async function simulateDirectAction(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  denyIf(
    getStore().read((db) => canReplyInbox(db, operator, workspace.id)),
    '/conversas',
    'Leitura não simula conversa'
  );
  const username =
    clean(formData.get('username'), 40).replace(/^@/, '') || 'maria';
  const text = clean(formData.get('text'), 1000);
  if (!text) redirect(withQuery('/conversas', 'erro', 'Escreva a mensagem'));
  await receiveDirectMessage(getStore(), {
    accountId: settings.id,
    senderId: `sim_${username}`,
    username,
    text,
    mid: `sim_${crypto.randomUUID()}`,
    now: new Date(),
  });
  revalidatePath('/conversas');
  redirect('/conversas?aviso=Mensagem+recebida');
}

export async function replyConversationAction(formData: FormData) {
  const { operator, settings, workspace } = await requirePanel();
  const canReply = getStore().read((db) =>
    canReplyInbox(db, operator, workspace.id)
  );
  if (!canReply) {
    redirect(withQuery('/conversas', 'erro', 'Leitura não responde conversa'));
  }
  const conversationId = clean(formData.get('conversationId'), 80);
  const text = clean(formData.get('text'), 1000);
  if (!text) {
    redirect(withQuery(`/conversas/${conversationId}`, 'erro', 'Escreva a resposta'));
  }
  const allowed = getStore().read((db) =>
    db.conversations.some(
      (item) => item.id === conversationId && item.workspaceId === workspace.id
    )
  );
  if (!allowed) redirect('/conversas');
  const token = accessTokenOf(settings);
  const result = await replyToConversation(getStore(), {
    conversationId,
    operatorId: operator.id,
    text,
    now: new Date(),
    client: clientFor(settings, token),
  });
  if (!result.ok) {
    redirect(
      withQuery(
        `/conversas/${conversationId}`,
        'erro',
        result.error === 'janela'
          ? 'A janela de 24 horas fechou'
          : 'Não foi possível responder'
      )
    );
  }
  revalidatePath(`/conversas/${conversationId}`);
  redirect(`/conversas/${conversationId}?aviso=Resposta+enviada`);
}

export async function assignConversationAction(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  const canReply = getStore().read((db) =>
    canReplyInbox(db, operator, workspace.id)
  );
  if (!canReply) {
    redirect(withQuery('/conversas', 'erro', 'Leitura não atribui conversa'));
  }
  const conversationId = clean(formData.get('conversationId'), 80);
  await getStore().transaction((db) => {
    const conversation = db.conversations.find(
      (item) => item.id === conversationId && item.workspaceId === workspace.id
    );
    if (conversation) assignConversation(db, conversation.id, operator.id);
  });
  revalidatePath(`/conversas/${conversationId}`);
  redirect(`/conversas/${conversationId}`);
}

export async function noteConversationAction(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  const canReply = getStore().read((db) =>
    canReplyInbox(db, operator, workspace.id)
  );
  if (!canReply) {
    redirect(withQuery('/conversas', 'erro', 'Leitura não deixa nota'));
  }
  const conversationId = clean(formData.get('conversationId'), 80);
  const body = clean(formData.get('body'), 1000);
  if (!body) {
    redirect(withQuery(`/conversas/${conversationId}`, 'erro', 'Escreva a nota'));
  }
  await getStore().transaction((db) => {
    const conversation = db.conversations.find(
      (item) => item.id === conversationId && item.workspaceId === workspace.id
    );
    if (!conversation) return;
    addConversationNote(db, {
      conversationId,
      operatorId: operator.id,
      body,
      now: new Date().toISOString(),
    });
  });
  revalidatePath(`/conversas/${conversationId}`);
  redirect(`/conversas/${conversationId}`);
}

export async function labelConversationAction(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  const canReply = getStore().read((db) =>
    canReplyInbox(db, operator, workspace.id)
  );
  if (!canReply) {
    redirect(withQuery('/conversas', 'erro', 'Leitura não etiqueta conversa'));
  }
  const conversationId = clean(formData.get('conversationId'), 80);
  const label = clean(formData.get('label'), 40);
  await getStore().transaction((db) => {
    const conversation = db.conversations.find(
      (item) => item.id === conversationId && item.workspaceId === workspace.id
    );
    if (conversation) labelConversation(db, conversation.id, label);
  });
  revalidatePath(`/conversas/${conversationId}`);
  redirect(`/conversas/${conversationId}`);
}

export async function connectWhatsAppAction(formData: FormData) {
  const { saveWhatsAppNumber } = await import('./whatsapp-actions');
  formData.set('intent', 'pair');
  await saveWhatsAppNumber(formData);
}

export async function disconnectWhatsAppAction(formData: FormData) {
  const { disconnectWhatsAppNumber } = await import('./whatsapp-actions');
  await disconnectWhatsAppNumber(formData);
}

export async function refreshOccupancyAction(formData: FormData) {
  const { operator, workspace } = await requirePanel();
  const back = clean(formData.get('voltar'), 120) || '/numero';
  denyIf(
    getStore().read((db) => canCreateLaunch(db, operator, workspace.id)),
    back,
    'Seu papel não atualiza a ocupação'
  );
  const accountId = clean(formData.get('accountId'), 80);
  await refreshWorkspaceOccupancy(workspace.id, accountId || undefined);
  revalidatePath('/numero');
  revalidatePath('/lancamentos');
  revalidatePath('/grupos');
  const destination =
    back === '/numero' && accountId
      ? `/numero?${new URLSearchParams({ conta: accountId, aviso: 'Ocupação atualizada' })}`
      : withQuery(back, 'aviso', 'Ocupação atualizada');
  redirect(destination);
}

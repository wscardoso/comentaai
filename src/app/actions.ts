'use server';

import crypto from 'node:crypto';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { createSandboxClient, graphHost } from '@/lib/ig/graph';
import { sendMail } from '@/lib/ig/mail';
import { processComment, publishDuePosts } from '@/lib/ig/pipeline';
import {
  encryptSecret,
  hashPassword,
  hashToken,
  signSession,
  verifyPassword,
} from '@/lib/ig/secrets';
import { seedOperator } from '@/lib/ig/seed';
import { getStore } from '@/lib/ig/store';
import { isHttpUrl } from '@/lib/ig/templates';
import type {
  Accent,
  AutomationKind,
  AutomationScope,
  DmFormat,
  LoginHost,
  MatchMode,
  MediaKind,
  OperatorRole,
} from '@/lib/ig/types';

import {
  SESSION_COOKIE,
  accessTokenOf,
  clientFor,
  platformName,
  requestOrigin,
  requireAdmin,
  requirePanel,
  saoPauloInputToIso,
  sessionCookieOptions,
} from './server';

function withQuery(path: string, key: string, value: string): string {
  return `${path}?${new URLSearchParams({ [key]: value }).toString()}`;
}

function clean(value: FormDataEntryValue | null, max = 500): string {
  return String(value ?? '')
    .trim()
    .slice(0, max);
}

async function setSession(operatorId: string, accountId: string | null) {
  const jar = await cookies();
  jar.set(
    SESSION_COOKIE,
    signSession(operatorId, accountId),
    sessionCookieOptions()
  );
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
  await store.transaction((db) => {
    db.operators.push(operator);
    seedOperator(db, operator, now);
  });
  const accountId = store.read(
    (db) =>
      db.settings.find((item) => item.operatorId === operator.id)?.id ?? null
  );
  await setSession(operator.id, accountId);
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
  const accountId = getStore().read(
    (db) =>
      db.settings.find((item) => item.operatorId === operator.id)?.id ?? null
  );
  await setSession(operator.id, accountId);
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
  const { operator } = await requirePanel();
  requireAdmin(operator);
  const email = clean(formData.get('email'), 160).toLowerCase();
  const role = clean(formData.get('role'), 20) as OperatorRole;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect('/equipe?erro=E-mail+inválido');
  }
  if (role !== 'admin' && role !== 'member') {
    redirect('/equipe?erro=Papel+inválido');
  }
  const exists = getStore().read((db) =>
    db.operators.some((item) => item.email === email)
  );
  if (exists) redirect('/equipe?erro=Esse+e-mail+já+tem+acesso');

  const token = crypto.randomBytes(24).toString('base64url');
  const now = new Date();
  await getStore().transaction((db) => {
    db.invites = db.invites.filter(
      (item) => item.email !== email || item.acceptedAt
    );
    db.invites.push({
      id: crypto.randomUUID(),
      email,
      role,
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
    if (!invite) return null;
    if (db.operators.some((item) => item.email === invite.email)) return null;
    const operator = {
      id: crypto.randomUUID(),
      name,
      email: invite.email,
      passwordHash: hashPassword(password),
      role: invite.role,
      createdAt: now.toISOString(),
    };
    db.operators.push(operator);
    seedOperator(db, operator, now.toISOString());
    invite.acceptedAt = now.toISOString();
    return operator.id;
  });
  if (!accepted) redirect('/entrar?erro=Convite+inválido+ou+vencido');
  const accountId = getStore().read(
    (db) =>
      db.settings.find((item) => item.operatorId === accepted)?.id ?? null
  );
  await setSession(accepted, accountId);
  redirect('/');
}

export async function switchAccount(formData: FormData) {
  const { operator, accounts } = await requirePanel();
  const accountId = clean(formData.get('accountId'), 80);
  const account = accounts.find((item) => item.id === accountId);
  if (!account) redirect('/conta?erro=Conta+não+encontrada');
  await setSession(operator.id, account.id);
  revalidatePath('/', 'layout');
  redirect('/conta?aviso=Conta+ativa+alterada');
}

export async function pickOAuthAccount(formData: FormData) {
  const { operator, settings } = await requirePanel();
  const pendingId = clean(formData.get('pendingId'), 80);
  const pageId = clean(formData.get('pageId'), 80);
  const { clearOAuthPending, readOAuthPending } = await import(
    '@/lib/ig/oauth-pending'
  );
  const pending = readOAuthPending(pendingId);
  if (
    !pending ||
    pending.operatorId !== operator.id ||
    pending.accountId !== settings.id
  ) {
    redirect('/conta?erro=Escolha+expirada.+Conecte+de+novo');
  }
  const connected = pending.options.find((item) => item.pageId === pageId);
  if (!connected) redirect('/conta?erro=Conta+não+encontrada+na+lista');
  await getStore().transaction((db) => {
    const row = db.settings.find(
      (item) => item.id === settings.id && item.operatorId === operator.id
    );
    if (!row) return;
    row.loginHost = pending.loginHost;
    row.igUserId = connected.igUserId;
    row.igUsername = connected.igUsername;
    row.accountName = connected.accountName || row.accountName;
    row.pageId = connected.pageId;
    row.appId = pending.appId;
    row.accessTokenEnc = encryptSecret(connected.accessToken);
    row.appSecretEnc = encryptSecret(pending.appSecret);
    row.sandbox = false;
    row.updatedAt = new Date().toISOString();
  });
  clearOAuthPending();
  revalidatePath('/', 'layout');
  redirect(
    `/conta?aviso=${encodeURIComponent(`Conectado como @${connected.igUsername || connected.igUserId}`)}`
  );
}

export async function addInstagramAccount(formData: FormData) {
  const { operator } = await requirePanel();
  const accountName = clean(formData.get('accountName'), 80) || 'Nova conta';
  const igUsername = clean(formData.get('igUsername'), 40).replace(/^@/, '');
  const now = new Date().toISOString();
  const accountId = crypto.randomUUID();
  await getStore().transaction((db) => {
    db.settings.push({
      id: accountId,
      operatorId: operator.id,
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
  await setSession(operator.id, accountId);
  revalidatePath('/', 'layout');
  redirect('/configuracoes?aviso=Conta+criada.+Ajuste+as+credenciais');
}

function automationInput(formData: FormData) {
  const name = clean(formData.get('name'), 80);
  const keyword = clean(formData.get('keyword'), 120);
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
  if (!isHttpUrl(linkUrl))
    return { error: 'O link precisa começar com http ou https' };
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
      linkUrl,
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
  const { operator, settings } = await requirePanel();
  const parsed = automationInput(formData);
  if (!parsed.value) {
    redirect(withQuery('/automacoes/nova', 'erro', parsed.error ?? ''));
  }
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  await getStore().transaction((db) => {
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
  });
  revalidatePath('/');
  redirect('/automacoes');
}

export async function updateAutomation(formData: FormData) {
  const { settings } = await requirePanel();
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
    Object.assign(row, parsed.value, { updatedAt: new Date().toISOString() });
    return true;
  });
  if (!found) redirect('/automacoes');
  revalidatePath('/');
  redirect('/automacoes');
}

export async function toggleAutomation(formData: FormData) {
  const { settings } = await requirePanel();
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
  const { settings } = await requirePanel();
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
  const { operator, settings } = await requirePanel();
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
  const { operator, settings } = await requirePanel();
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
  const { settings } = await requirePanel();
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
  const { settings } = await requirePanel();
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    db.questions = db.questions.filter(
      (item) => !(item.id === id && item.accountId === settings.id)
    );
  });
  revalidatePath('/perguntas');
}

export async function createPost(formData: FormData) {
  const { operator, settings } = await requirePanel();
  const caption = clean(formData.get('caption'), 2200);
  const imageUrl = clean(formData.get('imageUrl'), 400);
  const videoUrl = clean(formData.get('videoUrl'), 400);
  const extraImages = clean(formData.get('imageUrls'), 2000);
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
  await getStore().transaction((db) => {
    db.posts.push({
      id: crypto.randomUUID(),
      operatorId: operator.id,
      accountId: settings.id,
      caption,
      imageUrl: imageUrl || imageUrls[0] || '',
      imageUrls: kind === 'carousel' ? imageUrls : imageUrl ? [imageUrl] : [],
      videoUrl,
      mediaKind: kind,
      scheduledAt: when,
      status: 'scheduled',
      error: null,
      publishedAt: null,
      mediaId: null,
    });
  });
  revalidatePath('/posts');
  redirect('/posts');
}

export async function publishPost(formData: FormData) {
  const { operator, settings } = await requirePanel();
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    const post = db.posts.find(
      (item) => item.id === id && item.accountId === settings.id
    );
    if (!post || post.status === 'published') return;
    post.status = 'scheduled';
    post.scheduledAt = new Date().toISOString();
    post.error = null;
  });
  const token = accessTokenOf(settings);
  await publishDuePosts(
    getStore(),
    operator.id,
    clientFor(settings, token),
    Boolean(token),
    new Date(),
    settings.id
  );
  revalidatePath('/posts');
  redirect('/posts');
}

export async function publishDue() {
  const { operator, settings } = await requirePanel();
  const token = accessTokenOf(settings);
  await publishDuePosts(
    getStore(),
    operator.id,
    clientFor(settings, token),
    Boolean(token),
    new Date(),
    settings.id
  );
  revalidatePath('/posts');
  redirect('/posts');
}

export async function deletePost(formData: FormData) {
  const { settings } = await requirePanel();
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    db.posts = db.posts.filter(
      (item) => !(item.id === id && item.accountId === settings.id)
    );
  });
  revalidatePath('/posts');
}

export async function saveSettings(formData: FormData) {
  const { operator, settings } = await requirePanel();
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

  if (platform.length < 2) {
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
    if (operator.role === 'admin') {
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
  const { settings } = await requirePanel();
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

export async function testConnection() {
  const { settings } = await requirePanel();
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
      aviso = `Conectado como @${json.username || settings.igUsername}`;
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

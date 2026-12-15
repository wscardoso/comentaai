'use server';

import crypto from 'node:crypto';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { createSandboxClient, graphHost } from '@/lib/ig/graph';
import { processComment, publishDuePosts } from '@/lib/ig/pipeline';
import {
  encryptSecret,
  hashPassword,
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
  LoginHost,
  MatchMode,
} from '@/lib/ig/types';

import {
  SESSION_COOKIE,
  accessTokenOf,
  clientFor,
  requestOrigin,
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
  const operator = {
    id: crypto.randomUUID(),
    name,
    email,
    passwordHash: hashPassword(password),
    createdAt: now,
  };
  await store.transaction((db) => {
    db.operators.push(operator);
    seedOperator(db, operator, now);
  });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, signSession(operator.id), sessionCookieOptions());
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
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signSession(operator.id), sessionCookieOptions());
  redirect('/');
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect('/entrar');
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
      followerOnly,
      enabled,
    },
  };
}

export async function createAutomation(formData: FormData) {
  const { operator } = await requirePanel();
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
  const { operator } = await requirePanel();
  const id = clean(formData.get('id'), 80);
  const parsed = automationInput(formData);
  if (!parsed.value) {
    redirect(
      withQuery(`/automacoes/${id}/editar`, 'erro', parsed.error ?? '')
    );
  }
  const found = await getStore().transaction((db) => {
    const row = db.automations.find(
      (item) => item.id === id && item.operatorId === operator.id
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
  const { operator } = await requirePanel();
  const id = clean(formData.get('id'), 80);
  const enabled = clean(formData.get('enabled'), 2) === '1';
  await getStore().transaction((db) => {
    const row = db.automations.find(
      (item) => item.id === id && item.operatorId === operator.id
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
  const { operator } = await requirePanel();
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    db.automations = db.automations.filter(
      (item) => !(item.id === id && item.operatorId === operator.id)
    );
  });
  revalidatePath('/');
  redirect('/automacoes');
}

export async function simulateComment(formData: FormData) {
  const { operator, settings } = await requirePanel();
  if (!settings.sandbox)
    redirect('/?erro=A+simulação+só+existe+no+modo+demonstração');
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
  const { operator } = await requirePanel();
  const prompt = clean(formData.get('prompt'), 240);
  if (prompt.length < 3) redirect('/perguntas?erro=Escreva+a+pergunta');
  await getStore().transaction((db) => {
    const position = db.questions.filter(
      (item) => item.operatorId === operator.id
    ).length;
    db.questions.push({
      id: crypto.randomUUID(),
      operatorId: operator.id,
      prompt,
      enabled: true,
      position,
    });
  });
  revalidatePath('/perguntas');
  redirect('/perguntas');
}

export async function toggleQuestion(formData: FormData) {
  const { operator } = await requirePanel();
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    const row = db.questions.find(
      (item) => item.id === id && item.operatorId === operator.id
    );
    if (!row) return;
    row.enabled = !row.enabled;
  });
  revalidatePath('/perguntas');
}

export async function deleteQuestion(formData: FormData) {
  const { operator } = await requirePanel();
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    db.questions = db.questions.filter(
      (item) => !(item.id === id && item.operatorId === operator.id)
    );
  });
  revalidatePath('/perguntas');
}

export async function createPost(formData: FormData) {
  const { operator } = await requirePanel();
  const caption = clean(formData.get('caption'), 2200);
  const imageUrl = clean(formData.get('imageUrl'), 400);
  const when = saoPauloInputToIso(clean(formData.get('scheduledAt'), 20));
  if (caption.length < 2) redirect('/posts?erro=Escreva+a+legenda');
  if (!isHttpUrl(imageUrl))
    redirect('/posts?erro=A+imagem+precisa+de+uma+URL+http');
  if (!when) redirect('/posts?erro=Data+inválida');
  await getStore().transaction((db) => {
    db.posts.push({
      id: crypto.randomUUID(),
      operatorId: operator.id,
      caption,
      imageUrl,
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
      (item) => item.id === id && item.operatorId === operator.id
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
    new Date()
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
    new Date()
  );
  revalidatePath('/posts');
  redirect('/posts');
}

export async function deletePost(formData: FormData) {
  const { operator } = await requirePanel();
  const id = clean(formData.get('id'), 80);
  await getStore().transaction((db) => {
    db.posts = db.posts.filter(
      (item) => !(item.id === id && item.operatorId === operator.id)
    );
  });
  revalidatePath('/posts');
}

export async function saveSettings(formData: FormData) {
  const { operator } = await requirePanel();
  const panelTitle = clean(formData.get('panelTitle'), 80);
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

  if (panelTitle.length < 2) {
    redirect('/configuracoes?erro=Dê+um+nome+ao+painel');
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
    const row = db.settings.find((item) => item.operatorId === operator.id);
    if (!row) return;
    row.panelTitle = panelTitle;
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
  revalidatePath('/');
  redirect('/configuracoes?aviso=salvo');
}

export async function clearCredentials() {
  const { operator } = await requirePanel();
  await getStore().transaction((db) => {
    const row = db.settings.find((item) => item.operatorId === operator.id);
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
      '/conta?aviso=Modo+demonstração:+a+conta+@amanda.demo+é+local+e+não+chama+a+Meta'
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

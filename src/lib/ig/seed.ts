import crypto from 'node:crypto';

import type { Database, Operator } from './types';

const DEMO_POST_A = '17890000000000001';
const DEMO_POST_B = '17890000000000002';

export function seedOperator(
  db: Database,
  operator: Operator,
  now: string
): void {
  db.settings.push({
    operatorId: operator.id,
    sandbox: true,
    panelTitle: 'Comentaai',
    accountName: 'Amanda',
    igUsername: 'amanda.demo',
    igUserId: '17841400000000000',
    pageId: '',
    graphVersion: 'v23.0',
    loginHost: 'facebook',
    appId: '',
    appSecretEnc: null,
    verifyToken: `ig_${crypto.randomBytes(16).toString('hex')}`,
    accessTokenEnc: null,
    baselineReached: 86,
    createdAt: now,
    updatedAt: now,
  });

  db.questions.push(
    {
      id: crypto.randomUUID(),
      operatorId: operator.id,
      prompt: 'Qual é o seu objetivo com esse material?',
      enabled: true,
      position: 0,
    },
    {
      id: crypto.randomUUID(),
      operatorId: operator.id,
      prompt: 'Você prefere o guia em PDF ou o vídeo curto?',
      enabled: true,
      position: 1,
    }
  );

  const row = (
    partial: Omit<
      Database['automations'][number],
      'operatorId' | 'createdAt' | 'updatedAt' | 'id'
    > & { id?: string }
  ) => {
    db.automations.push({
      id: partial.id ?? crypto.randomUUID(),
      operatorId: operator.id,
      createdAt: now,
      updatedAt: now,
      ...partial,
    });
  };

  row({
    name: 'Guia de rotina',
    keyword: 'QUERO',
    matchMode: 'contains',
    publicReplyTemplate:
      'Te respondi no direct, @{usuario}. Dá uma olhada na mensagem.',
    dmTemplate: 'Oi @{usuario}! Separei o guia pra você: {link}',
    linkUrl: 'https://exemplo.com/guia-rotina',
    scope: 'one_post',
    postId: DEMO_POST_A,
    followerOnly: true,
    kind: 'post',
    accent: 'default',
    enabled: true,
    thumbnailHue: 18,
    disparos: 128,
    dmsSent: 96,
    clicks: 41,
  });

  row({
    name: 'Agente de qualificação',
    keyword: 'INFO',
    matchMode: 'contains',
    publicReplyTemplate: 'Te chamei no direct, @{usuario}.',
    dmTemplate:
      'Oi @{usuario}! Antes do material, me responde:\n{perguntas}\nO link fica aqui: {link}',
    linkUrl: 'https://exemplo.com/qualificacao',
    scope: 'all_posts',
    postId: null,
    followerOnly: false,
    kind: 'agent',
    accent: 'default',
    enabled: true,
    thumbnailHue: 152,
    disparos: 54,
    dmsSent: 54,
    clicks: 12,
  });

  row({
    name: 'Lista VIP Black',
    keyword: 'BLACK',
    matchMode: 'contains',
    publicReplyTemplate: 'Entrou na lista, @{usuario}. O direct já foi.',
    dmTemplate: 'Oi @{usuario}! Seu acesso da lista black: {link}',
    linkUrl: 'https://exemplo.com/lista-black',
    scope: 'one_post',
    postId: DEMO_POST_B,
    followerOnly: false,
    kind: 'post',
    accent: 'black',
    enabled: true,
    thumbnailHue: 0,
    disparos: 210,
    dmsSent: 188,
    clicks: 73,
  });

  row({
    name: 'Cupom de stories',
    keyword: 'CUPOM',
    matchMode: 'contains',
    publicReplyTemplate: 'Cupom enviado no direct, @{usuario}.',
    dmTemplate: 'Oi @{usuario}! Seu cupom está neste link: {link}',
    linkUrl: 'https://exemplo.com/cupom',
    scope: 'all_posts',
    postId: null,
    followerOnly: false,
    kind: 'post',
    accent: 'default',
    enabled: false,
    thumbnailHue: 262,
    disparos: 17,
    dmsSent: 17,
    clicks: 4,
  });

  db.posts.push({
    id: crypto.randomUUID(),
    operatorId: operator.id,
    caption: 'Comenta QUERO que eu te mando o guia no direct.',
    imageUrl: 'https://exemplo.com/guia.jpg',
    scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    status: 'scheduled',
    error: null,
    publishedAt: null,
    mediaId: null,
  });
}

export const DEMO_MEDIA = {
  guia: DEMO_POST_A,
  black: DEMO_POST_B,
};

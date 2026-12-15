import crypto from 'node:crypto';

import { normalizeText, selectAutomation } from './match';
import type { IgStore } from './store';
import {
  formatQuestions,
  PRIVATE_REPLY_WINDOW_MS,
  PUBLISH_LIMIT,
  PUBLISH_WINDOW_MS,
  renderTemplate,
} from './templates';
import type {
  CommentEvent,
  Database,
  FollowerStatus,
  FollowGate,
  IgMessagingClient,
  InboundComment,
  Settings,
} from './types';

export type ProcessResult = {
  duplicate: boolean;
  event: CommentEvent | null;
  retry: boolean;
};

function id(): string {
  return crypto.randomUUID();
}

function code(): string {
  return crypto.randomBytes(9).toString('base64url');
}

function settingsOf(db: Database, operatorId: string): Settings | null {
  return db.settings.find((item) => item.operatorId === operatorId) ?? null;
}

function questionsOf(db: Database, operatorId: string): string {
  return formatQuestions(
    db.questions.filter((question) => question.operatorId === operatorId)
  );
}

function gateCopy(username: string): string {
  const who = username ? `@${username}` : 'oi';
  return `Oi, ${who}! Esse material é só para quem segue o perfil. Segue e responde SEGUINDO para eu te enviar o link.`;
}

function linkCopy(
  db: Database,
  operatorId: string,
  template: string,
  username: string,
  link: string
): string {
  const rendered = renderTemplate(template, {
    nome: username ? `@${username}` : '',
    usuario: username,
    link,
    perguntas: questionsOf(db, operatorId),
  }).trim();
  if (template.includes('{link}')) return rendered;
  return `${rendered}\n${link}`.trim();
}

async function resolveFollower(
  comment: InboundComment,
  client: IgMessagingClient
): Promise<FollowerStatus> {
  if (comment.isFollower === true) return 'yes';
  if (comment.isFollower === false) return 'no';
  if (comment.isFollower === null) return 'unknown';
  return client.followerStatus(comment.commenterId);
}

function reserve(
  db: Database,
  operatorId: string,
  comment: InboundComment,
  now: string,
  partial: Pick<
    CommentEvent,
    | 'outcome'
    | 'reason'
    | 'automationId'
    | 'dmBody'
    | 'publicReplyBody'
    | 'trackingCode'
  >
): CommentEvent {
  const event: CommentEvent = {
    id: id(),
    operatorId,
    commentId: comment.commentId,
    mediaId: comment.mediaId,
    commenterId: comment.commenterId,
    username: comment.username,
    text: comment.text,
    messageId: null,
    publicReplyId: null,
    createdAt: now,
    ...partial,
  };
  db.events.push(event);
  return event;
}

export async function processComment(
  store: IgStore,
  input: {
    operatorId: string;
    comment: InboundComment;
    source: 'comments' | 'live_comments';
    now: Date;
    origin: string;
    client: IgMessagingClient;
    hasCredentials: boolean;
  }
): Promise<ProcessResult> {
  return store.transaction(async (db) => {
    const existing = db.events.find(
      (event) =>
        event.operatorId === input.operatorId &&
        event.commentId === input.comment.commentId
    );
    if (existing) return { duplicate: true, event: existing, retry: false };

    const settings = settingsOf(db, input.operatorId);
    if (!settings) return { duplicate: false, event: null, retry: false };

    const nowIso = input.now.toISOString();
    const commentedAt = input.comment.commentedAt
      ? new Date(input.comment.commentedAt)
      : input.now;

    if (
      input.comment.commenterId === settings.igUserId ||
      input.comment.username.toLowerCase() === settings.igUsername.toLowerCase()
    ) {
      return {
        duplicate: false,
        event: reserve(db, input.operatorId, input.comment, nowIso, {
          outcome: 'skipped',
          reason: 'proprio_comentario',
          automationId: null,
          dmBody: null,
          publicReplyBody: null,
          trackingCode: null,
        }),
        retry: false,
      };
    }

    if (
      input.source !== 'live_comments' &&
      input.now.getTime() - commentedAt.getTime() > PRIVATE_REPLY_WINDOW_MS
    ) {
      return {
        duplicate: false,
        event: reserve(db, input.operatorId, input.comment, nowIso, {
          outcome: 'skipped',
          reason: 'janela_7_dias',
          automationId: null,
          dmBody: null,
          publicReplyBody: null,
          trackingCode: null,
        }),
        retry: false,
      };
    }

    const automation = selectAutomation(
      db.automations.filter((item) => item.operatorId === input.operatorId),
      input.comment
    );

    if (!automation) {
      return {
        duplicate: false,
        event: reserve(db, input.operatorId, input.comment, nowIso, {
          outcome: 'skipped',
          reason: 'sem_automacao',
          automationId: null,
          dmBody: null,
          publicReplyBody: null,
          trackingCode: null,
        }),
        retry: false,
      };
    }

    if (!settings.sandbox && !input.hasCredentials) {
      return { duplicate: false, event: null, retry: true };
    }

    const tracking = code();
    const trackedUrl = `${input.origin.replace(/\/$/, '')}/api/ig/c/${tracking}`;
    const username = input.comment.username;

    let follower: FollowerStatus = 'yes';
    if (automation.followerOnly) {
      follower = await resolveFollower(input.comment, input.client);
    }

    if (automation.followerOnly && follower === 'no') {
      return {
        duplicate: false,
        event: reserve(db, input.operatorId, input.comment, nowIso, {
          outcome: 'skipped',
          reason: 'nao_segue',
          automationId: automation.id,
          dmBody: null,
          publicReplyBody: null,
          trackingCode: null,
        }),
        retry: false,
      };
    }

    const gated = automation.followerOnly && follower === 'unknown';
    const dmBody = gated
      ? gateCopy(username)
      : linkCopy(
          db,
          input.operatorId,
          automation.dmTemplate,
          username,
          trackedUrl
        );
    const publicBody = renderTemplate(automation.publicReplyTemplate, {
      nome: username ? `@${username}` : '',
      usuario: username,
      link: trackedUrl,
      perguntas: questionsOf(db, input.operatorId),
    }).trim();

    const event = reserve(db, input.operatorId, input.comment, nowIso, {
      outcome: gated ? 'gate' : 'sent',
      reason: gated ? 'aguardando_confirmacao' : null,
      automationId: automation.id,
      dmBody,
      publicReplyBody: publicBody,
      trackingCode: tracking,
    });

    try {
      const dm = await input.client.sendPrivateReply(
        settings.igUserId,
        input.comment.commentId,
        dmBody
      );
      event.messageId = dm.messageId;
      const reply = await input.client.replyToComment(
        input.comment.commentId,
        publicBody
      );
      event.publicReplyId = reply.id;
    } catch (error) {
      event.outcome = 'failed';
      event.reason = error instanceof Error ? error.message : 'falha_graph';
      if (event.messageId) {
        automation.disparos += 1;
        automation.dmsSent += 1;
        automation.updatedAt = nowIso;
      }
      return { duplicate: false, event, retry: false };
    }

    automation.disparos += 1;
    automation.dmsSent += 1;
    automation.updatedAt = nowIso;

    if (gated) {
      const gate: FollowGate = {
        id: id(),
        operatorId: input.operatorId,
        commenterId: input.comment.commenterId,
        commentId: input.comment.commentId,
        automationId: automation.id,
        trackingCode: tracking,
        destinationUrl: automation.linkUrl,
        username,
        nudgeSent: false,
        resolvedAt: null,
        createdAt: nowIso,
      };
      db.gates.push(gate);
    }

    return { duplicate: false, event, retry: false };
  });
}

export async function processDirectReply(
  store: IgStore,
  input: {
    operatorId: string;
    senderId: string;
    text: string;
    mid: string;
    now: Date;
    origin: string;
    client: IgMessagingClient;
    sandbox: boolean;
  }
): Promise<{ handled: boolean; duplicate: boolean }> {
  return store.transaction(async (db) => {
    if (
      db.inboundMids.some(
        (item) => item.operatorId === input.operatorId && item.mid === input.mid
      )
    ) {
      return { handled: false, duplicate: true };
    }
    db.inboundMids.push({
      operatorId: input.operatorId,
      mid: input.mid,
      createdAt: input.now.toISOString(),
    });

    const gate = [...db.gates]
      .reverse()
      .find(
        (item) =>
          item.operatorId === input.operatorId &&
          item.commenterId === input.senderId &&
          !item.resolvedAt
      );
    if (!gate) return { handled: false, duplicate: false };

    const settings = settingsOf(db, input.operatorId);
    const automation = db.automations.find(
      (item) => item.id === gate.automationId
    );
    if (!settings || !automation) return { handled: false, duplicate: false };

    let status: FollowerStatus;
    if (input.sandbox) {
      const text = normalizeText(input.text);
      if (text === 'seguindo' || text === 'sim' || text === 'sigo')
        status = 'yes';
      else if (text === 'nao' || text === 'nao sigo') status = 'no';
      else status = 'unknown';
    } else {
      status = await input.client.followerStatus(input.senderId);
    }

    const nowIso = input.now.toISOString();
    if (status === 'yes') {
      const trackedUrl = `${input.origin.replace(/\/$/, '')}/api/ig/c/${gate.trackingCode}`;
      const body = linkCopy(
        db,
        input.operatorId,
        automation.dmTemplate,
        gate.username,
        trackedUrl
      );
      await input.client.sendTextMessage(
        settings.igUserId,
        input.senderId,
        body
      );
      gate.resolvedAt = nowIso;
      automation.dmsSent += 1;
      automation.updatedAt = nowIso;
      return { handled: true, duplicate: false };
    }

    if (!gate.nudgeSent) {
      const body =
        status === 'no'
          ? `Ainda não aparece que você segue o perfil. Segue e responde SEGUINDO de novo.`
          : `Ainda não consigo confirmar se você segue. Responde SEGUINDO depois de seguir.`;
      await input.client.sendTextMessage(
        settings.igUserId,
        input.senderId,
        body
      );
      gate.nudgeSent = true;
    }
    return { handled: true, duplicate: false };
  });
}

export async function recordClick(
  store: IgStore,
  codeValue: string,
  now = new Date()
): Promise<{ destination: string } | null> {
  return store.transaction((db) => {
    const event = db.events.find((item) => item.trackingCode === codeValue);
    const gate = db.gates.find((item) => item.trackingCode === codeValue);
    const automationId = event?.automationId ?? gate?.automationId;
    const destination =
      gate?.destinationUrl ??
      (automationId
        ? db.automations.find((item) => item.id === automationId)?.linkUrl
        : undefined);
    if (!automationId || !destination) return null;
    const automation = db.automations.find((item) => item.id === automationId);
    if (!automation) return null;
    automation.clicks += 1;
    db.clicks.push({
      id: id(),
      operatorId: automation.operatorId,
      automationId,
      code: codeValue,
      createdAt: now.toISOString(),
    });
    return { destination };
  });
}

export async function publishDuePosts(
  store: IgStore,
  operatorId: string,
  client: IgMessagingClient,
  hasCredentials: boolean,
  now = new Date()
): Promise<{ published: number; failed: number }> {
  return store.transaction(async (db) => {
    const settings = settingsOf(db, operatorId);
    if (!settings) return { published: 0, failed: 0 };
    const due = db.posts.filter(
      (post) =>
        post.operatorId === operatorId &&
        post.status === 'scheduled' &&
        new Date(post.scheduledAt).getTime() <= now.getTime()
    );
    let published = 0;
    let failed = 0;
    for (const post of due) {
      const recent = db.posts.filter(
        (item) =>
          item.operatorId === operatorId &&
          item.status === 'published' &&
          item.publishedAt &&
          now.getTime() - new Date(item.publishedAt).getTime() <
            PUBLISH_WINDOW_MS
      ).length;
      if (!settings.sandbox && !hasCredentials) {
        post.status = 'failed';
        post.error = 'Faltam as credenciais da Meta em Configurações.';
        failed += 1;
        continue;
      }
      if (!settings.sandbox && recent >= PUBLISH_LIMIT) {
        post.status = 'failed';
        post.error = 'Cota de 50 publicações da API em 24 horas.';
        failed += 1;
        continue;
      }
      try {
        if (!settings.sandbox) {
          const result = await client.publishImage(
            settings.igUserId,
            post.imageUrl,
            post.caption
          );
          post.mediaId = result.mediaId;
        } else {
          post.mediaId = `sandbox_${post.id.slice(0, 8)}`;
        }
        post.status = 'published';
        post.publishedAt = now.toISOString();
        post.error = null;
        published += 1;
      } catch (error) {
        post.status = 'failed';
        post.error =
          error instanceof Error ? error.message : 'falha_publicacao';
        failed += 1;
      }
    }
    return { published, failed };
  });
}

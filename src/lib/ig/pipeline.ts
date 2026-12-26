import crypto from 'node:crypto';

import {
  rememberClick,
  rememberCommentEvent,
  rememberContact,
} from './contact';
import { buildDmMessage, describeOutbound, dmFormatOf } from './dm';
import { recordInboundDirect } from './inbox';
import {
  clickDestination,
  destinationForAutomation,
} from './launch';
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
  AgentThread,
  Automation,
  CommentEvent,
  Database,
  FollowerStatus,
  FollowGate,
  IgMessagingClient,
  InboundComment,
  OpeningQuestion,
  OutboundMessage,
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

function settingsOf(
  db: Database,
  operatorId: string,
  accountId?: string
): Settings | null {
  if (accountId) {
    return db.settings.find((item) => item.id === accountId) ?? null;
  }
  return (
    db.settings.find((item) => item.operatorId === operatorId) ??
    db.settings[0] ??
    null
  );
}

function questionsOf(db: Database, accountId: string): string {
  return formatQuestions(
    db.questions.filter((question) => question.accountId === accountId)
  );
}

function gateCopy(username: string): string {
  const who = username ? `@${username}` : 'oi';
  return `Oi, ${who}! Esse material é só para quem segue o perfil. Segue e responde SEGUINDO para eu te enviar o link.`;
}

function linkCopy(
  db: Database,
  accountId: string,
  template: string,
  username: string,
  link: string
): string {
  const rendered = renderTemplate(template, {
    nome: username ? `@${username}` : '',
    usuario: username,
    link,
    perguntas: questionsOf(db, accountId),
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
  accountId: string,
  comment: InboundComment,
  now: string,
  partial: Pick<
    CommentEvent,
    | 'outcome'
    | 'reason'
    | 'automationId'
    | 'dmBody'
    | 'dmFormat'
    | 'publicReplyBody'
    | 'trackingCode'
  >
): CommentEvent {
  const event: CommentEvent = {
    id: id(),
    operatorId,
    accountId,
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
  rememberCommentEvent(db, event);
  return event;
}

function enabledQuestions(
  db: Database,
  accountId: string
): OpeningQuestion[] {
  return db.questions
    .filter((item) => item.accountId === accountId && item.enabled)
    .slice()
    .sort((a, b) => a.position - b.position);
}

function richLinkMessage(
  automation: Automation,
  text: string,
  linkUrl: string
): OutboundMessage {
  return buildDmMessage({
    format: dmFormatOf(automation),
    text,
    linkUrl,
    buttonTitle: automation.buttonTitle,
    cardTitle: automation.cardTitle,
    cardImageUrl: automation.cardImageUrl || undefined,
  });
}

function firstAgentQuestion(
  db: Database,
  accountId: string,
  username: string
): string | null {
  const questions = enabledQuestions(db, accountId);
  if (!questions.length) return null;
  const who = username ? `@${username}` : 'oi';
  return `Oi, ${who}! ${questions[0].prompt}`;
}

export async function processComment(
  store: IgStore,
  input: {
    operatorId: string;
    accountId: string;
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
        event.accountId === input.accountId &&
        event.commentId === input.comment.commentId
    );
    if (existing) return { duplicate: true, event: existing, retry: false };

    const settings = settingsOf(db, input.operatorId, input.accountId);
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
        event: reserve(
          db,
          input.operatorId,
          input.accountId,
          input.comment,
          nowIso,
          {
            outcome: 'skipped',
            reason: 'proprio_comentario',
            automationId: null,
            dmBody: null,
            dmFormat: null,
            publicReplyBody: null,
            trackingCode: null,
          }
        ),
        retry: false,
      };
    }

    if (
      input.source !== 'live_comments' &&
      input.now.getTime() - commentedAt.getTime() > PRIVATE_REPLY_WINDOW_MS
    ) {
      return {
        duplicate: false,
        event: reserve(
          db,
          input.operatorId,
          input.accountId,
          input.comment,
          nowIso,
          {
            outcome: 'skipped',
            reason: 'janela_7_dias',
            automationId: null,
            dmBody: null,
            dmFormat: null,
            publicReplyBody: null,
            trackingCode: null,
          }
        ),
        retry: false,
      };
    }

    const automation = selectAutomation(
      db.automations.filter((item) => item.accountId === input.accountId),
      input.comment
    );

    if (!automation) {
      return {
        duplicate: false,
        event: reserve(
          db,
          input.operatorId,
          input.accountId,
          input.comment,
          nowIso,
          {
            outcome: 'skipped',
            reason: 'sem_automacao',
            automationId: null,
            dmBody: null,
            dmFormat: null,
            publicReplyBody: null,
            trackingCode: null,
          }
        ),
        retry: false,
      };
    }

    if (!settings.sandbox && !input.hasCredentials) {
      return { duplicate: false, event: null, retry: true };
    }

    const tracking = code();
    const trackedUrl = `${input.origin.replace(/\/$/, '')}/api/ig/c/${tracking}`;
    const outboundLink =
      automation.destination === 'launch'
        ? destinationForAutomation(db, automation, input.origin)
        : trackedUrl;
    const username = input.comment.username;

    let follower: FollowerStatus = 'yes';
    if (automation.followerOnly) {
      follower = await resolveFollower(input.comment, input.client);
    }

    if (automation.followerOnly && follower === 'no') {
      return {
        duplicate: false,
        event: reserve(
          db,
          input.operatorId,
          input.accountId,
          input.comment,
          nowIso,
          {
            outcome: 'skipped',
            reason: 'nao_segue',
            automationId: automation.id,
            dmBody: null,
            dmFormat: null,
            publicReplyBody: null,
            trackingCode: null,
          }
        ),
        retry: false,
      };
    }

    const gated = automation.followerOnly && follower === 'unknown';
    const agentQuestion =
      !gated && automation.kind === 'agent'
        ? firstAgentQuestion(db, input.accountId, username)
        : null;
    const linkText = linkCopy(
      db,
      input.accountId,
      automation.dmTemplate,
      username,
      outboundLink
    );
    const outbound: OutboundMessage = gated
      ? { text: gateCopy(username) }
      : agentQuestion
        ? { text: agentQuestion }
        : richLinkMessage(automation, linkText, outboundLink);
    const dmBody = describeOutbound(outbound);
    const publicBody = renderTemplate(automation.publicReplyTemplate, {
      nome: username ? `@${username}` : '',
      usuario: username,
      link: outboundLink,
      perguntas: questionsOf(db, input.accountId),
    }).trim();

    const event = reserve(
      db,
      input.operatorId,
      input.accountId,
      input.comment,
      nowIso,
      {
        outcome: gated ? 'gate' : 'sent',
        reason: gated
          ? 'aguardando_confirmacao'
          : agentQuestion
            ? 'aguardando_perguntas'
            : null,
        automationId: automation.id,
        dmBody,
        dmFormat: gated || agentQuestion ? 'text' : dmFormatOf(automation),
        publicReplyBody: publicBody,
        trackingCode: tracking,
      }
    );

    try {
      const dm = await input.client.sendPrivateReply(
        settings.igUserId,
        input.comment.commentId,
        outbound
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
        accountId: input.accountId,
        commenterId: input.comment.commenterId,
        commentId: input.comment.commentId,
        automationId: automation.id,
        trackingCode: tracking,
        destinationUrl: clickDestination(db, automation),
        username,
        nudgeSent: false,
        resolvedAt: null,
        createdAt: nowIso,
      };
      db.gates.push(gate);
    } else if (agentQuestion) {
      const thread: AgentThread = {
        id: id(),
        operatorId: input.operatorId,
        accountId: input.accountId,
        automationId: automation.id,
        commenterId: input.comment.commenterId,
        username,
        questionIndex: 0,
        answers: [],
        trackingCode: tracking,
        linkSent: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.agentThreads.push(thread);
    }

    return { duplicate: false, event, retry: false };
  });
}

export async function processDirectReply(
  store: IgStore,
  input: {
    operatorId: string;
    accountId: string;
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
        (item) => item.accountId === input.accountId && item.mid === input.mid
      )
    ) {
      return { handled: false, duplicate: true };
    }
    db.inboundMids.push({
      operatorId: input.operatorId,
      accountId: input.accountId,
      mid: input.mid,
      createdAt: input.now.toISOString(),
    });

    const settings = settingsOf(db, input.operatorId, input.accountId);
    if (!settings) return { handled: false, duplicate: false };
    const nowIso = input.now.toISOString();
    recordInboundDirect(db, {
      accountId: input.accountId,
      senderId: input.senderId,
      username: '',
      text: input.text,
      mid: input.mid,
      now: nowIso,
    });

    const thread = [...db.agentThreads]
      .reverse()
      .find(
        (item) =>
          item.accountId === input.accountId &&
          item.commenterId === input.senderId &&
          !item.linkSent
      );
    if (thread) {
      const automation = db.automations.find(
        (item) => item.id === thread.automationId
      );
      if (!automation) return { handled: false, duplicate: false };
      const questions = enabledQuestions(db, input.accountId);
      const current = questions[thread.questionIndex];
      if (current) {
        thread.answers.push({
          prompt: current.prompt,
          answer: input.text.trim(),
        });
      }
      const account = db.settings.find((item) => item.id === input.accountId);
      if (account?.workspaceId) {
        rememberContact(db, {
          workspaceId: account.workspaceId,
          accountId: input.accountId,
          igsid: input.senderId,
          username: thread.username,
          kind: 'agent',
          eventId: thread.id,
          automationId: thread.automationId,
          text: input.text.trim(),
          now: nowIso,
        });
      }
      thread.questionIndex += 1;
      thread.updatedAt = nowIso;
      if (thread.questionIndex < questions.length) {
        const next = questions[thread.questionIndex];
        await input.client.sendTextMessage(
          settings.igUserId,
          input.senderId,
          next.prompt
        );
        automation.dmsSent += 1;
        automation.updatedAt = nowIso;
        return { handled: true, duplicate: false };
      }
      const trackedUrl = `${input.origin.replace(/\/$/, '')}/api/ig/c/${thread.trackingCode}`;
      const outboundLink =
        automation.destination === 'launch'
          ? destinationForAutomation(db, automation, input.origin)
          : trackedUrl;
      const linkText = linkCopy(
        db,
        input.accountId,
        automation.dmTemplate,
        thread.username,
        outboundLink
      );
      const outbound = richLinkMessage(automation, linkText, outboundLink);
      await input.client.sendTextMessage(
        settings.igUserId,
        input.senderId,
        outbound
      );
      thread.linkSent = true;
      automation.dmsSent += 1;
      automation.updatedAt = nowIso;
      return { handled: true, duplicate: false };
    }

    const gate = [...db.gates]
      .reverse()
      .find(
        (item) =>
          item.accountId === input.accountId &&
          item.commenterId === input.senderId &&
          !item.resolvedAt
      );
    if (!gate) return { handled: false, duplicate: false };

    const automation = db.automations.find(
      (item) => item.id === gate.automationId
    );
    if (!automation) return { handled: false, duplicate: false };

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

    if (status === 'yes') {
      gate.resolvedAt = nowIso;
      const agentStart = firstAgentQuestion(
        db,
        input.accountId,
        gate.username
      );
      if (automation.kind === 'agent' && agentStart) {
        await input.client.sendTextMessage(
          settings.igUserId,
          input.senderId,
          agentStart
        );
        db.agentThreads.push({
          id: id(),
          operatorId: input.operatorId,
          accountId: input.accountId,
          automationId: automation.id,
          commenterId: input.senderId,
          username: gate.username,
          questionIndex: 0,
          answers: [],
          trackingCode: gate.trackingCode,
          linkSent: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      } else {
        const trackedUrl = `${input.origin.replace(/\/$/, '')}/api/ig/c/${gate.trackingCode}`;
        const outboundLink =
          automation.destination === 'launch'
            ? destinationForAutomation(db, automation, input.origin)
            : trackedUrl;
        const body = linkCopy(
          db,
          input.accountId,
          automation.dmTemplate,
          gate.username,
          outboundLink
        );
        await input.client.sendTextMessage(
          settings.igUserId,
          input.senderId,
          richLinkMessage(automation, body, outboundLink)
        );
      }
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
    const automation = automationId
      ? db.automations.find((item) => item.id === automationId)
      : undefined;
    const destination = automation
      ? clickDestination(db, automation, gate?.destinationUrl)
      : undefined;
    if (!automationId || !destination || !automation) return null;
    automation.clicks += 1;
    db.clicks.push({
      id: id(),
      operatorId: automation.operatorId,
      accountId: automation.accountId,
      automationId,
      code: codeValue,
      createdAt: now.toISOString(),
    });
    rememberClick(db, {
      accountId: automation.accountId,
      automationId,
      code: codeValue,
      now: now.toISOString(),
    });
    if (/^\/g\/[a-z0-9-]+$/.test(destination)) {
      return {
        destination: `${destination}?c=${encodeURIComponent(codeValue)}`,
      };
    }
    return { destination };
  });
}

export async function publishDuePosts(
  store: IgStore,
  operatorId: string,
  client: IgMessagingClient,
  hasCredentials: boolean,
  now = new Date(),
  accountId?: string,
  postIds?: string[]
): Promise<{ published: number; failed: number }> {
  return store.transaction(async (db) => {
    const settings = settingsOf(db, operatorId, accountId);
    if (!settings || settings.archivedAt) return { published: 0, failed: 0 };
    const scopeId = accountId ?? settings.id;
    const due = db.posts.filter(
      (post) =>
        post.accountId === scopeId &&
        (!postIds || postIds.includes(post.id)) &&
        post.status === 'scheduled' &&
        new Date(post.scheduledAt).getTime() <= now.getTime()
    );
    let published = 0;
    let failed = 0;
    for (const post of due) {
      const recent = db.posts.filter(
        (item) =>
          item.accountId === scopeId &&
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
          let result: { mediaId: string };
          if (post.mediaKind === 'carousel') {
            const urls =
              post.imageUrls.length > 0 ? post.imageUrls : [post.imageUrl];
            result = await client.publishCarousel(
              settings.igUserId,
              urls,
              post.caption
            );
          } else if (post.mediaKind === 'reel') {
            result = await client.publishReel(
              settings.igUserId,
              post.videoUrl,
              post.caption
            );
          } else if (post.mediaKind === 'story') {
            result = await client.publishStory(settings.igUserId, {
              imageUrl: post.imageUrl || undefined,
              videoUrl: post.videoUrl || undefined,
            });
          } else {
            result = await client.publishImage(
              settings.igUserId,
              post.imageUrl,
              post.caption
            );
          }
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

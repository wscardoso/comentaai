import { PrismaClient } from '@prisma/client';

import { migrateDatabase } from './migrate';
import { emptyDatabase, IgStore } from './store';
import type {
  AgentThread,
  Automation,
  Click,
  CommentEvent,
  Database,
  DmFormat,
  FollowGate,
  InboundMid,
  Invite,
  MediaKind,
  OpeningQuestion,
  Operator,
  OperatorRole,
  PasswordReset,
  ScheduledPost,
  Settings,
} from './types';

function asDmFormat(value: string | null | undefined): DmFormat | null {
  return value === 'text' ||
    value === 'button' ||
    value === 'quick_reply' ||
    value === 'card'
    ? value
    : null;
}

function asMediaKind(value: string | null | undefined): MediaKind {
  return value === 'carousel' ||
    value === 'reel' ||
    value === 'story' ||
    value === 'image'
    ? value
    : 'image';
}

declare global {
  // eslint-disable-next-line no-var
  var __comentaaiPrisma: PrismaClient | undefined;
}

function prisma(): PrismaClient {
  if (!globalThis.__comentaaiPrisma) {
    globalThis.__comentaaiPrisma = new PrismaClient();
  }
  return globalThis.__comentaaiPrisma;
}

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

async function loadDatabase(): Promise<Database> {
  const client = prisma();
  const [
    installation,
    operators,
    accounts,
    automations,
    events,
    gates,
    agentThreads,
    clicks,
    questions,
    posts,
    inboundMids,
    invites,
    passwordResets,
  ] = await Promise.all([
    client.installation.findUnique({ where: { id: 'default' } }),
    client.operator.findMany(),
    client.account.findMany(),
    client.automation.findMany(),
    client.commentEvent.findMany(),
    client.followGate.findMany(),
    client.agentThread.findMany(),
    client.click.findMany(),
    client.openingQuestion.findMany(),
    client.scheduledPost.findMany(),
    client.inboundMid.findMany(),
    client.invite.findMany(),
    client.passwordReset.findMany(),
  ]);

  const db: Database = {
    version: 1,
    platformName: installation?.platformName || 'ComentaAI',
    operators: operators.map(
      (row): Operator => ({
        id: row.id,
        name: row.name,
        email: row.email,
        passwordHash: row.passwordHash,
        role: row.role as OperatorRole,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    settings: accounts.map(
      (row): Settings => ({
        id: row.id,
        operatorId: row.operatorId,
        sandbox: row.sandbox,
        panelTitle: row.panelTitle,
        accountName: row.accountName,
        igUsername: row.igUsername,
        igUserId: row.igUserId,
        pageId: row.pageId,
        graphVersion: row.graphVersion,
        loginHost: row.loginHost === 'instagram' ? 'instagram' : 'facebook',
        appId: row.appId,
        appSecretEnc: row.appSecretEnc,
        verifyToken: row.verifyToken,
        accessTokenEnc: row.accessTokenEnc,
        baselineReached: row.baselineReached,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })
    ),
    automations: automations.map(
      (row): Automation => ({
        id: row.id,
        operatorId: row.operatorId,
        accountId: row.accountId,
        name: row.name,
        keyword: row.keyword,
        matchMode: row.matchMode === 'exact' ? 'exact' : 'contains',
        publicReplyTemplate: row.publicReplyTemplate,
        dmTemplate: row.dmTemplate,
        linkUrl: row.linkUrl,
        scope: row.scope === 'one_post' ? 'one_post' : 'all_posts',
        postId: row.postId,
        followerOnly: row.followerOnly,
        kind: row.kind === 'agent' ? 'agent' : 'post',
        accent: row.accent === 'black' ? 'black' : 'default',
        dmFormat: asDmFormat(row.dmFormat) || 'text',
        buttonTitle: row.buttonTitle || 'Abrir link',
        cardTitle: row.cardTitle || 'Seu material',
        cardImageUrl: row.cardImageUrl || '',
        enabled: row.enabled,
        thumbnailHue: row.thumbnailHue,
        disparos: row.disparos,
        dmsSent: row.dmsSent,
        clicks: row.clicks,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })
    ),
    events: events.map(
      (row): CommentEvent => ({
        id: row.id,
        operatorId: row.operatorId,
        accountId: row.accountId,
        commentId: row.commentId,
        mediaId: row.mediaId,
        commenterId: row.commenterId,
        username: row.username,
        text: row.text,
        automationId: row.automationId,
        outcome:
          row.outcome === 'sent' ||
          row.outcome === 'gate' ||
          row.outcome === 'skipped' ||
          row.outcome === 'failed'
            ? row.outcome
            : 'skipped',
        reason: row.reason,
        dmBody: row.dmBody,
        dmFormat: asDmFormat(row.dmFormat),
        publicReplyBody: row.publicReplyBody,
        trackingCode: row.trackingCode,
        messageId: row.messageId,
        publicReplyId: row.publicReplyId,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    gates: gates.map(
      (row): FollowGate => ({
        id: row.id,
        operatorId: row.operatorId,
        accountId: row.accountId,
        commenterId: row.commenterId,
        commentId: row.commentId,
        automationId: row.automationId,
        trackingCode: row.trackingCode,
        destinationUrl: row.destinationUrl,
        username: row.username,
        nudgeSent: row.nudgeSent,
        resolvedAt: iso(row.resolvedAt),
        createdAt: row.createdAt.toISOString(),
      })
    ),
    agentThreads: agentThreads.map((row): AgentThread => {
      let answers: AgentThread['answers'] = [];
      try {
        const parsed = JSON.parse(row.answersJson) as AgentThread['answers'];
        if (Array.isArray(parsed)) answers = parsed;
      } catch {
        answers = [];
      }
      return {
        id: row.id,
        operatorId: row.operatorId,
        accountId: row.accountId,
        automationId: row.automationId,
        commenterId: row.commenterId,
        username: row.username,
        questionIndex: row.questionIndex,
        answers,
        trackingCode: row.trackingCode,
        linkSent: row.linkSent,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    }),
    clicks: clicks.map(
      (row): Click => ({
        id: row.id,
        operatorId: row.operatorId,
        accountId: row.accountId,
        automationId: row.automationId,
        code: row.code,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    questions: questions.map(
      (row): OpeningQuestion => ({
        id: row.id,
        operatorId: row.operatorId,
        accountId: row.accountId,
        prompt: row.prompt,
        enabled: row.enabled,
        position: row.position,
      })
    ),
    posts: posts.map(
      (row): ScheduledPost => ({
        id: row.id,
        operatorId: row.operatorId,
        accountId: row.accountId,
        caption: row.caption,
        imageUrl: row.imageUrl,
        imageUrls: row.imageUrls || [],
        videoUrl: row.videoUrl || '',
        mediaKind: asMediaKind(row.mediaKind),
        scheduledAt: row.scheduledAt.toISOString(),
        status:
          row.status === 'published' || row.status === 'failed'
            ? row.status
            : 'scheduled',
        error: row.error,
        publishedAt: iso(row.publishedAt),
        mediaId: row.mediaId,
      })
    ),
    inboundMids: inboundMids.map(
      (row): InboundMid => ({
        operatorId: row.operatorId,
        accountId: row.accountId,
        mid: row.mid,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    invites: invites.map(
      (row): Invite => ({
        id: row.id,
        email: row.email,
        role: row.role as OperatorRole,
        tokenHash: row.tokenHash,
        invitedBy: row.invitedBy,
        expiresAt: row.expiresAt.toISOString(),
        acceptedAt: iso(row.acceptedAt),
        createdAt: row.createdAt.toISOString(),
      })
    ),
    passwordResets: passwordResets.map(
      (row): PasswordReset => ({
        id: row.id,
        operatorId: row.operatorId,
        tokenHash: row.tokenHash,
        expiresAt: row.expiresAt.toISOString(),
        usedAt: iso(row.usedAt),
        createdAt: row.createdAt.toISOString(),
      })
    ),
  };
  return migrateDatabase(db);
}

async function saveDatabase(db: Database): Promise<void> {
  const client = prisma();
  await client.$transaction(async (tx) => {
    await tx.installation.upsert({
      where: { id: 'default' },
      create: { id: 'default', platformName: db.platformName },
      update: { platformName: db.platformName },
    });

    await tx.inboundMid.deleteMany();
    await tx.passwordReset.deleteMany();
    await tx.invite.deleteMany();
    await tx.click.deleteMany();
    await tx.agentThread.deleteMany();
    await tx.followGate.deleteMany();
    await tx.commentEvent.deleteMany();
    await tx.openingQuestion.deleteMany();
    await tx.scheduledPost.deleteMany();
    await tx.automation.deleteMany();
    await tx.account.deleteMany();
    await tx.operator.deleteMany();

    if (db.operators.length) {
      await tx.operator.createMany({
        data: db.operators.map((row) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          passwordHash: row.passwordHash,
          role: row.role,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if (db.settings.length) {
      await tx.account.createMany({
        data: db.settings.map((row) => ({
          id: row.id,
          operatorId: row.operatorId,
          sandbox: row.sandbox,
          panelTitle: row.panelTitle,
          accountName: row.accountName,
          igUsername: row.igUsername,
          igUserId: row.igUserId,
          pageId: row.pageId,
          graphVersion: row.graphVersion,
          loginHost: row.loginHost,
          appId: row.appId,
          appSecretEnc: row.appSecretEnc,
          verifyToken: row.verifyToken,
          accessTokenEnc: row.accessTokenEnc,
          baselineReached: row.baselineReached,
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        })),
      });
    }
    if (db.automations.length) {
      await tx.automation.createMany({
        data: db.automations.map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        })),
      });
    }
    if (db.events.length) {
      await tx.commentEvent.createMany({
        data: db.events.map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if (db.gates.length) {
      await tx.followGate.createMany({
        data: db.gates.map((row) => ({
          ...row,
          resolvedAt: row.resolvedAt ? new Date(row.resolvedAt) : null,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if (db.agentThreads.length) {
      await tx.agentThread.createMany({
        data: db.agentThreads.map((row) => ({
          id: row.id,
          operatorId: row.operatorId,
          accountId: row.accountId,
          automationId: row.automationId,
          commenterId: row.commenterId,
          username: row.username,
          questionIndex: row.questionIndex,
          answersJson: JSON.stringify(row.answers),
          trackingCode: row.trackingCode,
          linkSent: row.linkSent,
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        })),
      });
    }
    if (db.clicks.length) {
      await tx.click.createMany({
        data: db.clicks.map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if (db.questions.length) {
      await tx.openingQuestion.createMany({ data: db.questions });
    }
    if (db.posts.length) {
      await tx.scheduledPost.createMany({
        data: db.posts.map((row) => ({
          ...row,
          scheduledAt: new Date(row.scheduledAt),
          publishedAt: row.publishedAt ? new Date(row.publishedAt) : null,
        })),
      });
    }
    if (db.inboundMids.length) {
      await tx.inboundMid.createMany({
        data: db.inboundMids.map((row) => ({
          operatorId: row.operatorId,
          accountId: row.accountId,
          mid: row.mid,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if (db.invites.length) {
      await tx.invite.createMany({
        data: db.invites.map((row) => ({
          ...row,
          expiresAt: new Date(row.expiresAt),
          acceptedAt: row.acceptedAt ? new Date(row.acceptedAt) : null,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if (db.passwordResets.length) {
      await tx.passwordReset.createMany({
        data: db.passwordResets.map((row) => ({
          ...row,
          expiresAt: new Date(row.expiresAt),
          usedAt: row.usedAt ? new Date(row.usedAt) : null,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
  });
}

export function openPrismaStore(): IgStore {
  let snapshot = emptyDatabase();
  let boot = loadDatabase()
    .then((db) => {
      snapshot = db;
    })
    .catch((error) => {
      console.error('[comentaai] prisma load failed:', error);
      snapshot = emptyDatabase();
    });

  return new IgStore(
    snapshot,
    async (db) => {
      snapshot = structuredClone(db);
      await saveDatabase(db);
    },
    async () => {
      await boot;
      snapshot = await loadDatabase();
      return snapshot;
    }
  );
}

export async function importJsonDatabase(raw: unknown): Promise<void> {
  const db = migrateDatabase(raw);
  await saveDatabase(db);
}

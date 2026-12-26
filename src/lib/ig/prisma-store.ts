import { PrismaClient } from '@prisma/client';

import { migrateDatabase } from './migrate';
import { emptyDatabase, IgStore } from './store';
import type {
  AgentThread,
  Automation,
  Click,
  CommentEvent,
  Contact,
  ContactEvent,
  ContactEventKind,
  Conversation,
  ConversationStatus,
  Database,
  InboxMessage,
  InboxNote,
  MessageDirection,
  DmFormat,
  FollowGate,
  InboundMid,
  Invite,
  GroupMediaKind,
  GroupPost,
  GroupPostStatus,
  GroupSend,
  GroupMember,
  GroupSendStatus,
  Launch,
  LaunchEntry,
  LaunchGroup,
  LaunchGroupStatus,
  LaunchStatus,
  MediaKind,
  OpeningQuestion,
  Operator,
  OperatorRole,
  PasswordReset,
  ScheduledPost,
  Settings,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceStatus,
  WhatsAppNumber,
  WhatsAppNumberStatus,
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
    workspaces,
    members,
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
    contacts,
    contactEvents,
    launches,
    launchGroups,
    launchEntries,
    groupPosts,
    groupSends,
    conversations,
    messages,
    notes,
    whatsappNumbers,
    groupMembers,
  ] = await Promise.all([
    client.installation.findUnique({ where: { id: 'default' } }),
    client.operator.findMany(),
    client.workspace.findMany(),
    client.workspaceMember.findMany(),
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
    client.contact.findMany(),
    client.contactEvent.findMany(),
    client.launch.findMany(),
    client.launchGroup.findMany(),
    client.launchEntry.findMany(),
    client.groupPost.findMany(),
    client.groupSend.findMany(),
    client.conversation.findMany(),
    client.inboxMessage.findMany(),
    client.inboxNote.findMany(),
    client.whatsAppNumber.findMany(),
    client.groupMember.findMany(),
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
    workspaces: workspaces.map(
      (row): Workspace => ({
        id: row.id,
        name: row.name,
        status: row.status as WorkspaceStatus,
        ownerId: row.ownerId,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })
    ),
    members: members.map(
      (row): WorkspaceMember => ({
        workspaceId: row.workspaceId,
        operatorId: row.operatorId,
        role: row.role as WorkspaceRole,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    settings: accounts.map(
      (row): Settings => ({
        id: row.id,
        operatorId: row.operatorId,
        workspaceId: row.workspaceId || '',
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
        ...(row.placeholder ? { placeholder: true } : {}),
        ...(row.archivedAt ? { archivedAt: row.archivedAt.toISOString() } : {}),
        ...(row.grantedScopes.length ? { grantedScopes: row.grantedScopes } : {}),
        ...(row.webhookStatus
          ? { webhookStatus: row.webhookStatus as Settings['webhookStatus'] }
          : {}),
        ...(row.webhookError ? { webhookError: row.webhookError } : {}),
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
        destination:
          row.destination === 'launch' || row.destination === 'whatsapp'
            ? row.destination
            : 'instagram',
        whatsappMessage: row.whatsappMessage ?? '',
        launchId: row.launchId,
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
        workspaceId: row.workspaceId || '',
        workspaceRole: (row.workspaceRole as WorkspaceRole) || 'agent',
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
    contacts: contacts.map(
      (row): Contact => ({
        id: row.id,
        workspaceId: row.workspaceId,
        accountId: row.accountId,
        igsid: row.igsid,
        username: row.username,
        waJid: row.waJid,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })
    ),
    contactEvents: contactEvents.map(
      (row): ContactEvent => ({
        id: row.id,
        contactId: row.contactId,
        workspaceId: row.workspaceId,
        accountId: row.accountId,
        kind: row.kind as ContactEventKind,
        eventId: row.eventId,
        automationId: row.automationId,
        text: row.text,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    launches: launches.map(
      (row): Launch => ({
        id: row.id,
        workspaceId: row.workspaceId,
        accountId: row.accountId,
        operatorId: row.operatorId,
        name: row.name,
        slug: row.slug,
        capacity: row.capacity,
        margin: row.margin,
        status: row.status as LaunchStatus,
        queueEmpty: row.queueEmpty,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })
    ),
    launchGroups: launchGroups.map(
      (row): LaunchGroup => ({
        id: row.id,
        launchId: row.launchId,
        workspaceId: row.workspaceId,
        name: row.name,
        inviteUrl: row.inviteUrl,
        capacity: row.capacity,
        filled: row.filled,
        status: row.status as LaunchGroupStatus,
        position: row.position,
        waJid: row.waJid,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    launchEntries: launchEntries.map(
      (row): LaunchEntry => ({
        id: row.id,
        launchId: row.launchId,
        groupId: row.groupId,
        workspaceId: row.workspaceId,
        contactId: row.contactId,
        igsid: row.igsid,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    groupPosts: groupPosts.map(
      (row): GroupPost => ({
        id: row.id,
        workspaceId: row.workspaceId,
        launchId: row.launchId,
        operatorId: row.operatorId,
        body: row.body,
        mediaKind: row.mediaKind as GroupMediaKind,
        mediaUrl: row.mediaUrl,
        scheduledAt: row.scheduledAt.toISOString(),
        status: row.status as GroupPostStatus,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })
    ),
    groupSends: groupSends.map(
      (row): GroupSend => ({
        id: row.id,
        postId: row.postId,
        groupId: row.groupId,
        launchId: row.launchId,
        workspaceId: row.workspaceId,
        status: row.status as GroupSendStatus,
        error: row.error,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    conversations: conversations.map(
      (row): Conversation => ({
        id: row.id,
        workspaceId: row.workspaceId,
        accountId: row.accountId,
        contactId: row.contactId,
        channel: row.channel === 'whatsapp' ? 'whatsapp' : 'instagram',
        status: row.status as ConversationStatus,
        assigneeId: row.assigneeId,
        labels: (() => {
          try {
            const parsed = JSON.parse(row.labels) as unknown;
            return Array.isArray(parsed)
              ? parsed.filter((item): item is string => typeof item === 'string')
              : [];
          } catch {
            return [];
          }
        })(),
        lastMessageAt: row.lastMessageAt.toISOString(),
        windowExpiresAt: iso(row.windowExpiresAt),
        createdAt: row.createdAt.toISOString(),
      })
    ),
    messages: messages.map(
      (row): InboxMessage => ({
        id: row.id,
        conversationId: row.conversationId,
        workspaceId: row.workspaceId,
        direction: row.direction as MessageDirection,
        text: row.text,
        mid: row.mid,
        operatorId: row.operatorId,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    notes: notes.map(
      (row): InboxNote => ({
        id: row.id,
        conversationId: row.conversationId,
        workspaceId: row.workspaceId,
        operatorId: row.operatorId,
        body: row.body,
        createdAt: row.createdAt.toISOString(),
      })
    ),
    whatsappNumbers: whatsappNumbers.map(
      (row): WhatsAppNumber => ({
        id: row.id,
        workspaceId: row.workspaceId,
        accountId: row.accountId,
        phone: row.phone,
        status: row.status as WhatsAppNumberStatus,
        sessionEnc: row.sessionEnc,
        pairingCode: row.pairingCode,
        lastError: row.lastError,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })
    ),
    groupMembers: groupMembers.map(
      (row): GroupMember => ({
        id: row.id,
        groupId: row.groupId,
        workspaceId: row.workspaceId,
        phone: row.phone,
        waJid: row.waJid,
        contactId: row.contactId,
        joinedAt: row.joinedAt.toISOString(),
        leftAt: iso(row.leftAt),
      })
    ),
  };
  const facebookConnections = await prisma().facebookConnection.findMany();
  db.facebookConnections = facebookConnections.map((row) => ({
    id: row.id,
    operatorId: row.operatorId,
    workspaceId: row.workspaceId,
    accessTokenEnc: row.accessTokenEnc,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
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

    await tx.inboxNote.deleteMany();
    await tx.inboxMessage.deleteMany();
    await tx.conversation.deleteMany();
    await tx.groupMember.deleteMany();
    await tx.whatsAppNumber.deleteMany();
    await tx.groupSend.deleteMany();
    await tx.groupPost.deleteMany();
    await tx.launchEntry.deleteMany();
    await tx.launchGroup.deleteMany();
    await tx.launch.deleteMany();
    await tx.contactEvent.deleteMany();
    await tx.contact.deleteMany();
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
    await tx.workspaceMember.deleteMany();
    await tx.workspace.deleteMany();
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
    if (db.workspaces.length) {
      await tx.workspace.createMany({
        data: db.workspaces.map((row) => ({
          id: row.id,
          name: row.name,
          status: row.status,
          ownerId: row.ownerId,
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        })),
      });
    }
    if (db.members.length) {
      await tx.workspaceMember.createMany({
        data: db.members.map((row) => ({
          workspaceId: row.workspaceId,
          operatorId: row.operatorId,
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
          workspaceId: row.workspaceId,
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
          placeholder: Boolean(row.placeholder),
          archivedAt: row.archivedAt ? new Date(row.archivedAt) : null,
          grantedScopes: row.grantedScopes ?? [],
          webhookStatus: row.webhookStatus ?? null,
          webhookError: row.webhookError ?? null,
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
    if (db.contacts.length) {
      await tx.contact.createMany({
        data: db.contacts.map((row) => ({
          id: row.id,
          workspaceId: row.workspaceId,
          accountId: row.accountId,
          igsid: row.igsid,
          username: row.username,
          waJid: row.waJid,
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        })),
      });
    }
    if (db.contactEvents.length) {
      await tx.contactEvent.createMany({
        data: db.contactEvents.map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if ((db.launches ?? []).length) {
      await tx.launch.createMany({
        data: (db.launches ?? []).map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        })),
      });
    }
    if ((db.launchGroups ?? []).length) {
      await tx.launchGroup.createMany({
        data: (db.launchGroups ?? []).map((row) => ({
          id: row.id,
          launchId: row.launchId,
          workspaceId: row.workspaceId,
          name: row.name,
          inviteUrl: row.inviteUrl,
          capacity: row.capacity,
          filled: row.filled,
          status: row.status,
          position: row.position,
          waJid: row.waJid,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if ((db.launchEntries ?? []).length) {
      await tx.launchEntry.createMany({
        data: (db.launchEntries ?? []).map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if ((db.groupPosts ?? []).length) {
      await tx.groupPost.createMany({
        data: (db.groupPosts ?? []).map((row) => ({
          ...row,
          scheduledAt: new Date(row.scheduledAt),
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        })),
      });
    }
    if ((db.groupSends ?? []).length) {
      await tx.groupSend.createMany({
        data: (db.groupSends ?? []).map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if ((db.conversations ?? []).length) {
      await tx.conversation.createMany({
        data: (db.conversations ?? []).map((row) => ({
          id: row.id,
          workspaceId: row.workspaceId,
          accountId: row.accountId,
          contactId: row.contactId,
          channel: row.channel,
          status: row.status,
          assigneeId: row.assigneeId,
          labels: JSON.stringify(row.labels),
          lastMessageAt: new Date(row.lastMessageAt),
          windowExpiresAt: row.windowExpiresAt
            ? new Date(row.windowExpiresAt)
            : null,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if ((db.messages ?? []).length) {
      await tx.inboxMessage.createMany({
        data: (db.messages ?? []).map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if ((db.notes ?? []).length) {
      await tx.inboxNote.createMany({
        data: (db.notes ?? []).map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt),
        })),
      });
    }
    if ((db.whatsappNumbers ?? []).length) {
      await tx.whatsAppNumber.createMany({
        data: (db.whatsappNumbers ?? []).map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        })),
      });
    }
    await tx.facebookConnection.deleteMany();
    if ((db.facebookConnections ?? []).length) {
      await tx.facebookConnection.createMany({
        data: (db.facebookConnections ?? []).map((row) => ({
          ...row,
          expiresAt: new Date(row.expiresAt),
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        })),
      });
    }
    if ((db.groupMembers ?? []).length) {
      await tx.groupMember.createMany({
        data: (db.groupMembers ?? []).map((row) => ({
          ...row,
          joinedAt: new Date(row.joinedAt),
          leftAt: row.leftAt ? new Date(row.leftAt) : null,
        })),
      });
    }
  }, { maxWait: 10_000, timeout: 60_000 });
}

export function openPrismaStore(): IgStore {
  let snapshot = emptyDatabase();
  const boot = loadDatabase()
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

export async function importJsonDatabase(
  raw: unknown,
  options: { replace?: boolean } = {}
): Promise<void> {
  const db = migrateDatabase(raw);
  const client = prisma();
  try {
    if (!options.replace) {
      const [operators, workspaces, accounts] = await Promise.all([
        client.operator.count(),
        client.workspace.count(),
        client.account.count(),
      ]);
      if (operators || workspaces || accounts) {
        throw new Error(
          'O PostgreSQL já contém dados. Use --replace somente após fazer um backup.'
        );
      }
    }
    await saveDatabase(db);
  } finally {
    await client.$disconnect();
  }
}

export async function checkDatabaseHealth(): Promise<void> {
  await prisma().$queryRaw`SELECT 1`;
}

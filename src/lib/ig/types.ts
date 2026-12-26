export type LoginHost = 'facebook' | 'instagram';
export type AutomationKind = 'post' | 'agent';
export type AutomationScope = 'one_post' | 'all_posts';
export type MatchMode = 'contains' | 'exact';
export type Accent = 'default' | 'black';
export type CommentOutcome = 'sent' | 'gate' | 'skipped' | 'failed';
export type PostStatus = 'scheduled' | 'published' | 'failed';
export type FollowerStatus = 'yes' | 'no' | 'unknown';
export type OperatorRole = 'admin' | 'member';
export type WorkspaceRole = 'owner' | 'manager' | 'agent' | 'viewer';
export type WorkspaceStatus = 'active' | 'paused' | 'setup';
export type DmFormat = 'text' | 'button' | 'quick_reply' | 'card';
export type MediaKind = 'image' | 'carousel' | 'reel' | 'story';
export type InstagramState = 'connected' | 'demo' | 'missing_token' | 'none';
export type AutomationDestination = 'instagram' | 'launch' | 'whatsapp';
export type LaunchStatus = 'active' | 'paused' | 'done';
export type LaunchGroupStatus = 'open' | 'full' | 'closed';
export type GroupMediaKind = 'text' | 'image' | 'audio' | 'video' | 'file';
export type GroupPostStatus = 'scheduled' | 'published' | 'failed';
export type GroupSendStatus = 'sent' | 'failed';
export type ConversationStatus = 'open' | 'closed';
export type MessageDirection = 'in' | 'out';
export type ContactEventKind =
  | 'comment'
  | 'dm'
  | 'gate'
  | 'agent'
  | 'click'
  | 'skip'
  | 'join'
  | 'leave';
export type WhatsAppNumberStatus = 'pairing' | 'connected' | 'disconnected';
export type WhatsAppState = 'connected' | 'disconnected' | 'none';

export type OutboundMessage = {
  text?: string;
  quick_replies?: {
    content_type: 'text';
    title: string;
    payload: string;
  }[];
  attachment?: {
    type: 'template';
    payload: Record<string, unknown>;
  };
};

export type Operator = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: OperatorRole;
  createdAt: string;
};

export type Workspace = {
  id: string;
  name: string;
  status: WorkspaceStatus;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceMember = {
  workspaceId: string;
  operatorId: string;
  role: WorkspaceRole;
  createdAt: string;
};

export type Settings = {
  /** Instagram account id inside this installation. */
  id: string;
  /** Authorship of the account. Isolation is workspaceId. */
  operatorId: string;
  workspaceId: string;
  sandbox: boolean;
  panelTitle: string;
  accountName: string;
  igUsername: string;
  igUserId: string;
  pageId: string;
  graphVersion: string;
  loginHost: LoginHost;
  appId: string;
  appSecretEnc: string | null;
  verifyToken: string;
  accessTokenEnc: string | null;
  /** Historical people-reached count not represented as events. */
  baselineReached: number;
  createdAt: string;
  updatedAt: string;
  placeholder?: boolean;
  archivedAt?: string | null;
  grantedScopes?: string[];
  webhookStatus?: 'subscribed' | 'failed' | null;
  webhookError?: string | null;
};

export type FacebookConnection = {
  id: string;
  operatorId: string;
  workspaceId: string;
  accessTokenEnc: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
};

export type Automation = {
  id: string;
  operatorId: string;
  accountId: string;
  name: string;
  keyword: string;
  matchMode: MatchMode;
  publicReplyTemplate: string;
  dmTemplate: string;
  linkUrl: string;
  scope: AutomationScope;
  postId: string | null;
  followerOnly: boolean;
  kind: AutomationKind;
  accent: Accent;
  dmFormat: DmFormat;
  buttonTitle: string;
  cardTitle: string;
  cardImageUrl: string;
  enabled: boolean;
  thumbnailHue: number;
  disparos: number;
  dmsSent: number;
  clicks: number;
  destination?: AutomationDestination;
  launchId?: string | null;
  whatsappMessage?: string;
  createdAt: string;
  updatedAt: string;
};

export type CommentEvent = {
  id: string;
  operatorId: string;
  accountId: string;
  commentId: string;
  mediaId: string | null;
  commenterId: string;
  username: string;
  text: string;
  automationId: string | null;
  outcome: CommentOutcome;
  reason: string | null;
  dmBody: string | null;
  dmFormat: DmFormat | null;
  publicReplyBody: string | null;
  trackingCode: string | null;
  messageId: string | null;
  publicReplyId: string | null;
  createdAt: string;
};

export type FollowGate = {
  id: string;
  operatorId: string;
  accountId: string;
  commenterId: string;
  commentId: string;
  automationId: string;
  trackingCode: string;
  destinationUrl: string;
  username: string;
  nudgeSent: boolean;
  resolvedAt: string | null;
  createdAt: string;
};

export type AgentThread = {
  id: string;
  operatorId: string;
  accountId: string;
  automationId: string;
  commenterId: string;
  username: string;
  questionIndex: number;
  answers: { prompt: string; answer: string }[];
  trackingCode: string;
  linkSent: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Click = {
  id: string;
  operatorId: string;
  accountId: string;
  automationId: string;
  code: string;
  createdAt: string;
};

export type OpeningQuestion = {
  id: string;
  operatorId: string;
  accountId: string;
  prompt: string;
  enabled: boolean;
  position: number;
};

export type ScheduledPost = {
  id: string;
  operatorId: string;
  accountId: string;
  caption: string;
  imageUrl: string;
  /** Extra image URLs for carousel (imageUrl is the first). */
  imageUrls: string[];
  /** Video URL for reel or story video. */
  videoUrl: string;
  mediaKind: MediaKind;
  scheduledAt: string;
  status: PostStatus;
  error: string | null;
  publishedAt: string | null;
  mediaId: string | null;
};

export type InboundMid = {
  operatorId: string;
  accountId: string;
  mid: string;
  createdAt: string;
};

export type Invite = {
  id: string;
  email: string;
  /** Installation role kept for old invites. New invites use workspaceRole. */
  role: OperatorRole;
  workspaceId: string;
  workspaceRole: WorkspaceRole;
  tokenHash: string;
  invitedBy: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
};

export type Launch = {
  id: string;
  workspaceId: string;
  accountId: string;
  operatorId: string;
  name: string;
  slug: string;
  capacity: number;
  margin: number;
  status: LaunchStatus;
  queueEmpty: boolean;
  createdAt: string;
  updatedAt: string;
};

export type LaunchGroup = {
  id: string;
  launchId: string;
  workspaceId: string;
  name: string;
  inviteUrl: string;
  capacity: number;
  filled: number;
  status: LaunchGroupStatus;
  position: number;
  waJid: string | null;
  createdAt: string;
};

export type WhatsAppNumber = {
  id: string;
  workspaceId: string;
  accountId?: string | null;
  phone: string;
  status: WhatsAppNumberStatus;
  sessionEnc: string | null;
  pairingCode: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
};

export type GroupMember = {
  id: string;
  groupId: string;
  workspaceId: string;
  phone: string;
  waJid: string | null;
  contactId: string | null;
  joinedAt: string;
  leftAt: string | null;
};

export type GroupPost = {
  id: string;
  workspaceId: string;
  launchId: string;
  operatorId: string;
  body: string;
  mediaKind: GroupMediaKind;
  mediaUrl: string;
  scheduledAt: string;
  status: GroupPostStatus;
  createdAt: string;
  updatedAt: string;
};

export type GroupSend = {
  id: string;
  postId: string;
  groupId: string;
  launchId: string;
  workspaceId: string;
  status: GroupSendStatus;
  error: string | null;
  createdAt: string;
};

export type LaunchEntry = {
  id: string;
  launchId: string;
  groupId: string;
  workspaceId: string;
  contactId: string | null;
  igsid: string | null;
  createdAt: string;
};

export type Conversation = {
  id: string;
  workspaceId: string;
  accountId: string;
  contactId: string;
  channel: 'instagram' | 'whatsapp';
  status: ConversationStatus;
  assigneeId: string | null;
  labels: string[];
  lastMessageAt: string;
  windowExpiresAt: string | null;
  createdAt: string;
};

export type InboxMessage = {
  id: string;
  conversationId: string;
  workspaceId: string;
  direction: MessageDirection;
  text: string;
  mid: string | null;
  operatorId: string | null;
  createdAt: string;
};

export type InboxNote = {
  id: string;
  conversationId: string;
  workspaceId: string;
  operatorId: string;
  body: string;
  createdAt: string;
};

export type Contact = {
  id: string;
  workspaceId: string;
  accountId: string;
  igsid: string;
  username: string;
  waJid: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ContactEvent = {
  id: string;
  contactId: string;
  workspaceId: string;
  accountId: string;
  kind: ContactEventKind;
  eventId: string | null;
  automationId: string | null;
  text: string;
  createdAt: string;
};

export type PasswordReset = {
  id: string;
  operatorId: string;
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
};

export type Database = {
  version: 1;
  /** Installation name shown on login, the browser tab, the sidebar, and mail. */
  platformName: string;
  operators: Operator[];
  workspaces: Workspace[];
  members: WorkspaceMember[];
  settings: Settings[];
  automations: Automation[];
  events: CommentEvent[];
  gates: FollowGate[];
  agentThreads: AgentThread[];
  clicks: Click[];
  questions: OpeningQuestion[];
  posts: ScheduledPost[];
  inboundMids: InboundMid[];
  invites: Invite[];
  passwordResets: PasswordReset[];
  contacts: Contact[];
  contactEvents: ContactEvent[];
  launches: Launch[];
  launchGroups: LaunchGroup[];
  launchEntries: LaunchEntry[];
  groupPosts: GroupPost[];
  groupSends: GroupSend[];
  conversations: Conversation[];
  messages: InboxMessage[];
  notes: InboxNote[];
  whatsappNumbers: WhatsAppNumber[];
  groupMembers: GroupMember[];
  facebookConnections?: FacebookConnection[];
};

export type InboundComment = {
  commentId: string;
  text: string;
  mediaId: string | null;
  mediaProductType: string | null;
  commenterId: string;
  username: string;
  commentedAt: string | null;
  /**
   * Set by the simulator and by tests. Undefined asks the Graph client.
   * Null means the API could not say (no consent yet).
   */
  isFollower?: boolean | null;
};

export type IgMessagingClient = {
  sendPrivateReply(
    igUserId: string,
    commentId: string,
    message: string | OutboundMessage
  ): Promise<{ messageId: string }>;
  sendTextMessage(
    igUserId: string,
    recipientId: string,
    message: string | OutboundMessage
  ): Promise<{ messageId: string }>;
  replyToComment(commentId: string, message: string): Promise<{ id: string }>;
  followerStatus(igsid: string): Promise<FollowerStatus>;
  publishImage(
    igUserId: string,
    imageUrl: string,
    caption: string
  ): Promise<{ mediaId: string }>;
  publishCarousel(
    igUserId: string,
    imageUrls: string[],
    caption: string
  ): Promise<{ mediaId: string }>;
  publishReel(
    igUserId: string,
    videoUrl: string,
    caption: string
  ): Promise<{ mediaId: string }>;
  publishStory(
    igUserId: string,
    input: { imageUrl?: string; videoUrl?: string }
  ): Promise<{ mediaId: string }>;
};

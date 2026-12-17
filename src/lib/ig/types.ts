export type LoginHost = 'facebook' | 'instagram';
export type AutomationKind = 'post' | 'agent';
export type AutomationScope = 'one_post' | 'all_posts';
export type MatchMode = 'contains' | 'exact';
export type Accent = 'default' | 'black';
export type CommentOutcome = 'sent' | 'gate' | 'skipped' | 'failed';
export type PostStatus = 'scheduled' | 'published' | 'failed';
export type FollowerStatus = 'yes' | 'no' | 'unknown';
export type OperatorRole = 'admin' | 'member';
export type DmFormat = 'text' | 'button' | 'quick_reply' | 'card';
export type MediaKind = 'image' | 'carousel' | 'reel' | 'story';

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

export type Settings = {
  /** Instagram account id inside this installation. */
  id: string;
  operatorId: string;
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
  role: OperatorRole;
  tokenHash: string;
  invitedBy: string;
  expiresAt: string;
  acceptedAt: string | null;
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

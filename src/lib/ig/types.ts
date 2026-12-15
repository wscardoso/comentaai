export type LoginHost = 'facebook' | 'instagram';
export type AutomationKind = 'post' | 'agent';
export type AutomationScope = 'one_post' | 'all_posts';
export type MatchMode = 'contains' | 'exact';
export type Accent = 'default' | 'black';
export type CommentOutcome = 'sent' | 'gate' | 'skipped' | 'failed';
export type PostStatus = 'scheduled' | 'published' | 'failed';
export type FollowerStatus = 'yes' | 'no' | 'unknown';

export type Operator = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
};

export type Settings = {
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
  commentId: string;
  mediaId: string | null;
  commenterId: string;
  username: string;
  text: string;
  automationId: string | null;
  outcome: CommentOutcome;
  reason: string | null;
  dmBody: string | null;
  publicReplyBody: string | null;
  trackingCode: string | null;
  messageId: string | null;
  publicReplyId: string | null;
  createdAt: string;
};

export type FollowGate = {
  id: string;
  operatorId: string;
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

export type Click = {
  id: string;
  operatorId: string;
  automationId: string;
  code: string;
  createdAt: string;
};

export type OpeningQuestion = {
  id: string;
  operatorId: string;
  prompt: string;
  enabled: boolean;
  position: number;
};

export type ScheduledPost = {
  id: string;
  operatorId: string;
  caption: string;
  imageUrl: string;
  scheduledAt: string;
  status: PostStatus;
  error: string | null;
  publishedAt: string | null;
  mediaId: string | null;
};

export type InboundMid = {
  operatorId: string;
  mid: string;
  createdAt: string;
};

export type Database = {
  version: 1;
  operators: Operator[];
  settings: Settings[];
  automations: Automation[];
  events: CommentEvent[];
  gates: FollowGate[];
  clicks: Click[];
  questions: OpeningQuestion[];
  posts: ScheduledPost[];
  inboundMids: InboundMid[];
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
    text: string
  ): Promise<{ messageId: string }>;
  sendTextMessage(
    igUserId: string,
    recipientId: string,
    text: string
  ): Promise<{ messageId: string }>;
  replyToComment(commentId: string, message: string): Promise<{ id: string }>;
  followerStatus(igsid: string): Promise<FollowerStatus>;
  publishImage(
    igUserId: string,
    imageUrl: string,
    caption: string
  ): Promise<{ mediaId: string }>;
};

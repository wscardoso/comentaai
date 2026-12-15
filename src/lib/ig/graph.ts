import type { FollowerStatus, IgMessagingClient, LoginHost } from './types';

export type GraphConfig = {
  loginHost: LoginHost;
  graphVersion: string;
  accessToken: string;
  pageId: string;
  igUserId: string;
  fetchImpl?: typeof fetch;
};

export function graphHost(loginHost: LoginHost): string {
  return loginHost === 'instagram'
    ? 'https://graph.instagram.com'
    : 'https://graph.facebook.com';
}

/**
 * Official Instagram Graph calls only.
 *
 * Private reply: POST /{ig-id}/messages with recipient.comment_id
 * (Instagram Platform). When a Facebook Page id is configured we post
 * to /{page-id}/messages, which is the Messenger Platform form of the
 * same private reply.
 *
 * Public reply: POST /{comment-id}/replies
 * Follow check: GET /{igsid}?fields=is_user_follow_business
 * Publish: POST /{ig-id}/media then /{ig-id}/media_publish
 */
export function createGraphClient(config: GraphConfig): IgMessagingClient {
  const fetchImpl = config.fetchImpl ?? fetch;
  const host = graphHost(config.loginHost);
  const version = config.graphVersion.replace(/^\/*/, '');
  const messagesNode =
    config.loginHost === 'facebook' && config.pageId
      ? config.pageId
      : config.igUserId;

  async function request(
    method: 'GET' | 'POST',
    nodePath: string,
    body?: unknown,
    query?: Record<string, string>
  ): Promise<Record<string, unknown>> {
    const url = new URL(`${host}/${version}/${nodePath}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        url.searchParams.set(key, value);
      }
    }
    const response = await fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await response.json().catch(() => ({}))) as {
      error?: { message?: string; code?: number };
    } & Record<string, unknown>;
    if (!response.ok) {
      const message = json.error?.message || `Graph API ${response.status}`;
      const error = new Error(message) as Error & { status?: number };
      error.status = response.status;
      throw error;
    }
    return json;
  }

  return {
    async sendPrivateReply(_igUserId, commentId, text) {
      const json = await request('POST', `${messagesNode}/messages`, {
        recipient: { comment_id: commentId },
        message: { text },
      });
      return { messageId: String(json.message_id ?? '') };
    },
    async sendTextMessage(_igUserId, recipientId, text) {
      const json = await request('POST', `${messagesNode}/messages`, {
        recipient: { id: recipientId },
        message: { text },
      });
      return { messageId: String(json.message_id ?? '') };
    },
    async replyToComment(commentId, message) {
      const json = await request('POST', `${commentId}/replies`, { message });
      return { id: String(json.id ?? '') };
    },
    async followerStatus(igsid) {
      try {
        const json = await request('GET', igsid, undefined, {
          fields: 'is_user_follow_business',
        });
        if (json.is_user_follow_business === true) return 'yes';
        if (json.is_user_follow_business === false) return 'no';
        return 'unknown';
      } catch {
        // A comment alone does not grant profile consent. Unknown is
        // not the same as "does not follow".
        return 'unknown';
      }
    },
    async publishImage(igUserId, imageUrl, caption) {
      const created = await request('POST', `${igUserId}/media`, {
        image_url: imageUrl,
        caption,
      });
      const published = await request('POST', `${igUserId}/media_publish`, {
        creation_id: created.id,
      });
      return { mediaId: String(published.id ?? '') };
    },
  };
}

export function createSandboxClient(): IgMessagingClient {
  return {
    async sendPrivateReply() {
      return { messageId: `sandbox_dm_${cryptoRandom()}` };
    },
    async sendTextMessage() {
      return { messageId: `sandbox_msg_${cryptoRandom()}` };
    },
    async replyToComment() {
      return { id: `sandbox_reply_${cryptoRandom()}` };
    },
    async followerStatus(): Promise<FollowerStatus> {
      return 'unknown';
    },
    async publishImage() {
      return { mediaId: `sandbox_media_${cryptoRandom()}` };
    },
  };
}

function cryptoRandom(): string {
  return Math.random().toString(36).slice(2, 10);
}

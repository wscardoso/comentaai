import { asOutboundMessage } from './dm';
import type {
  FollowerStatus,
  IgMessagingClient,
  LoginHost,
  OutboundMessage,
} from './types';

export type GraphConfig = {
  loginHost: LoginHost;
  graphVersion: string;
  accessToken: string;
  pageId: string;
  igUserId: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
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
 * Public reply: POST /{comment-id}/replies
 * Follow check: GET /{igsid}?fields=is_user_follow_business
 * Publish: image, carousel, reel, story via Content Publishing API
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
      error?: { message?: string; code?: number; error_subcode?: number };
    } & Record<string, unknown>;
    if (!response.ok) {
      const message = json.error?.message || `Graph API ${response.status}`;
      const error = new Error(message) as Error & {
        status?: number;
        code?: number;
        subcode?: number;
      };
      error.status = response.status;
      error.code = json.error?.code;
      error.subcode = json.error?.error_subcode;
      throw error;
    }
    return json;
  }

  function messageBody(message: string | OutboundMessage) {
    return asOutboundMessage(message);
  }

  const sleep =
    config.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  async function waitForContainer(
    containerId: unknown,
    video = false
  ): Promise<string> {
    if (!containerId) {
      throw new Error('O Instagram não retornou o identificador da mídia.');
    }
    const id = String(containerId);
    const limit = video ? 120_000 : 30_000;
    let waited = 0;
    for (;;) {
      const result = await request('GET', id, undefined, {
        fields: 'status_code,status',
      });
      const status = String(result.status_code ?? '');
      if (status === 'FINISHED') return id;
      if (status === 'ERROR' || status === 'EXPIRED') {
        throw new Error(
          status === 'EXPIRED'
            ? 'A mídia expirou no Instagram antes da publicação. Tente novamente.'
            : 'O Instagram não conseguiu processar a mídia. Verifique o arquivo e tente novamente.'
        );
      }
      if (status === 'PUBLISHED') {
        throw new Error('Esta mídia já foi publicada no Instagram.');
      }
      if (waited >= limit) {
        throw new Error(
          'O Instagram excedeu o tempo para preparar a mídia. Tente novamente.'
        );
      }
      const delay = Math.min(waited < 10_000 ? 1_000 : 5_000, limit - waited);
      await sleep(delay);
      waited += delay;
    }
  }

  function mediaNotReady(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    const details = error as Error & { code?: number; subcode?: number };
    return (
      details.code === 9007 ||
      details.subcode === 2207027 ||
      /media id is not available/i.test(error.message)
    );
  }

  async function publishContainer(
    igUserId: string,
    containerId: unknown,
    video = false
  ): Promise<{ mediaId: string }> {
    const id = await waitForContainer(containerId, video);
    for (let attempt = 0; ; attempt += 1) {
      try {
        const published = await request('POST', `${igUserId}/media_publish`, {
          creation_id: id,
        });
        return { mediaId: String(published.id ?? '') };
      } catch (error) {
        if (attempt >= 3 || !mediaNotReady(error)) throw error;
        await sleep(2_000 * (attempt + 1));
        await waitForContainer(id, video);
      }
    }
  }

  return {
    async sendPrivateReply(_igUserId, commentId, message) {
      const json = await request('POST', `${messagesNode}/messages`, {
        recipient: { comment_id: commentId },
        message: messageBody(message),
      });
      return { messageId: String(json.message_id ?? '') };
    },
    async sendTextMessage(_igUserId, recipientId, message) {
      const json = await request('POST', `${messagesNode}/messages`, {
        recipient: { id: recipientId },
        message: messageBody(message),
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
        return 'unknown';
      }
    },
    async publishImage(igUserId, imageUrl, caption) {
      const created = await request('POST', `${igUserId}/media`, {
        image_url: imageUrl,
        caption,
      });
      return publishContainer(igUserId, created.id);
    },
    async publishCarousel(igUserId, imageUrls, caption) {
      const children: string[] = [];
      for (const imageUrl of imageUrls) {
        const child = await request('POST', `${igUserId}/media`, {
          image_url: imageUrl,
          is_carousel_item: true,
        });
        children.push(await waitForContainer(child.id));
      }
      const created = await request('POST', `${igUserId}/media`, {
        media_type: 'CAROUSEL',
        children: children.join(','),
        caption,
      });
      return publishContainer(igUserId, created.id);
    },
    async publishReel(igUserId, videoUrl, caption) {
      const created = await request('POST', `${igUserId}/media`, {
        media_type: 'REELS',
        video_url: videoUrl,
        caption,
      });
      return publishContainer(igUserId, created.id, true);
    },
    async publishStory(igUserId, input) {
      const body = input.videoUrl
        ? { media_type: 'STORIES', video_url: input.videoUrl }
        : { media_type: 'STORIES', image_url: input.imageUrl };
      const created = await request('POST', `${igUserId}/media`, body);
      return publishContainer(igUserId, created.id, Boolean(input.videoUrl));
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
    async publishCarousel() {
      return { mediaId: `sandbox_carousel_${cryptoRandom()}` };
    },
    async publishReel() {
      return { mediaId: `sandbox_reel_${cryptoRandom()}` };
    },
    async publishStory() {
      return { mediaId: `sandbox_story_${cryptoRandom()}` };
    },
  };
}

function cryptoRandom(): string {
  return Math.random().toString(36).slice(2, 10);
}

import crypto from 'node:crypto';

import type { LoginHost } from './types';

export type OAuthConfig = {
  appId: string;
  appSecret: string;
  loginHost: LoginHost;
  graphVersion: string;
};

export type ConnectedAccount = {
  accessToken: string;
  igUserId: string;
  igUsername: string;
  accountName: string;
  pageId: string;
};

const FACEBOOK_SCOPES = [
  'instagram_basic',
  'instagram_manage_comments',
  'instagram_manage_messages',
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_metadata',
  'business_management',
  'instagram_content_publish',
].join(',');

const INSTAGRAM_SCOPES = [
  'instagram_business_basic',
  'instagram_business_manage_comments',
  'instagram_business_manage_messages',
  'instagram_business_content_publish',
].join(',');

export function oauthConfigured(): boolean {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

export function oauthConfig(
  loginHost: LoginHost = 'facebook',
  graphVersion = 'v23.0'
): OAuthConfig | null {
  if (loginHost === 'instagram') {
    const appId = process.env.INSTAGRAM_APP_ID || '';
    const appSecret = process.env.INSTAGRAM_APP_SECRET || '';
    if (!appId || !appSecret) return null;
    return { appId, appSecret, loginHost, graphVersion };
  }
  const appId = process.env.META_APP_ID || '';
  const appSecret = process.env.META_APP_SECRET || '';
  if (!appId || !appSecret) return null;
  return { appId, appSecret, loginHost, graphVersion };
}

export function createOAuthState(payload: {
  operatorId: string;
  accountId: string;
  loginHost: LoginHost;
  returnOrigin?: string;
}): string {
  const body = Buffer.from(
    JSON.stringify({ ...payload, n: crypto.randomBytes(8).toString('hex') })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', process.env.META_APP_SECRET || 'oauth')
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function readOAuthState(
  state: string | null
): {
  operatorId: string;
  accountId: string;
  loginHost: LoginHost;
  returnOrigin?: string;
} | null {
  if (!state) return null;
  const [body, sig] = state.split('.');
  if (!body || !sig) return null;
  const expected = crypto
    .createHmac('sha256', process.env.META_APP_SECRET || 'oauth')
    .update(body)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as {
      operatorId?: string;
      accountId?: string;
      loginHost?: LoginHost;
      returnOrigin?: string;
    };
    if (!parsed.operatorId || !parsed.accountId) return null;
    return {
      operatorId: parsed.operatorId,
      accountId: parsed.accountId,
      loginHost: parsed.loginHost === 'instagram' ? 'instagram' : 'facebook',
      ...(parsed.returnOrigin ? { returnOrigin: parsed.returnOrigin } : {}),
    };
  } catch {
    return null;
  }
}

export function authorizationUrl(
  config: OAuthConfig,
  redirectUri: string,
  state: string
): string {
  if (config.loginHost === 'instagram') {
    const url = new URL('https://www.instagram.com/oauth/authorize');
    url.searchParams.set('client_id', config.appId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', INSTAGRAM_SCOPES);
    url.searchParams.set('state', state);
    return url.toString();
  }
  const url = new URL('https://www.facebook.com/v23.0/dialog/oauth');
  url.searchParams.set('client_id', config.appId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', FACEBOOK_SCOPES);
  // Ask again so the person can tick every Page, not only the previous four.
  url.searchParams.set('auth_type', 'rerequest');
  return url.toString();
}

async function graphGet(
  host: string,
  version: string,
  path: string,
  token: string,
  query: Record<string, string> = {}
): Promise<Record<string, unknown>> {
  const url = new URL(`${host}/${version}/${path}`);
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set('access_token', token);
  const response = await fetch(url);
  const json = (await response.json()) as Record<string, unknown> & {
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(json.error?.message || `Graph ${response.status}`);
  }
  return json;
}

export async function exchangeCode(
  config: OAuthConfig,
  code: string,
  redirectUri: string
): Promise<ConnectedAccount> {
  if (config.loginHost === 'instagram') {
    return exchangeInstagram(config, code, redirectUri);
  }
  const options = await listFacebookAccounts(config, code, redirectUri);
  if (!options.length) {
    throw new Error(
      'Nenhuma Página com conta profissional do Instagram foi encontrada neste login'
    );
  }
  return options[0]!;
}

type PageRow = {
  id?: string;
  name?: string;
  access_token?: string;
  instagram_business_account?: {
    id?: string;
    username?: string;
    name?: string;
  };
};

const PAGE_FIELDS =
  'id,name,access_token,instagram_business_account{id,username,name}';

async function fetchPagedRows(
  first: Record<string, unknown>
): Promise<PageRow[]> {
  const rows: PageRow[] = [];
  let page = first;
  for (;;) {
    const data = Array.isArray(page.data) ? (page.data as PageRow[]) : [];
    rows.push(...data);
    const paging = page.paging as { next?: string } | undefined;
    if (!paging?.next) break;
    const response = await fetch(paging.next);
    const json = (await response.json()) as Record<string, unknown> & {
      error?: { message?: string };
    };
    if (!response.ok) {
      throw new Error(json.error?.message || `Graph ${response.status}`);
    }
    page = json;
  }
  return rows;
}

function accountsFromPages(rows: PageRow[]): ConnectedAccount[] {
  const options: ConnectedAccount[] = [];
  for (const row of rows) {
    const ig = row.instagram_business_account;
    if (row.id && row.access_token && ig?.id) {
      options.push({
        accessToken: row.access_token,
        igUserId: ig.id,
        igUsername: ig.username || '',
        accountName: ig.name || row.name || '',
        pageId: row.id,
      });
    }
  }
  return options;
}

export type FacebookAuthorization = {
  options: ConnectedAccount[];
  userToken: string;
  userTokenExpiresAt: string;
  grantedScopes?: string[];
};

export async function listFacebookAccounts(
  config: OAuthConfig,
  code: string,
  redirectUri: string
): Promise<ConnectedAccount[]> {
  return (await authorizeFacebook(config, code, redirectUri)).options;
}

export async function authorizeFacebook(
  config: OAuthConfig,
  code: string,
  redirectUri: string
): Promise<FacebookAuthorization> {
  const host = 'https://graph.facebook.com';
  const version = config.graphVersion.replace(/^\/*/, '');
  const shortUrl = new URL(`${host}/${version}/oauth/access_token`);
  shortUrl.searchParams.set('client_id', config.appId);
  shortUrl.searchParams.set('client_secret', config.appSecret);
  shortUrl.searchParams.set('redirect_uri', redirectUri);
  shortUrl.searchParams.set('code', code);
  const short = (await (await fetch(shortUrl)).json()) as {
    access_token?: string;
    error?: { message?: string };
  };
  if (!short.access_token) {
    throw new Error(short.error?.message || 'Falha ao trocar o código');
  }

  const longUrl = new URL(`${host}/${version}/oauth/access_token`);
  longUrl.searchParams.set('grant_type', 'fb_exchange_token');
  longUrl.searchParams.set('client_id', config.appId);
  longUrl.searchParams.set('client_secret', config.appSecret);
  longUrl.searchParams.set('fb_exchange_token', short.access_token);
  const longLived = (await (await fetch(longUrl)).json()) as {
    access_token?: string;
    expires_in?: number;
    error?: { message?: string };
  };
  const userToken = longLived.access_token || short.access_token;
  const lifetime =
    longLived.access_token && longLived.expires_in
      ? longLived.expires_in
      : longLived.access_token
        ? 50 * 24 * 60 * 60
        : 60 * 60;

  const grantedScopes = await facebookGrantedScopes(config, userToken);

  return {
    options: await facebookAccountsFromToken(config, userToken),
    userToken,
    userTokenExpiresAt: new Date(Date.now() + lifetime * 1000).toISOString(),
    grantedScopes,
  };
}

export async function facebookGrantedScopes(
  config: OAuthConfig,
  userToken: string
): Promise<string[] | undefined> {
  try {
    const permissions = await graphGet(
      'https://graph.facebook.com',
      config.graphVersion.replace(/^\/*/, ''),
      'me/permissions',
      userToken,
      {}
    );
    if (Array.isArray(permissions.data)) {
      return (permissions.data as { permission?: string; status?: string }[])
        .filter((item) => item.status === 'granted' && item.permission)
        .map((item) => item.permission!);
    }
  } catch {
    // The accounts can still be connected; publishing will report missing access.
  }
  return undefined;
}

/** All Pages with an Instagram professional account for this Facebook login. */
export async function facebookAccountsFromToken(
  config: OAuthConfig,
  userToken: string
): Promise<ConnectedAccount[]> {
  const host = 'https://graph.facebook.com';
  const version = config.graphVersion.replace(/^\/*/, '');
  const byPageId = new Map<string, ConnectedAccount>();
  const addRows = (rows: PageRow[]) => {
    for (const account of accountsFromPages(rows)) {
      byPageId.set(account.pageId, account);
    }
  };

  const personal = await graphGet(host, version, 'me/accounts', userToken, {
    fields: PAGE_FIELDS,
    limit: '100',
  });
  addRows(await fetchPagedRows(personal));

  try {
    const businesses = await graphGet(host, version, 'me/businesses', userToken, {
      fields: 'id,name',
      limit: '100',
    });
    const businessRows = await fetchPagedRows(businesses);
    const requests = businessRows.flatMap((business) =>
      business.id
        ? (['owned_pages', 'client_pages'] as const).map(
            (edge) => `${business.id}/${edge}`
          )
        : []
    );
    for (let i = 0; i < requests.length; i += 8) {
      const batch = await Promise.all(
        requests.slice(i, i + 8).map(async (request) => {
          try {
            const edgePage = await graphGet(host, version, request, userToken, {
              fields: PAGE_FIELDS,
              limit: '100',
            });
            return await fetchPagedRows(edgePage);
          } catch {
            // Business edges need business_management; skip if denied.
            return [];
          }
        })
      );
      for (const rows of batch) addRows(rows);
    }
  } catch {
    // Older tokens without business_management still work via me/accounts.
  }

  const unique = new Map<string, ConnectedAccount>();
  for (const account of byPageId.values()) {
    if (!unique.has(account.igUserId)) unique.set(account.igUserId, account);
  }
  const options = [...unique.values()];
  options.sort((a, b) =>
    (a.igUsername || a.accountName).localeCompare(
      b.igUsername || b.accountName,
      'pt-BR',
      { sensitivity: 'base' }
    )
  );
  return options;
}

async function exchangeInstagram(
  config: OAuthConfig,
  code: string,
  redirectUri: string
): Promise<ConnectedAccount> {
  const body = new URLSearchParams({
    client_id: config.appId,
    client_secret: config.appSecret,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
    code,
  });
  const shortResponse = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const short = (await shortResponse.json()) as {
    access_token?: string;
    user_id?: number | string;
    error_message?: string;
  };
  if (!short.access_token || short.user_id == null) {
    throw new Error(short.error_message || 'Falha ao trocar o código do Instagram');
  }

  const host = 'https://graph.instagram.com';
  const version = config.graphVersion.replace(/^\/*/, '');
  const longUrl = new URL(`${host}/access_token`);
  longUrl.searchParams.set('grant_type', 'ig_exchange_token');
  longUrl.searchParams.set('client_secret', config.appSecret);
  longUrl.searchParams.set('access_token', short.access_token);
  const longLived = (await (await fetch(longUrl)).json()) as {
    access_token?: string;
  };
  const token = longLived.access_token || short.access_token;
  const me = await graphGet(host, version, 'me', token, {
    fields: 'user_id,username,name',
  });
  return {
    accessToken: token,
    igUserId: String(me.user_id || short.user_id),
    igUsername: String(me.username || ''),
    accountName: String(me.name || me.username || ''),
    pageId: '',
  };
}

export type MediaItem = {
  id: string;
  caption: string;
  mediaType: string;
  permalink: string;
  timestamp: string;
  thumbnailUrl: string;
};

export async function listRecentMedia(
  loginHost: LoginHost,
  graphVersion: string,
  igUserId: string,
  accessToken: string,
  limit = 24
): Promise<MediaItem[]> {
  const host =
    loginHost === 'instagram'
      ? 'https://graph.instagram.com'
      : 'https://graph.facebook.com';
  const version = graphVersion.replace(/^\/*/, '');
  const json = await graphGet(host, version, `${igUserId}/media`, accessToken, {
    fields:
      'id,caption,media_type,permalink,timestamp,thumbnail_url,media_url',
    limit: String(limit),
  });
  const data = Array.isArray(json.data) ? json.data : [];
  return data.map((item) => {
    const row = item as {
      id?: string;
      caption?: string;
      media_type?: string;
      permalink?: string;
      timestamp?: string;
      thumbnail_url?: string;
      media_url?: string;
    };
    return {
      id: String(row.id || ''),
      caption: String(row.caption || ''),
      mediaType: String(row.media_type || ''),
      permalink: String(row.permalink || ''),
      timestamp: String(row.timestamp || ''),
      thumbnailUrl: String(row.thumbnail_url || row.media_url || ''),
    };
  });
}

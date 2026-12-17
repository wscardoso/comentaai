import fs from 'node:fs';

import { decryptSecret } from '../src/lib/ig/secrets';

async function main() {
  const db = JSON.parse(fs.readFileSync('data/ig/db.json', 'utf8')) as {
    settings: {
      igUserId: string;
      pageId: string;
      igUsername: string;
      accessTokenEnc: string | null;
    }[];
  };
  const settings = db.settings.find(
    (item) => item.igUserId === '17841461782795368'
  );
  if (!settings?.accessTokenEnc) {
    throw new Error('Conta Digitall Force sem token');
  }
  const token = decryptSecret(settings.accessTokenEnc);
  const version = 'v23.0';
  const { pageId, igUserId } = settings;

  const pageList = await fetch(
    `https://graph.facebook.com/${version}/${pageId}/subscribed_apps?access_token=${encodeURIComponent(token)}`
  );
  console.log('page_apps', pageList.status, await pageList.text());

  const pageSub = await fetch(
    `https://graph.facebook.com/${version}/${pageId}/subscribed_apps`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        subscribed_fields:
          'feed,mention,messages,message_deliveries,messaging_postbacks,message_reads,message_echoes',
        access_token: token,
      }),
    }
  );
  console.log('page_sub', pageSub.status, await pageSub.text());

  const igSub = await fetch(
    `https://graph.facebook.com/${version}/${igUserId}/subscribed_apps`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        subscribed_fields:
          'comments,live_comments,messages,messaging_postbacks,messaging_seen',
        access_token: token,
      }),
    }
  );
  console.log('ig_sub', igSub.status, await igSub.text());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

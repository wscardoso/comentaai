import type { Automation, DmFormat, OutboundMessage } from './types';

export function asOutboundMessage(
  message: string | OutboundMessage
): OutboundMessage {
  if (typeof message === 'string') return { text: message };
  return message;
}

export function buildDmMessage(input: {
  format: DmFormat;
  text: string;
  linkUrl: string;
  buttonTitle?: string;
  cardTitle?: string;
  cardImageUrl?: string;
}): OutboundMessage {
  const text = input.text.trim();
  const buttonTitle = (input.buttonTitle || 'Abrir link').slice(0, 20);
  const cardTitle = (input.cardTitle || 'Seu material').slice(0, 80);

  if (input.format === 'button') {
    return {
      attachment: {
        type: 'template',
        payload: {
          template_type: 'button',
          text: text.slice(0, 640),
          buttons: [
            {
              type: 'web_url',
              url: input.linkUrl,
              title: buttonTitle,
            },
          ],
        },
      },
    };
  }

  if (input.format === 'quick_reply') {
    return {
      text: text.slice(0, 1000),
      quick_replies: [
        {
          content_type: 'text',
          title: buttonTitle,
          payload: 'OPEN_LINK',
        },
      ],
    };
  }

  if (input.format === 'card') {
    return {
      attachment: {
        type: 'template',
        payload: {
          template_type: 'generic',
          elements: [
            {
              title: cardTitle,
              subtitle: text.slice(0, 80),
              ...(input.cardImageUrl
                ? { image_url: input.cardImageUrl }
                : {}),
              buttons: [
                {
                  type: 'web_url',
                  url: input.linkUrl,
                  title: buttonTitle,
                },
              ],
            },
          ],
        },
      },
    };
  }

  return { text };
}

export function dmFormatOf(automation: Pick<Automation, 'dmFormat'>): DmFormat {
  return automation.dmFormat || 'text';
}

export function describeOutbound(message: OutboundMessage): string {
  if (message.text) return message.text;
  const payload = message.attachment?.payload as
    | { template_type?: string; text?: string; elements?: { title?: string }[] }
    | undefined;
  if (payload?.template_type === 'button') {
    return `[botão] ${payload.text || ''}`.trim();
  }
  if (payload?.template_type === 'generic') {
    return `[card] ${payload.elements?.[0]?.title || ''}`.trim();
  }
  if (message.quick_replies?.length) {
    return `[resposta rápida] ${message.text || ''}`.trim();
  }
  return JSON.stringify(message);
}

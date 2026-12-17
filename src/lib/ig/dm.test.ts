import { describe, expect, it } from 'vitest';

import { buildDmMessage, describeOutbound } from './dm';

describe('dm formats', () => {
  it('builds button, quick reply and card payloads', () => {
    expect(
      buildDmMessage({
        format: 'button',
        text: 'Seu guia',
        linkUrl: 'https://exemplo.com/g',
        buttonTitle: 'Abrir',
      }).attachment?.payload
    ).toMatchObject({ template_type: 'button' });

    expect(
      buildDmMessage({
        format: 'quick_reply',
        text: 'Toque',
        linkUrl: 'https://exemplo.com/g',
      }).quick_replies?.[0]?.title
    ).toBe('Abrir link');

    const card = buildDmMessage({
      format: 'card',
      text: 'Material',
      linkUrl: 'https://exemplo.com/g',
      cardTitle: 'Guia',
      cardImageUrl: 'https://exemplo.com/i.jpg',
    });
    expect(describeOutbound(card)).toContain('[card]');
  });
});

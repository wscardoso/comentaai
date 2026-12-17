import { afterEach, describe, expect, it } from 'vitest';

import { createOAuthState, readOAuthState } from './oauth';

describe('oauth state', () => {
  const previous = process.env.META_APP_SECRET;

  afterEach(() => {
    if (previous == null) delete process.env.META_APP_SECRET;
    else process.env.META_APP_SECRET = previous;
  });

  it('round-trips a signed state', () => {
    process.env.META_APP_SECRET = 'test-app-secret';
    const state = createOAuthState({
      operatorId: 'op',
      accountId: 'acc',
      loginHost: 'facebook',
    });
    expect(readOAuthState(state)).toEqual({
      operatorId: 'op',
      accountId: 'acc',
      loginHost: 'facebook',
    });
    expect(readOAuthState(state.slice(0, -2) + 'xx')).toBeNull();
  });
});

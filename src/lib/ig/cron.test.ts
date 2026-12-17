import { describe, expect, it } from 'vitest';

import { cronAuthorized } from './cron';

const SECRET = 'cron-secret-with-16';

describe('cron authorization', () => {
  it('accepts the bearer secret', () => {
    expect(cronAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it('rejects a missing, short, or different secret', () => {
    expect(cronAuthorized(`Bearer ${SECRET}`, undefined)).toBe(false);
    expect(cronAuthorized(`Bearer ${SECRET}`, 'short')).toBe(false);
    expect(cronAuthorized('Bearer other-secret-value', SECRET)).toBe(false);
    expect(cronAuthorized(null, SECRET)).toBe(false);
  });
});

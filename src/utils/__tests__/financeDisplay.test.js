import { describe, expect, it } from 'vitest';
import { formatFinanceNumber } from '../financeDisplay';

describe('formatFinanceNumber', () => {
  it('rounds a converted USD equivalent to cents', () => {
    // 5 000 TJS / 9.29 = 538.2131… must not read as "538,213" (thousands)
    expect(formatFinanceNumber(5000 / 9.29).replace(/\s/g, ' ')).toBe('538,21');
  });

  it('keeps two decimals and groups thousands', () => {
    expect(formatFinanceNumber(5000).replace(/\s/g, ' ')).toBe('5 000,00');
  });
});

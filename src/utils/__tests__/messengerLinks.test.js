import { describe, it, expect } from 'vitest';
import { internationalDigits, phoneCountry, whatsappUrl, telegramUrl } from '../messengerLinks';

describe('messenger links', () => {
  it('normalises Tajik and foreign numbers', () => {
    expect(internationalDigits('927797576')).toBe('992927797576');
    expect(internationalDigits('+992 92 779 75 76')).toBe('992927797576');
    expect(internationalDigits('8 916 123-45-67')).toBe('79161234567');
    expect(internationalDigits('+998 90 123 45 67')).toBe('998901234567');
    expect(internationalDigits('12345')).toBeNull();
    expect(phoneCountry('77011234567')).toBe('Казахстан');
    expect(phoneCountry('79161234567')).toBe('Россия');
  });
  it('builds click-to-chat links', () => {
    expect(whatsappUrl('79161234567', 'Сумма: 5 $')).toBe('https://web.whatsapp.com/send?phone=79161234567&text=%D0%A1%D1%83%D0%BC%D0%BC%D0%B0%3A%205%20%24');
    expect(telegramUrl('79161234567', 'x')).toBe('https://t.me/+79161234567');
  });
});

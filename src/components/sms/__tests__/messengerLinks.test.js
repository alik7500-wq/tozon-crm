import { describe, it, expect } from 'vitest';
import { notificationChannels, messengerLinks } from '../messengerLinks.js';

describe('manual notification routing', () => {
  it.each(['+992 92 123 45 67', '921234567', '00992921234567'])('allows Payom for %s', phone => {
    expect(notificationChannels(phone)).toEqual({ phone: '+992921234567', payom: true, messenger: true });
  });
  it.each(['+79001234567', '+998901234567', '+996555123456'])('routes foreign number %s to messengers only', phone => {
    expect(notificationChannels(phone)).toEqual({ phone, payom: false, messenger: true });
  });
  it.each(['', 'abc', '+992123', '+9921234567890'])('rejects invalid number %s', phone => {
    expect(notificationChannels(phone).messenger).toBe(false);
    expect(messengerLinks(phone, 'Салом')).toBeNull();
  });
  it('preserves complete bilingual text and special characters', () => {
    const text = 'Муҳтарам муштарӣ! 100 USD & 924 TJS\nСпасибо!';
    const links = messengerLinks('+79001234567', text);
    expect(new URL(links.whatsapp).searchParams.get('text')).toBe(text);
    expect(new URL(links.telegram).searchParams.get('text')).toBe(text);
  });
  it('rejects blank messages', () => {
    expect(messengerLinks('+79001234567', ' ')).toBeNull();
  });
});

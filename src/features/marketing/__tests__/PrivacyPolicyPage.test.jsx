import React from 'react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { PrivacyPolicyPage } from '../../legal/PrivacyPolicyPage';
import { PRIVACY_POLICY_CONTENT } from '../../legal/privacyPolicyContent';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('M04.4C-P1 — Public PrivacyPolicyPage (/privacy-policy)', () => {
  it('renders without auth, makes ZERO network/CRM API calls, and shows all 16 Russian sections', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      throw new Error('PrivacyPolicyPage must NEVER call fetch or CRM API');
    });

    const { container } = render(<PrivacyPolicyPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Политика конфиденциальности' })).toBeTruthy();
    expect(PRIVACY_POLICY_CONTENT.ru.sections).toHaveLength(16);
    expect(PRIVACY_POLICY_CONTENT.tg.sections).toHaveLength(16);

    // Every TOC anchor link matches an existing section id
    const links = Array.from(container.querySelectorAll('a[href]'));
    expect(links.length).toBe(16);
    for (const a of links) {
      const href = a.getAttribute('href');
      expect(href).toMatch(/^#section-\d+$/);
      expect(container.querySelector(href)).toBeTruthy();
    }

    // Zero internal CRM routes or secrets exposed
    const html = container.innerHTML;
    expect(html).not.toMatch(/\/login|\/leads|\/finance|\/settings|EAA[A-Za-z0-9]{10,}|sk-proj-|yeslzrrcwgcqfxhgbrqk/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('switches cleanly between RU (Политика конфиденциальности) and TG (Сиёсати махфият)', () => {
    render(<PrivacyPolicyPage />);

    const tgBtn = screen.getByRole('button', { name: 'Тоҷикӣ — TG' });
    fireEvent.click(tgBtn);

    expect(screen.getByRole('heading', { level: 1, name: 'Сиёсати махфият' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('tg');
    expect(screen.getByRole('heading', { level: 2, name: /14\. Тартиби муроҷиат барои нест кардани маълумот/ })).toBeTruthy();

    const ruBtn = screen.getByRole('button', { name: 'Русский — RU' });
    fireEvent.click(ruBtn);
    expect(screen.getByRole('heading', { level: 1, name: 'Политика конфиденциальности' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('ru');
  });
});

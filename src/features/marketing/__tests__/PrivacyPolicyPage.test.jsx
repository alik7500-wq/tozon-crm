import React from 'react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { PrivacyPolicyPage } from '../../legal/PrivacyPolicyPage';
import { PRIVACY_POLICY_CONTENT } from '../../legal/privacyPolicyContent';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('M04.4C-P2 — Public PrivacyPolicyPage (/privacy-policy)', () => {
  it('1. renders without auth, makes ZERO network/CRM API calls, and shows all 16 Russian sections', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      throw new Error('PrivacyPolicyPage must NEVER call fetch or CRM API');
    });

    const { container } = render(<PrivacyPolicyPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Политика конфиденциальности' })).toBeTruthy();
    expect(PRIVACY_POLICY_CONTENT.ru.sections).toHaveLength(16);
    expect(PRIVACY_POLICY_CONTENT.tg.sections).toHaveLength(16);

    const links = Array.from(container.querySelectorAll('a[href]'));
    expect(links.length).toBe(16);
    for (const a of links) {
      const href = a.getAttribute('href');
      expect(href).toMatch(/^#section-\d+$/);
      expect(container.querySelector(href)).toBeTruthy();
    }

    const html = container.innerHTML;
    expect(html).not.toMatch(/\/login|\/leads|\/finance|\/settings|EAA[A-Za-z0-9]{10,}|sk-proj-|yeslzrrcwgcqfxhgbrqk|poputki/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('2. populates all confirmed ООО «ТОЗОН» / ҶДММ «ТОЗОН» legal details with ZERO unconfirmed placeholders', () => {
    const ruText = [
      PRIVACY_POLICY_CONTENT.ru.title,
      PRIVACY_POLICY_CONTENT.ru.subtitle,
      ...PRIVACY_POLICY_CONTENT.ru.sections.flatMap(s => [s.title, ...s.paragraphs]),
    ].join('\n');
    const tgText = [
      PRIVACY_POLICY_CONTENT.tg.title,
      PRIVACY_POLICY_CONTENT.tg.subtitle,
      ...PRIVACY_POLICY_CONTENT.tg.sections.flatMap(s => [s.title, ...s.paragraphs]),
    ].join('\n');

    for (const required of [
      'Общество с ограниченной ответственностью «ТОЗОН»',
      'ООО «ТОЗОН»',
      '630019325',
      '6310011648',
      'U0160320195428',
      '23.01.2019',
      'Ф. Ахмедова, №130/15',
      'Б. Ёкубова, 2',
      '+992 92 770 16 13',
      'Администрация ООО «ТОЗОН»',
      '12 (двенадцать) месяцев',
      '30 (тридцати) календарных дней',
    ]) {
      expect(ruText).toContain(required);
    }

    for (const requiredTg of [
      'Ҷамъияти дорои масъулияти маҳдуди «ТОЗОН»',
      'ҶДММ «ТОЗОН»',
      '630019325',
      '6310011648',
      'U0160320195428',
      '23.01.2019',
      '+992 92 770 16 13',
      'Маъмурияти ҶДММ «ТОЗОН»',
      'Хуҷанд',
      'пешпардохт',
      'пардохти қисм ба қисм',
      '12 (дувоздаҳ) моҳ',
      '30 (сӣ) рӯзи тақвимӣ',
    ]) {
      expect(tgText.toLowerCase()).toContain(requiredTg.toLowerCase());
    }

    // Zero unconfirmed placeholders and zero forbidden Tajik terms
    expect(ruText).not.toMatch(/ТРЕБУЕТСЯ ПОДТВЕРЖДЕНИЕ|\[.*\]/);
    expect(tgText).not.toMatch(/ТАСДИҚИ МОЛИК|\[.*\]/);
    expect(tgText.toLowerCase()).not.toContain('пардохти қисмӣ');
    expect(tgText.toLowerCase()).not.toContain('пардохти қисм-қисм');
  });

  it('3. switches cleanly between RU (Политика конфиденциальности) and TG (Сиёсати махфият)', () => {
    render(<PrivacyPolicyPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Тоҷикӣ — TG' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Сиёсати махфият' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('tg');
    expect(screen.getByRole('heading', { level: 2, name: /15\. Тартиби бозхонди розигӣ ва нест кардани маълумот/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Русский — RU' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Политика конфиденциальности' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('ru');
  });
});

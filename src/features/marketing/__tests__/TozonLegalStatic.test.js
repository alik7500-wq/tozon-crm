import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const LEGAL_DIR = resolve(process.cwd(), 'tozon-legal');

describe('M04.4C-P3 — Isolated Static Project tozon-legal', () => {
  const routes = [
    { name: '/', file: 'index.html' },
    { name: '/privacy-policy', file: 'privacy-policy/index.html' },
    { name: '/data-deletion', file: 'data-deletion/index.html' },
  ];

  it('1. contains all 3 static routes, styles.css, legal.js, and vercel.json', () => {
    for (const r of routes) {
      expect(existsSync(resolve(LEGAL_DIR, r.file))).toBe(true);
    }
    expect(existsSync(resolve(LEGAL_DIR, 'styles.css'))).toBe(true);
    expect(existsSync(resolve(LEGAL_DIR, 'legal.js'))).toBe(true);
    expect(existsSync(resolve(LEGAL_DIR, 'vercel.json'))).toBe(true);
  });

  it('2. includes zero CRM API, auth, Supabase, Meta tokens, OpenAI keys, POPUTKI, or network calls', () => {
    const filesToCheck = ['index.html', 'privacy-policy/index.html', 'data-deletion/index.html', 'legal.js', 'styles.css'];
    for (const rel of filesToCheck) {
      const content = readFileSync(resolve(LEGAL_DIR, rel), 'utf8');
      expect(content).not.toMatch(/\/api\/|axios|fetch\(|XMLHttpRequest|yeslzrrcwgcqfxhgbrqk|sxhbruwgjaeoritzpmkh|EAA[A-Za-z0-9]{10,}|sk-proj-|poputki/i);
      expect(content.toLowerCase()).not.toContain('пардохти қисмӣ');
      expect(content.toLowerCase()).not.toContain('пардохти қисм-қисм');
      expect(content).not.toMatch(/ТРЕБУЕТСЯ ПОДТВЕРЖДЕНИЕ|ТАСДИҚИ МОЛИК/);
    }
  });

  it('3. verifies RU & TG content and confirmed ООО «ТОЗОН» details across all 3 static pages', () => {
    const pp = readFileSync(resolve(LEGAL_DIR, 'privacy-policy/index.html'), 'utf8');
    expect(pp).toContain('Политика конфиденциальности');
    expect(pp).toContain('Сиёсати махфият');
    expect(pp).toContain('630019325');
    expect(pp).toContain('+992 92 770 16 13');
    expect(pp.toLowerCase()).toContain('пардохти қисм ба қисм');

    const dd = readFileSync(resolve(LEGAL_DIR, 'data-deletion/index.html'), 'utf8');
    expect(dd).toContain('Порядок удаления персональных данных');
    expect(dd).toContain('Тартиби нест кардани маълумоти шахсӣ');
    expect(dd).toContain('30 (тридцати) календарных дней');
    expect(dd).toContain('+992 92 770 16 13');
  });
});

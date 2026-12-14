import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const LEGAL_DIR = resolve(process.cwd(), 'tozon-legal');

describe('M04.4C-P3/P4 — Isolated Static Project tozon-legal (Cloudflare Pages Ready)', () => {
  const routes = [
    { name: '/', file: 'index.html' },
    { name: '/privacy-policy', file: 'privacy-policy/index.html' },
    { name: '/data-deletion', file: 'data-deletion/index.html' },
  ];

  it('1. contains all 3 static routes, styles.css, legal.js, and Cloudflare _headers', () => {
    for (const r of routes) {
      expect(existsSync(resolve(LEGAL_DIR, r.file))).toBe(true);
    }
    expect(existsSync(resolve(LEGAL_DIR, 'styles.css'))).toBe(true);
    expect(existsSync(resolve(LEGAL_DIR, 'legal.js'))).toBe(true);
    expect(existsSync(resolve(LEGAL_DIR, '_headers'))).toBe(true);

    const headers = readFileSync(resolve(LEGAL_DIR, '_headers'), 'utf8');
    expect(headers).toContain("connect-src 'none'");
    expect(headers).toContain('X-Content-Type-Options: nosniff');
    expect(headers).toContain('X-Frame-Options: SAMEORIGIN');
    expect(headers).toContain('Referrer-Policy: strict-origin-when-cross-origin');
  });

  it('2. includes zero CRM API, auth, Supabase, Meta tokens, OpenAI keys, POPUTKI, trackers, or network calls', () => {
    const filesToCheck = ['index.html', 'privacy-policy/index.html', 'data-deletion/index.html', 'legal.js', 'styles.css'];
    for (const rel of filesToCheck) {
      const content = readFileSync(resolve(LEGAL_DIR, rel), 'utf8');
      expect(content).not.toMatch(/\/api\/|axios|fetch\(|XMLHttpRequest|yeslzrrcwgcqfxhgbrqk|sxhbruwgjaeoritzpmkh|EAA[A-Za-z0-9]{10,}|sk-proj-|poputki|gtag\(|fbq\(|yandex|mc\.yandex/i);
      expect(content.toLowerCase()).not.toContain('пардохти қисмӣ');
      expect(content.toLowerCase()).not.toContain('пардохти қисм-қисм');
      expect(content).not.toMatch(/ТРЕБУЕТСЯ ПОДТВЕРЖДЕНИЕ|ТАСДИҚИ МОЛИК/);
    }
  });

  it('3. verifies RU & TG content, confirmed ООО «ТОЗОН» details, Tajik marketing consent clause, and zero P4 Russicisms', () => {
    const pp = readFileSync(resolve(LEGAL_DIR, 'privacy-policy/index.html'), 'utf8');
    expect(pp).toContain('Политика конфиденциальности');
    expect(pp).toContain('Сиёсати махфият');
    expect(pp).toContain('630019325');
    expect(pp).toContain('+992 92 770 16 13');
    expect(pp).toContain('href="tel:+992927701613"');
    expect(pp).toContain('15.12.2026');
    expect(pp).not.toMatch(/<li><a href="#(ru|tg)-section-\d+">\d+\./);
    expect(pp).not.toContain('Устанавливается с даты официальной публикации');
    expect(pp).not.toContain('Аз санаи нашри расмӣ муайян карда мешавад');
    expect(pp.toLowerCase()).toContain('пардохти қисм ба қисм');
    expect(pp).toContain(
      'Ирсоли дархост маънои розигӣ ба гирифтани паёмҳои таблиғотии номаҳдудро надорад. Ирсоли минбаъдаи паёмҳои таблиғотӣ танҳо бо розигии алоҳидаи шахс иҷозат дода мешавад ва бо аввалин талаби ӯ қатъ мегардад.'
    );
    expect(pp).not.toMatch(/офиси фурӯш|суроғаи воқеии офис|журналҳои техникӣ|маскировкаи/i);
    expect(pp).not.toMatch(/Vercel/i);

    const idx = readFileSync(resolve(LEGAL_DIR, 'index.html'), 'utf8');
    expect(idx).toContain('дафтари корӣ');
    expect(idx).toContain('href="tel:+992927701613"');
    expect(idx).not.toMatch(/суроғаи воқеии офис/i);

    const dd = readFileSync(resolve(LEGAL_DIR, 'data-deletion/index.html'), 'utf8');
    expect(dd).toContain('Порядок удаления персональных данных');
    expect(dd).toContain('Тартиби нест кардани маълумоти шахсӣ');
    expect(dd).toContain('30 (тридцати) календарных дней');
    expect(dd).toContain('+992 92 770 16 13');
    expect(dd).toContain('href="tel:+992927701613"');
    expect(dd).toContain('дафтари фурӯш');
    expect(dd).not.toMatch(/офиси фурӯш/i);
  });
});

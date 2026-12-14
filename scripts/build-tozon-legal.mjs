import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PRIVACY_POLICY_CONTENT, PRIVACY_POLICY_META } from '../src/features/legal/privacyPolicyContent.js';

const esc = (s) => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

const renderParagraph = (s) => esc(s).replace(
  /\+992 92 770 16 13/g,
  '<a class="phone-link" href="tel:+992927701613">+992 92 770 16 13</a>'
);

function renderDoc(doc, effectiveDate, hidden) {
  const toc = doc.sections
    .map(s => `<li><a href="#${doc.langCode}-${s.id}">${esc(`${s.number}. ${s.title}`)}</a></li>`)
    .join('\n          ');
  const body = doc.sections
    .map(s => [
      `      <section id="${doc.langCode}-${s.id}">`,
      `        <h2>${esc(`${s.number}. ${s.title}`)}</h2>`,
      ...s.paragraphs.map(p => `        <p>${renderParagraph(p)}</p>`),
      '      </section>',
    ].join('\n'))
    .join('\n');

  const backLabel = doc.langCode === 'tg' ? '← Ҳамаи ҳуҷҷатҳои ҳуқуқӣ' : '← Все юридические документы';
  const backHref = doc.langCode === 'tg' ? '/?lang=tg' : '/';

  return [
    `      <div data-lang="${doc.langCode}"${hidden ? ' class="hidden"' : ''}>`,
    `        <a class="nav-back" href="${backHref}">${backLabel}</a>`,
    `        <h1>${esc(doc.title)}</h1>`,
    `        <p class="subtitle">${esc(doc.subtitle)}</p>`,
    '        <div class="meta">',
    `          <span><strong>${esc(doc.effectiveLabel)}</strong> ${esc(effectiveDate)}</span>`,
    `          <span><strong>${esc(doc.updatedLabel)}</strong> ${esc(PRIVACY_POLICY_META.lastUpdatedDate)}</span>`,
    '        </div>',
    `        <nav class="toc" aria-label="${esc(doc.tocTitle)}">`,
    `          <div class="toc-title">${esc(doc.tocTitle)}</div>`,
    `          <ol>\n          ${toc}\n          </ol>`,
    '        </nav>',
    body,
    '      </div>',
  ].join('\n');
}

const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Политика конфиденциальности — ООО «ТОЗОН» (TOZON PLAZA)</title>
  <link rel="stylesheet" href="/styles.css" />
</head>
<body data-title-ru="Политика конфиденциальности — ООО «ТОЗОН» (TOZON PLAZA)" data-title-tg="Сиёсати махфият — ҶДММ «ТОЗОН» (TOZON PLAZA)">
  <header>
    <div class="header-inner">
      <a class="brand" href="/">
        <div class="brand-badge">TZ</div>
        <div>
          <p class="brand-title">TOZON PLAZA</p>
          <p class="brand-sub" data-lang="ru">ООО «ТОЗОН» · Политика конфиденциальности</p>
          <p class="brand-sub hidden" data-lang="tg">ҶДММ «ТОЗОН» · Сиёсати махфият</p>
        </div>
      </a>
      <div class="lang-switch" role="group" aria-label="Language switcher">
        <button type="button" data-set-lang="ru" class="active" aria-pressed="true">Русский — RU</button>
        <button type="button" data-set-lang="tg" aria-pressed="false">Тоҷикӣ — TG</button>
      </div>
    </div>
  </header>
  <main>
    <article class="card">
${renderDoc(PRIVACY_POLICY_CONTENT.ru, PRIVACY_POLICY_META.effectiveDateRu, false)}
${renderDoc(PRIVACY_POLICY_CONTENT.tg, PRIVACY_POLICY_META.effectiveDateTg, true)}
    </article>
  </main>
  <footer>
    <div class="footer-inner">© ООО «ТОЗОН» / ҶДММ «ТОЗОН» (TOZON PLAZA) · <a class="phone-link" href="tel:+992927701613">+992 92 770 16 13</a></div>
  </footer>
  <script src="/legal.js"></script>
</body>
</html>
`;

const outDir = resolve(process.cwd(), 'tozon-legal/privacy-policy');
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'index.html'), html, 'utf8');
console.log('Generated tozon-legal/privacy-policy/index.html:', html.length, 'bytes');

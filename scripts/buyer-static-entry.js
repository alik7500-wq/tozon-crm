import {copyFileSync,mkdirSync} from 'node:fs';
// Render/Vercel static hosting can serve /buyer and /privacy-policy without changing existing SPA rewrite rules.
for (const slug of ['buyer', 'privacy-policy']) {
  const directory = new URL(`../dist/${slug}/`, import.meta.url);
  mkdirSync(directory, { recursive: true });
  copyFileSync(new URL('../dist/index.html', import.meta.url), new URL('index.html', directory));
}

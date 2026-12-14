import React, { useEffect, useState } from 'react';
import { PRIVACY_POLICY_CONTENT, PRIVACY_POLICY_META } from './privacyPolicyContent';

function getInitialLang() {
  if (typeof window === 'undefined') return 'ru';
  try {
    const param = new URLSearchParams(window.location.search).get('lang');
    if (param === 'tg' || param === 'ru') return param;
  } catch {
    // ignore URL parsing errors
  }
  return 'ru';
}

/**
 * Standalone public Privacy Policy page (/privacy-policy).
 * - Accessible WITHOUT authentication.
 * - Zero CRM API / database calls (works even when backend is offline).
 * - Zero internal CRM links, zero secrets.
 * - Responsive desktop & mobile layout in TOZON brand aesthetic.
 * - Full RU / TG language switcher.
 */
export function PrivacyPolicyPage() {
  const [lang, setLang] = useState(getInitialLang);
  const doc = PRIVACY_POLICY_CONTENT[lang] || PRIVACY_POLICY_CONTENT.ru;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = `${doc.title} — TOZON PLAZA`;
      document.documentElement.lang = doc.langCode;
    }
  }, [doc]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      {/* Top Brand Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold tracking-wider text-amber-400 shadow-sm">
              TZ
            </div>
            <div>
              <p className="text-sm font-bold tracking-wide text-slate-900">TOZON PLAZA</p>
              <p className="text-xs text-slate-500">{doc.brandSubtitle}</p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Language switcher"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => setLang('ru')}
              aria-pressed={lang === 'ru'}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                lang === 'ru'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Русский — RU
            </button>
            <button
              type="button"
              onClick={() => setLang('tg')}
              aria-pressed={lang === 'tg'}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                lang === 'tg'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Тоҷикӣ — TG
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          <div className="border-b border-slate-200 pb-6">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {doc.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              {doc.subtitle}
            </p>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
              <span>
                <strong className="font-semibold text-slate-700">{doc.effectiveLabel}</strong>{' '}
                {PRIVACY_POLICY_META.effectiveDate}
              </span>
              <span>
                <strong className="font-semibold text-slate-700">{doc.updatedLabel}</strong>{' '}
                {PRIVACY_POLICY_META.lastUpdatedDate}
              </span>
            </div>
            <div
              role="note"
              className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900"
            >
              {doc.draftNotice}
            </div>
          </div>

          {/* Table of Contents */}
          <nav aria-label={doc.tocTitle} className="my-6 rounded-xl bg-slate-50 p-4 sm:p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {doc.tocTitle}
            </h2>
            <ol className="mt-3 grid grid-cols-1 gap-1.5 text-sm sm:grid-cols-2">
              {doc.sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
                  >
                    {section.number}. {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {/* 16 Sections */}
          <div className="space-y-8">
            {doc.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-24 border-t border-slate-100 pt-6 first:border-t-0 first:pt-0"
              >
                <h2 className="text-lg font-semibold text-slate-900 sm:text-xl">
                  {section.number}. {section.title}
                </h2>
                <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-700 sm:text-[15px]">
                  {section.paragraphs.map((p, idx) => (
                    <p key={`${section.id}-${idx}`}>{p}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </article>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-4xl px-4">{doc.footerNote}</div>
      </footer>
    </div>
  );
}

export default PrivacyPolicyPage;

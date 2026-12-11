import React, { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Printer,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { formatMoneyMinor, formatTimestampDushanbe } from '../utils/marketingFormatters';

const RESULT_TABS = [
  { id: 'strategy', label: 'Стратегия' },
  { id: 'targeting', label: 'Настройки таргета' },
  { id: 'mediaplan', label: 'Медиаплан' },
  { id: 'copies', label: 'Рекламные тексты' },
  { id: 'scripts', label: 'Видеосценарии' },
  { id: 'leadform', label: 'Lead Forms' },
  { id: 'forecast', label: 'Прогноз и KPI' },
  { id: 'risks', label: 'Риски и ограничения' },
  { id: 'history', label: 'История стратегий' },
];

const STATUS_BADGES = {
  DRAFT: 'bg-slate-100 text-slate-700',
  GENERATED: 'bg-blue-50 text-blue-700',
  REVIEW_REQUIRED: 'bg-amber-50 text-amber-700',
  APPROVED: 'bg-emerald-50 text-emerald-700',
  REJECTED: 'bg-red-50 text-red-700',
  ARCHIVED: 'bg-slate-200 text-slate-600',
};

export function AiTargetingResultTabs({
  record,
  history = [],
  onSelectFromHistory,
  onSaveEdit,
  onTransitionStatus,
  onExportMediaPlan,
  busyAction = false,
}) {
  const [subTab, setSubTab] = useState('strategy');
  const [copiedKey, setCopiedKey] = useState('');
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(record?.title || '');
  const [draftNotes, setDraftNotes] = useState(record?.managerNotes || '');

  const s = record?.strategy;
  const currency = s?.mediaPlan?.currency || 'USD';
  const verificationFailed = record?.verificationReport?.passed === false;

  const copyText = async (key, text) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1500);
    } catch {
      setCopiedKey(key);
    }
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const startEdit = () => {
    setDraftTitle(record?.title || '');
    setDraftNotes(record?.managerNotes || '');
    setEditing(true);
  };

  const submitEdit = async () => {
    await onSaveEdit?.(record.id, { title: draftTitle, managerNotes: draftNotes });
    setEditing(false);
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {/* Header + Workflow Actions */}
      {record && (
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGES[record.status] || 'bg-slate-100 text-slate-700'}`}>
                {record.status}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                v{record.version}
              </span>
              {record.isMockAi && (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  MockAIProvider (не реальный OpenAI)
                </span>
              )}
              {record.promptVersion && (
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                  {record.promptVersion}
                </span>
              )}
              {record.glossaryVersion && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                  Словарь TG v{record.glossaryVersion}
                </span>
              )}
              {verificationFailed && (
                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                  Блокировка: ошибки коммерческой проверки
                </span>
              )}
            </div>
            <h3 className="mt-1.5 text-base font-bold text-slate-900">{record.title}</h3>
            <p className="text-xs text-slate-500">
              Автор: {record.createdByName} · Создано: {formatTimestampDushanbe(record.createdAt)}
              {record.validatorVersion ? ` · Валидатор v${record.validatorVersion}` : ''}
              {record.approvedByName ? ` · Утвердил: ${record.approvedByName} (${formatTimestampDushanbe(record.approvedAt)})` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={startEdit}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" /> Редактировать
            </button>
            <button
              type="button"
              disabled={busyAction || verificationFailed}
              title={verificationFailed ? 'Экспорт заблокирован до устранения ошибок коммерческой проверки' : ''}
              onClick={() => onExportMediaPlan?.(record)}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Медиаплан Excel
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" /> Печать / PDF
            </button>
            {record.status !== 'APPROVED' && (
              <button
                type="button"
                disabled={busyAction || verificationFailed}
                title={verificationFailed ? 'Утверждение заблокировано: обнаружены неподтверждённые коммерческие утверждения' : ''}
                onClick={() => onTransitionStatus?.(record.id, 'APPROVED')}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Утвердить
              </button>
            )}
            {record.status !== 'REJECTED' && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => onTransitionStatus?.(record.id, 'REJECTED')}
                className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
              >
                <XCircle className="h-3.5 w-3.5" /> Отклонить
              </button>
            )}
            {record.status !== 'ARCHIVED' && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => onTransitionStatus?.(record.id, 'ARCHIVED')}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              >
                <Archive className="h-3.5 w-3.5" /> Архив
              </button>
            )}
          </div>
        </div>
      )}

      {editing && (
        <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Название стратегии</label>
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Комментарий руководителя / редакции</label>
            <textarea
              rows={2}
              value={draftNotes}
              onChange={(e) => setDraftNotes(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={submitEdit} className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-medium text-white">
              Сохранить правки
            </button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
              Отмена
            </button>
          </div>
        </div>
      )}

      {/* 9 Result Sub-Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-100 pb-2 print:hidden" role="tablist" aria-label="Разделы стратегии">
        {RESULT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={subTab === t.id}
            onClick={() => setSubTab(t.id)}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
              subTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {subTab === 'history' ? (
        <div className="space-y-2">
          {history.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">История стратегий пока пуста.</p>
          ) : (
            history.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs hover:bg-slate-50">
                <div>
                  <span className={`mr-2 rounded-full px-2 py-0.5 font-semibold ${STATUS_BADGES[item.status] || ''}`}>{item.status}</span>
                  <span className="font-semibold text-slate-900">{item.title}</span>
                  <span className="ml-2 text-slate-500">v{item.version} · {formatTimestampDushanbe(item.createdAt)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => { onSelectFromHistory?.(item); setSubTab('strategy'); }}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 font-medium text-blue-700 hover:bg-blue-100"
                >
                  Открыть
                </button>
              </div>
            ))
          )}
        </div>
      ) : !s ? (
        <p className="py-8 text-center text-sm text-slate-500">Заполните конструктор выше и нажмите «Сгенерировать стратегию».</p>
      ) : (
        <div className="space-y-4 text-sm text-slate-800">
          {subTab === 'strategy' && (
            <div className="space-y-4">
              <SectionCard
                title="1. Анализ продукта и коммерческого предложения (данные CRM)"
                onCopy={() => copyText('prod', s.productAnalysis.verifiedFacts.join('\n'))}
                copied={copiedKey === 'prod'}
              >
                <ul className="list-disc space-y-1 pl-5 text-xs text-slate-700">
                  {s.productAnalysis.verifiedFacts.map((f) => <li key={f}>{f}</li>)}
                </ul>
              </SectionCard>

              <SectionCard title="2. Портреты потенциальных покупателей (без дискриминации)">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {s.buyerPersonas.map((p) => (
                    <div key={p.name} className="rounded-xl bg-slate-50 p-3 text-xs">
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="mt-1 text-slate-600">{p.need}</p>
                    </div>
                  ))}
                </div>
              </SectionCard>

              <SectionCard title="3. Рекламные концепции (≥ 3)">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {s.creativeConcepts.map((c) => (
                    <div key={c.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                      <p className="font-semibold text-slate-900">{c.title}</p>
                      <p className="mt-1 text-slate-600">{c.angle}</p>
                      <p className="mt-1.5 text-[11px] text-blue-700">Визуал: {c.visualHook}</p>
                    </div>
                  ))}
                </div>
              </SectionCard>

              <SectionCard title="4. План обработки лидов и пошаговый ручной запуск в Meta Ads Manager">
                <p className="text-xs font-medium text-emerald-700">SLA первого ответа менеджера: {s.leadHandlingPlan.slaFirstResponseMinutes} мин.</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-slate-700">
                  {s.manualLaunchGuide.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </SectionCard>
            </div>
          )}

          {subTab === 'targeting' && (
            <div className="space-y-4">
              <SectionCard title="География и допустимые настройки аудитории">
                <p className="text-xs"><strong>Локация:</strong> {s.recommendedGeography.primaryLocation} (радиус {s.recommendedGeography.radiusKm} км, страны: {s.recommendedGeography.countries.join(', ')})</p>
                <p className="mt-1 text-xs"><strong>Возраст / Пол:</strong> {s.audienceSettings.ageRange} · {s.audienceSettings.gender}</p>
                <p className="mt-1 text-xs"><strong>Интересы:</strong> {s.audienceSettings.interests.join(', ')}</p>
              </SectionCard>
              <SectionCard title={`Структура кампании: ${s.campaignStructure.campaignName}`}>
                <div className="space-y-2">
                  {s.campaignStructure.adSets.map((as) => (
                    <div key={as.name} className="rounded-xl bg-slate-50 p-3 text-xs">
                      <p className="font-semibold text-slate-900">{as.name} ({as.budgetSharePct}%)</p>
                      <p className="text-slate-600">Аудитория: {as.audienceFocus} · Плейсменты: {as.placements.join(', ')}</p>
                    </div>
                  ))}
                </div>
              </SectionCard>
            </div>
          )}

          {subTab === 'mediaplan' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 p-3"><span className="text-slate-500">Дневной бюджет:</span> <strong className="block text-sm text-slate-900">{formatMoneyMinor(s.mediaPlan.dailyBudgetMinor, currency)}</strong></div>
                <div className="rounded-xl bg-slate-50 p-3"><span className="text-slate-500">Общий бюджет:</span> <strong className="block text-sm text-slate-900">{formatMoneyMinor(s.mediaPlan.totalBudgetMinor, currency)}</strong></div>
                <div className="rounded-xl bg-slate-50 p-3"><span className="text-slate-500">Длительность:</span> <strong className="block text-sm text-slate-900">{s.mediaPlan.durationDays} дней</strong></div>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Фаза</th>
                      <th className="px-3 py-2">Ad Set</th>
                      <th className="px-3 py-2 text-right">Доля</th>
                      <th className="px-3 py-2 text-right">День</th>
                      <th className="px-3 py-2 text-right">Итого</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {s.mediaPlan.rows.map((r) => (
                      <tr key={r.adSetName}>
                        <td className="px-3 py-2 font-medium">{r.phase}</td>
                        <td className="px-3 py-2">{r.adSetName}</td>
                        <td className="px-3 py-2 text-right">{r.sharePct}%</td>
                        <td className="px-3 py-2 text-right">{formatMoneyMinor(r.dailyBudgetMinor, currency)}</td>
                        <td className="px-3 py-2 text-right font-semibold">{formatMoneyMinor(r.totalBudgetMinor, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'copies' && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {s.adCopies.map((copy, idx) => (
                <SectionCard
                  key={`${copy.language}-${idx}`}
                  title={`${copy.language.toUpperCase()} · ${copy.headline}`}
                  onCopy={() => copyText(`copy_${idx}`, `${copy.headline}\n\n${copy.primaryText}\nCTA: ${copy.cta}`)}
                  copied={copiedKey === `copy_${idx}`}
                >
                  <p className="text-xs text-slate-700">{copy.primaryText}</p>
                  <p className="mt-2 text-[11px] font-semibold text-blue-700">CTA: {copy.cta}</p>
                </SectionCard>
              ))}
            </div>
          )}

          {subTab === 'scripts' && (
            <div className="space-y-3">
              {s.videoScripts.map((v, idx) => (
                <SectionCard
                  key={`${v.language}-${idx}`}
                  title={`${v.title} (${v.durationSec} сек)`}
                  onCopy={() => copyText(`vid_${idx}`, `${v.hook}\n${v.body}\n${v.offerCallout}\n${v.cta}`)}
                  copied={copiedKey === `vid_${idx}`}
                >
                  <p className="text-xs"><strong>Хук:</strong> {v.hook}</p>
                  <p className="mt-1 text-xs"><strong>Основная часть:</strong> {v.body}</p>
                  <p className="mt-1 text-xs"><strong>Оффер:</strong> {v.offerCallout}</p>
                  <p className="mt-1 text-xs font-semibold text-blue-700">{v.cta}</p>
                </SectionCard>
              ))}
            </div>
          )}

          {subTab === 'leadform' && (
            <SectionCard
              title={s.leadForm.formName}
              onCopy={() => copyText('lf', `${s.leadForm.introTitle}\n${s.leadForm.introBody}\nВопросы:\n- ${s.leadForm.qualifyingQuestions.join('\n- ')}`)}
              copied={copiedKey === 'lf'}
            >
              <p className="text-xs font-semibold">{s.leadForm.introTitle}</p>
              <p className="mt-1 text-xs text-slate-600">{s.leadForm.introBody}</p>
              <p className="mt-2 text-xs"><strong>Поля:</strong> {s.leadForm.fields.join(', ')}</p>
              <ul className="mt-2 list-disc pl-5 text-xs text-slate-700">
                {s.leadForm.qualifyingQuestions.map((q) => <li key={q}>{q}</li>)}
              </ul>
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                Обязательно укажите действующую ссылку на Политику конфиденциальности компании ТОЗОН при создании формы в Meta.
              </div>
            </SectionCard>
          )}

          {subTab === 'forecast' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                {s.forecastScenarios.disclaimer}
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {[s.forecastScenarios.pessimistic, s.forecastScenarios.base, s.forecastScenarios.optimistic].map((sc) => (
                  <div key={sc.label} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                    <p className="font-bold text-slate-900">{sc.label}</p>
                    <p className="mt-2">Показы: <strong>{sc.estimatedImpressions.toLocaleString('ru-RU')}</strong></p>
                    <p>Клики по ссылкам: <strong>{sc.estimatedLinkClicks.toLocaleString('ru-RU')}</strong></p>
                    <p>Лиды (гипотеза): <strong className="text-emerald-700">{sc.estimatedLeads}</strong></p>
                    <p>CPL (гипотеза): <strong>{formatMoneyMinor(sc.estimatedCplMinor, currency)}</strong></p>
                    <p className="mt-2 text-[11px] text-slate-500">{sc.assumptions}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subTab === 'risks' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <ShieldAlert className="h-4 w-4 text-blue-600" />
                  Проверка рекламной политики Meta (Housing & Truthfulness)
                </div>
                <p className="mt-1 text-slate-600">
                  Источник: {record.policyReport?.policyMetadata?.source} · Проверено: {record.policyReport?.policyMetadata?.checkedAt}
                </p>
                <p className="mt-1 text-slate-600">
                  Категория HOUSING обязательна: <strong>{record.policyReport?.housingCategoryRequired ? 'Да' : 'Нет (локальный показ, требуется ручная проверка)'}</strong>
                </p>
              </div>
              {(record.policyReport?.warnings || []).map((w) => (
                <div key={w.code} className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{w.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SectionCard({ title, children, onCopy, copied }) {
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">{title}</h4>
        {onCopy && (
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50 print:hidden"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Скопировано' : 'Копировать'}
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

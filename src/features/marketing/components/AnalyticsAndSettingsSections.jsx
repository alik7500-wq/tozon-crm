import React from 'react';
import { CalendarClock, CheckCircle2, Info, Lock, ShieldCheck, XCircle } from 'lucide-react';
import {
  formatDecimal,
  formatInt,
  formatMoneyMinor,
  formatPct,
  formatTimestampDushanbe,
} from '../utils/marketingFormatters';

export function AnalyticsComparisonSection({ data }) {
  const cur = data?.summary || {};
  const prev = data?.previousSummary || {};
  const cmp = data?.comparison || {};
  const currency = data?.account?.currency || 'USD';

  const rows = [
    { label: 'Расходы на рекламу', cur: formatMoneyMinor(cur.spendMinor, currency), prev: formatMoneyMinor(prev.spendMinor, currency), delta: cmp.spendPct },
    { label: 'Рекламные лиды (подтверждённые)', cur: formatInt(cur.platformLeads), prev: formatInt(prev.platformLeads), delta: cmp.leadsPct },
    { label: 'Стоимость лида (CPL)', cur: formatMoneyMinor(cur.cplMinor, currency), prev: formatMoneyMinor(prev.cplMinor, currency), delta: cmp.cplPct },
    { label: 'Показы', cur: formatInt(cur.impressions), prev: formatInt(prev.impressions), delta: cmp.impressionsPct },
    { label: 'Уникальный охват (агрегировано Meta)', cur: formatInt(cur.reach), prev: formatInt(prev.reach), delta: cmp.reachPct },
    { label: 'Частота показов', cur: formatDecimal(cur.frequency), prev: formatDecimal(prev.frequency), delta: cmp.frequencyPct },
    { label: 'Клики по ссылкам (Link Clicks)', cur: formatInt(cur.inlineLinkClicks), prev: formatInt(prev.inlineLinkClicks), delta: cmp.linkClicksPct },
    { label: 'Все клики (All Clicks)', cur: formatInt(cur.clicks), prev: formatInt(prev.clicks), delta: null },
    { label: 'CTR по ссылкам', cur: formatPct(cur.linkCtrPct), prev: formatPct(prev.linkCtrPct), delta: cmp.ctrPct },
    { label: 'CPC по ссылкам', cur: formatMoneyMinor(cur.linkCpcMinor, currency), prev: formatMoneyMinor(prev.linkCpcMinor, currency), delta: cmp.cpcPct },
    { label: 'CPM (за 1000 показов)', cur: formatMoneyMinor(cur.cpmMinor, currency), prev: formatMoneyMinor(prev.cpmMinor, currency), delta: cmp.cpmPct },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-4">
          <h2 className="text-sm font-semibold text-slate-900">Сравнение с предыдущим равным периодом</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Текущий: {data?.period?.since} — {data?.period?.until} · Предыдущий: {data?.previousPeriod?.since} — {data?.previousPeriod?.until} (Asia/Dushanbe)
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Показатель</th>
                <th className="px-4 py-3 text-right">Текущий период</th>
                <th className="px-4 py-3 text-right">Предыдущий период</th>
                <th className="px-4 py-3 text-right">Изменение</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {rows.map((r) => (
                <tr key={r.label} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-medium text-slate-900">{r.label}</td>
                  <td className="px-4 py-2.5 text-right font-semibold">{r.cur}</td>
                  <td className="px-4 py-2.5 text-right text-slate-500">{r.prev}</td>
                  <td className="px-4 py-2.5 text-right">
                    {r.delta === null || r.delta === undefined ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${r.delta >= 0 ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'}`}>
                        {r.delta > 0 ? `+${r.delta}%` : `${r.delta}%`}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <div className="space-y-1">
          <p className="font-semibold">Методология точности расчётов TOZON CRM</p>
          <p>
            Уникальный охват (Reach) никогда не суммируется между днями или кампаниями — используется агрегированный охват Meta за период.
            CTR, CPC, CPM и CPL вычисляются из суммарных исходных показателей, а сообщения в Instagram Direct не засчитываются автоматически как лиды.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ConnectionSettingsSection({ data }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-blue-600" />
        <h2 className="text-base font-semibold text-slate-900">Настройки подключения Meta (Read-Only)</h2>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Секретные ключи и токены хранятся строго на сервере и никогда не передаются в браузер.
      </p>

      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
        <InfoRow
          label="Статус подключения"
          value={
            data?.connected ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Подключено ({data.mode === 'live' ? 'Live Read-Only' : 'Mock Sandbox'})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                <XCircle className="h-4 w-4" /> Не подключено ({data?.tokenStatus || 'ERROR'})
              </span>
            )
          }
        />
        <InfoRow label="Проект CRM" value={`${data?.projectName || 'ЖК TOZON PLAZA'} (ID: ${data?.projectId ?? 3})`} />
        <InfoRow label="Рекламный аккаунт Meta" value={`${data?.account?.name || '—'} (${data?.account?.externalAccountId || '—'})`} />
        <InfoRow label="Валюта и часовой пояс" value={`${data?.account?.currency || '—'} · ${data?.account?.timezoneName || 'Asia/Dushanbe'}`} />
        <InfoRow label="Meta App ID" value={data?.appId || '—'} />
        <InfoRow label="Business Portfolio ID" value={data?.businessId || '—'} />
        <InfoRow
          label="Выданные разрешения (Scopes)"
          value={Array.isArray(data?.grantedScopes) && data.grantedScopes.length > 0 ? data.grantedScopes.join(', ') : '—'}
        />
        <InfoRow
          label="Использование лимита Meta API"
          value={data?.rateLimit?.maxUsagePct !== null && data?.rateLimit?.maxUsagePct !== undefined ? `${data.rateLimit.maxUsagePct}%` : '0% (Development Access)'}
        />
        <InfoRow label="Последнее успешное обновление" value={formatTimestampDushanbe(data?.lastSyncedAt)} />
        <InfoRow label="Режим безопасности" value="Только чтение (GET-only · без ads_management)" />
      </div>
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-sm font-medium text-slate-900">{value}</div>
    </div>
  );
}

export function PlannedFeatureSection({ title, stage, description, capabilities = [] }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        <CalendarClock className="h-6 w-6" />
      </div>
      <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
        <Lock className="h-3.5 w-3.5" />
        Запланировано · Этап {stage}
      </div>
      <h2 className="mt-3 text-lg font-semibold text-slate-900">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">{description}</p>
      {capabilities.length > 0 && (
        <ul className="mx-auto mt-5 max-w-md space-y-1.5 text-left text-xs text-slate-600">
          {capabilities.map((cap) => (
            <li key={cap} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
              {cap}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-xs text-slate-400">
        Раздел находится в дорожной карте TOZON AI Marketing. Демонстрационные данные не подставляются вместо реальных.
      </p>
    </div>
  );
}

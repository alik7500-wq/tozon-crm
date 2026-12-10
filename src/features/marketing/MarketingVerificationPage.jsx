import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { fetchMarketingOverview } from './api/marketingApi';

const PERIOD_OPTIONS = [
  { value: 'today', label: 'Сегодня' },
  { value: 'last_7d', label: 'Последние 7 дней' },
  { value: 'last_14d', label: 'Последние 14 дней' },
  { value: 'last_30d', label: 'Последние 30 дней' },
  { value: 'this_month', label: 'Текущий месяц' },
];

function formatMoneyMinor(minor, currency = 'USD') {
  if (minor === null || minor === undefined) return '—';
  const value = minor / 100;
  return `${value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

function formatInt(val) {
  if (val === null || val === undefined) return '—';
  return Number(val).toLocaleString('ru-RU');
}

function formatTimestampDushanbe(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      timeZone: 'Asia/Dushanbe',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function mapFriendlyError(err) {
  const code = err?.code || err?.response?.data?.error?.code;
  const status = err?.status || err?.response?.status;
  if (code === 'MARKETING_TOKEN_EXPIRED' || status === 401) {
    return 'Токен доступа Meta недействителен или истёк. Обратитесь к администратору для обновления подключения.';
  }
  if (code === 'MARKETING_PROJECT_FORBIDDEN' || code === 'MARKETING_FORBIDDEN' || status === 403) {
    return 'У вашей учётной записи нет доступа к рекламным данным ЖК TOZON PLAZA.';
  }
  if (code === 'MARKETING_RATE_LIMITED' || status === 429) {
    return 'Превышен лимит запросов Meta API. Повторите обновление через несколько минут.';
  }
  if (code === 'MARKETING_UPSTREAM_TIMEOUT' || status === 504 || status === 503) {
    return 'Сервер Meta API временно не отвечает. Попробуйте обновить позже.';
  }
  return err?.message || 'Не удалось загрузить данные Meta Marketing API.';
}

export function MarketingVerificationPage() {
  const [period, setPeriod] = useState('last_7d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadOverview = useCallback(async (selectedPeriod, forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await fetchMarketingOverview({ period: selectedPeriod, refresh: forceRefresh });
      setData(result);
    } catch (err) {
      setError(mapFriendlyError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOverview(period, false);
  }, [period, loadOverview]);

  const currency = data?.account?.currency || 'USD';
  const summary = data?.summary;
  const campaigns = Array.isArray(data?.campaigns) ? data.campaigns : [];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Megaphone className="h-6 w-6 text-blue-600" />
            <h1 className="text-xl font-semibold text-slate-900">
              TOZON AI Marketing — Проверка интеграции Meta (M01)
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Режим только чтение (Read-Only) · Пилотный объект: ЖК TOZON PLAZA
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="marketing-period" className="sr-only">Период</label>
          <select
            id="marketing-period"
            aria-label="Период"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:border-blue-500 focus:outline-none"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => loadOverview(period, true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Обновить
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="font-medium">Ошибка получения данных Meta</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Загрузка статуса подключения и статистики Meta...
        </div>
      ) : data ? (
        <>
          {/* Connection Status Card */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                <ShieldCheck className="h-4 w-4 text-slate-400" />
                Статус подключения Meta
              </div>
              <div className="mt-2 flex items-center gap-2">
                {data.connected ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <span className="text-sm font-semibold text-emerald-700">
                      Подключено ({data.mode === 'live' ? 'Live Read-Only' : 'Mock'})
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5 text-red-600" />
                    <span className="text-sm font-semibold text-red-700">
                      Не подключено ({data.tokenStatus || 'ERROR'})
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Рекламный аккаунт
              </div>
              <div className="mt-2 text-sm font-semibold text-slate-900">
                {data.account?.name || '—'}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                {data.account?.externalAccountId || '—'}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Валюта и часовой пояс
              </div>
              <div className="mt-2 text-sm font-semibold text-slate-900">
                {data.account?.currency || '—'} · {data.account?.timezoneName || 'Asia/Dushanbe'}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                Период: {data.period?.since} — {data.period?.until}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                <Clock className="h-4 w-4 text-slate-400" />
                Последнее обновление
              </div>
              <div className="mt-2 text-sm font-semibold text-slate-900">
                {formatTimestampDushanbe(data.lastSyncedAt)}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                Кампании: {data.counts?.campaigns ?? 0} · Группы: {data.counts?.adSets ?? 0} · Объявления: {data.counts?.ads ?? 0}
              </div>
            </div>
          </div>

          {/* Core Metrics Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <MetricCard label="Расход" value={formatMoneyMinor(summary?.spendMinor ?? 0, currency)} />
            <MetricCard label="Показы" value={formatInt(summary?.impressions ?? 0)} />
            <MetricCard label="Охват" value={formatInt(summary?.reach ?? 0)} />
            <MetricCard label="Клики" value={formatInt(summary?.clicks ?? 0)} />
            <MetricCard
              label="CTR"
              value={summary?.ctrPct !== null && summary?.ctrPct !== undefined ? `${summary.ctrPct}%` : '—'}
            />
            <MetricCard label="CPC" value={formatMoneyMinor(summary?.cpcMinor, currency)} />
            <MetricCard label="CPM" value={formatMoneyMinor(summary?.cpmMinor, currency)} />
            <MetricCard label="Результаты" value={formatInt(summary?.resultsCount ?? 0)} />
            <MetricCard label="Цена результата" value={formatMoneyMinor(summary?.costPerResultMinor, currency)} />
            <MetricCard
              label="Лиды / CPL"
              value={
                summary?.platformLeads > 0
                  ? `${formatInt(summary.platformLeads)} / ${formatMoneyMinor(summary.cplMinor, currency)}`
                  : '0 / —'
              }
            />
          </div>

          {/* Campaigns Table or Empty State */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900">Рекламные кампании</h2>
              </div>
              <span className="text-xs text-slate-500">Всего: {campaigns.length}</span>
            </div>

            {data.isEmpty || campaigns.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-800">
                  Рекламные данные пока отсутствуют
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Подключение к рекламному аккаунту {data.account?.name || 'TOZON PLAZA'} активно, но рекламные кампании за выбранный период ещё не запускались.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-medium uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Кампания</th>
                      <th className="px-5 py-3">Статус</th>
                      <th className="px-5 py-3">Цель</th>
                      <th className="px-5 py-3 text-right">Дневной бюджет</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {campaigns.map((c) => (
                      <tr key={c.externalCampaignId} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-medium text-slate-900">{c.name}</td>
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              c.status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {c.effectiveStatus || c.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-slate-600">{c.objective}</td>
                        <td className="px-5 py-3 text-right text-slate-800">
                          {formatMoneyMinor(c.dailyBudgetMinor, c.currency || currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

function MetricCard({ label, value }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1.5 text-base font-semibold text-slate-900">{value}</div>
    </div>
  );
}

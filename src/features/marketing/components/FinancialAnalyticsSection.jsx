import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  ChevronDown,
  ChevronRight,
  Download,
  Filter,
  Info,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  exportFinancialAnalyticsExcel,
  fetchFinancialAnalyticsDashboard,
} from '../api/marketingApi';

const SUBTABS = [
  { id: 'overview', label: 'Финансовый обзор' },
  { id: 'funnel', label: 'Воронка продаж' },
  { id: 'campaigns', label: 'Рекламные кампании' },
  { id: 'projects', label: 'Сравнение ЖК' },
  { id: 'plan_fact', label: 'План-факт' },
  { id: 'dynamics_dq', label: 'Динамика и Data Quality' },
];

function fmtMoney(minor, currency = 'USD') {
  if (minor === null || minor === undefined) return 'N/A';
  const num = Number(minor) / 100;
  return `${num.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

function fmtRatio(obj, suffix = 'x') {
  if (!obj || obj.value === null || obj.value === undefined) return 'N/A';
  return `${obj.value}${suffix}`;
}

function fmtPctRatio(obj) {
  if (!obj || obj.value === null || obj.value === undefined) return 'N/A';
  return `${(Number(obj.value) * 100).toFixed(1)}%`;
}

export function FinancialAnalyticsSection() {
  const [subtab, setSubtab] = useState(() => {
    if (typeof window === 'undefined') return 'overview';
    const p = new URLSearchParams(window.location.search).get('subtab');
    return SUBTABS.some(t => t.id === p) ? p : 'overview';
  });
  const [filters, setFilters] = useState({
    projectId: 'ALL',
    currency: 'USD',
    attributionModel: 'FIRST_TOUCH',
    reportMode: 'OPERATIONAL_PERIOD',
    from: '2026-11-01',
    to: '2026-11-30',
    groupBy: 'day',
    campaignId: '',
    sourceCode: '',
    companyMonthlyTarget: 200,
  });

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);

  // Campaign table UI controls (sorting, search, pagination, drilldown)
  const [campaignSearch, setCampaignSearch] = useState('');
  const [sortBy, setSortBy] = useState('activeContractValueMinor');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [expandedCampaigns, setExpandedCampaigns] = useState({});
  const PAGE_SIZE = 10;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchFinancialAnalyticsDashboard({
        ...filters,
        from: `${filters.from}T00:00:00Z`,
        to: `${filters.to}T23:59:59Z`,
      });
      setDashboard(payload);
    } catch (err) {
      setError(err?.response?.data?.error?.message || err?.message || 'Ошибка загрузки финансовой аналитики');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportFinancialAnalyticsExcel({
        ...filters,
        from: `${filters.from}T00:00:00Z`,
        to: `${filters.to}T23:59:59Z`,
      });
    } catch (err) {
      setError(err?.message || 'Ошибка экспорта Excel');
    } finally {
      setExporting(false);
    }
  };

  const sortedCampaigns = useMemo(() => {
    const rows = dashboard?.campaigns || [];
    const q = campaignSearch.trim().toLowerCase();
    const filtered = q ? rows.filter(r => r.name.toLowerCase().includes(q) || r.channel.toLowerCase().includes(q)) : rows;
    return [...filtered].sort((a, b) => {
      const av = Number(a[sortBy] ?? 0);
      const bv = Number(b[sortBy] ?? 0);
      return sortDir === 'asc' ? av - bv : bv - av;
    });
  }, [dashboard, campaignSearch, sortBy, sortDir]);

  const paginatedCampaigns = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return sortedCampaigns.slice(start, start + PAGE_SIZE);
  }, [sortedCampaigns, page]);

  const cur = dashboard?.meta?.reportCurrency || filters.currency;
  const m = dashboard?.overview?.metrics;

  return (
    <div className="space-y-5 overflow-x-hidden">
      {/* Mandatory Sandbox Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900">
        <div className="flex min-w-0 items-start gap-2 text-xs font-semibold break-words">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span className="min-w-0 break-words">SYNTHETIC DATA / SANDBOX — Демонстрационные финансовые fixtures M05.2 (Production DB не используется, PII отсутствует).</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Обновить
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || loading || !dashboard}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Экспорт...' : 'Экспорт Excel (7 листов)'}
          </button>
        </div>
      </div>

      {/* Global Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Filter className="h-3.5 w-3.5" />
          Глобальные фильтры финансовой аналитики
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-xs text-slate-600">
            Жилой комплекс
            <select
              aria-label="Жилой комплекс"
              value={filters.projectId}
              onChange={e => setFilters(f => ({ ...f, projectId: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="ALL">Все доступные ЖК (Консолидация)</option>
              {(dashboard?.meta?.accessibleProjects || []).map(p => (
                <option key={p.projectId} value={String(p.projectId)}>{p.name}</option>
              ))}
            </select>
          </label>

          <label className="text-xs text-slate-600">
            Валюта отчёта
            <select
              aria-label="Валюта отчёта"
              value={filters.currency}
              onChange={e => setFilters(f => ({ ...f, currency: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="USD">USD ($)</option>
              <option value="TJS">TJS (сомони, ист. курс)</option>
            </select>
          </label>

          <label className="text-xs text-slate-600">
            Модель атрибуции
            <select
              aria-label="Модель атрибуции"
              value={filters.attributionModel}
              onChange={e => setFilters(f => ({ ...f, attributionModel: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="FIRST_TOUCH">First Touch</option>
              <option value="LAST_TOUCH">Last Touch</option>
            </select>
          </label>

          <label className="text-xs text-slate-600">
            Режим периода
            <select
              aria-label="Режим периода"
              value={filters.reportMode}
              onChange={e => setFilters(f => ({ ...f, reportMode: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="OPERATIONAL_PERIOD">Операционный период</option>
              <option value="ACQUISITION_COHORT">Когорта привлечения</option>
            </select>
          </label>

          <label className="text-xs text-slate-600">
            Группировка динамики
            <select
              aria-label="Группировка динамики"
              value={filters.groupBy}
              onChange={e => setFilters(f => ({ ...f, groupBy: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="day">По дням</option>
              <option value="week">По неделям</option>
              <option value="month">По месяцам</option>
            </select>
          </label>

          <label className="text-xs text-slate-600">
            Дата с
            <input
              type="date"
              value={filters.from}
              onChange={e => setFilters(f => ({ ...f, from: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </label>

          <label className="text-xs text-slate-600">
            Дата по
            <input
              type="date"
              value={filters.to}
              onChange={e => setFilters(f => ({ ...f, to: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </label>

          <label className="text-xs text-slate-600">
            Кампания
            <select
              aria-label="Кампания"
              value={filters.campaignId}
              onChange={e => setFilters(f => ({ ...f, campaignId: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="">Все кампании</option>
              {(dashboard?.meta?.availableFilters?.campaigns || []).map(cid => (
                <option key={cid} value={cid}>{cid}</option>
              ))}
            </select>
          </label>

          <label className="text-xs text-slate-600">
            Источник продаж
            <select
              aria-label="Источник продаж"
              value={filters.sourceCode}
              onChange={e => setFilters(f => ({ ...f, sourceCode: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="">Все источники</option>
              {(dashboard?.meta?.availableFilters?.sources || []).map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>

          <label className="text-xs text-slate-600">
            План компании (кв./мес)
            <input
              type="number"
              min={1}
              value={filters.companyMonthlyTarget}
              onChange={e => setFilters(f => ({ ...f, companyMonthlyTarget: Math.max(1, Number(e.target.value || 200)) }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </label>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {SUBTABS.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubtab(t.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              subtab === t.id
                ? 'bg-slate-900 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Loading / Error / Empty States */}
      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Загрузка финансовой аналитики маркетинга...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm font-semibold text-red-700">{error}</p>
          <button
            type="button"
            onClick={loadData}
            className="mt-3 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Повторить загрузку
          </button>
        </div>
      )}

      {!loading && !error && dashboard && m && (
        <>
          {/* 4.1 Financial Overview (All 18 metrics with explicit separation) */}
          {subtab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <MetricTile title="Contract Value (Договоры)" value={fmtMoney(m.activeContractValueMinor, cur)} note="list_price - discount (без расторжений и компенсаций)" tone="blue" />
                <MetricTile title="Recognized Revenue (Выручка)" value={fmtMoney(m.recognizedRevenueMinor, cur)} note="Только COMPLETED коммерческие договоры" tone="indigo" />
                <MetricTile title="Cash Collected (Поступления)" value={fmtMoney(m.cashCollectedMinor, cur)} note="POSTED cash − возвраты (бартер исключён)" tone="emerald" />
                <MetricTile title="Receivables / Overdue Debt" value={`${fmtMoney(m.receivablesMinor, cur)} / ${fmtMoney(m.overdueDebtMinor, cur)}`} note="Общая / Просроченная задолженность" tone="amber" />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <MetricTile title="Ad Spend" value={fmtMoney(m.adSpendMinor, cur)} note="Расходы Meta Ads за период" />
                <MetricTile title="Уникальные / Целевые лиды" value={`${m.uniqueLeadsCount} / ${m.qualifiedLeadsCount}`} note="Дедупликация по client_id" />
                <MetricTile title="CPL / Qualified CPL" value={`${m.cpl.minor !== null ? fmtMoney(m.cpl.minor, cur) : 'N/A'} / ${m.qualifiedCpl.minor !== null ? fmtMoney(m.qualifiedCpl.minor, cur) : 'N/A'}`} note="Стоимость лида" />
                <MetricTile title="CAC" value={m.cac.minor !== null ? fmtMoney(m.cac.minor, cur) : 'N/A'} note="Ad Spend / Уникальные покупатели" />
                <MetricTile title="Договоры / Расторжения" value={`${m.activeContractsCount} / ${m.terminatedContractsCount}`} note={`Компенсац. кв.: ${m.compensationUnitsCount}`} />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <MetricTile title="ROAS (Выручка / Ad Spend)" value={fmtRatio(m.roas.recognizedRevenueToAdSpend)} note="По признанной выручке" />
                <MetricTile title="Contract Value / Ad Spend" value={fmtRatio(m.roas.contractValueToAdSpend)} note="Портфельный мультипликатор (не ROAS)" />
                <MetricTile title="Cash Collected / Ad Spend" value={fmtRatio(m.roas.cashCollectedToAdSpend)} note="Кассовая окупаемость" />
                <MetricTile title="ROI" value={m.roi.available ? `${m.roi.value}%` : 'N/A'} note={m.roi.unavailableReason || 'По подтверждённой чистой прибыли'} tone="slate" />
              </div>
            </div>
          )}

          {/* 4.2 Sales Funnel */}
          {subtab === 'funnel' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">Воронка продаж (раздельный учёт сущностей)</h3>
                <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                  <span>Клиенты: <strong>{dashboard.funnel.entityBreakdown.uniqueClientsCount}</strong></span>
                  <span>Записи лидов: <strong>{dashboard.funnel.entityBreakdown.totalLeadRecordsCount}</strong></span>
                  <span>Договоры: <strong>{dashboard.funnel.entityBreakdown.activeContractsCount}</strong></span>
                  <span>Проданные квартиры: <strong>{dashboard.funnel.entityBreakdown.apartmentsSoldCount}</strong></span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Этап</th>
                      <th className="py-2 pr-4">Кол-во</th>
                      <th className="py-2 pr-4">Конверсия этапа</th>
                      <th className="py-2 pr-4">Общая конверсия</th>
                      <th className="py-2 pr-4">Потери</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dashboard.funnel.stages.map(st => (
                      <tr key={st.id}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">{st.label}</td>
                        <td className="py-2.5 pr-4 font-bold">{st.count}</td>
                        <td className="py-2.5 pr-4">{st.id === 'unique_leads' ? '100.0%' : fmtPctRatio(st.stepConversion)}</td>
                        <td className="py-2.5 pr-4">{fmtPctRatio(st.overallConversion)}</td>
                        <td className="py-2.5 pr-4 text-rose-600">{st.dropOffCount} ({st.id === 'unique_leads' ? '0.0%' : fmtPctRatio(st.dropOffRate)})</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4.3 Campaigns Table (Campaign -> Ad Set -> Ad) */}
          {subtab === 'campaigns' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  placeholder="Поиск кампании или канала..."
                  value={campaignSearch}
                  onChange={e => { setCampaignSearch(e.target.value); setPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
                <div className="flex items-center gap-2 text-xs">
                  <span>Сортировка:</span>
                  <select value={sortBy} onChange={e => setSortBy(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">
                    <option value="activeContractValueMinor">Стоимость договоров</option>
                    <option value="cashCollectedMinor">Поступления</option>
                    <option value="adSpendMinor">Расходы</option>
                    <option value="uniqueLeadsCount">Уникальные лиды</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))}
                    className="rounded-lg border border-slate-200 px-2 py-1"
                  >
                    {sortDir === 'desc' ? '↓' : '↑'}
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Кампания / Канал</th>
                      <th className="py-2 pr-3">Расходы</th>
                      <th className="py-2 pr-3">Лиды (Ун/Цел)</th>
                      <th className="py-2 pr-3">CPL / QCPL</th>
                      <th className="py-2 pr-3">Встр/Брон/Дог/Кв</th>
                      <th className="py-2 pr-3">CAC</th>
                      <th className="py-2 pr-3">Договоры</th>
                      <th className="py-2 pr-3">Поступления</th>
                      <th className="py-2 pr-3">ROAS</th>
                      <th className="py-2">ROI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedCampaigns.map(c => {
                      const open = Boolean(expandedCampaigns[c.id]);
                      return (
                        <React.Fragment key={c.id}>
                          <tr className="hover:bg-slate-50">
                            <td className="py-2.5 pr-3 font-semibold text-slate-900">
                              <button
                                type="button"
                                onClick={() => setExpandedCampaigns(prev => ({ ...prev, [c.id]: !prev[c.id] }))}
                                className="inline-flex items-center gap-1"
                              >
                                {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                {c.name}
                              </button>
                            </td>
                            <td className="py-2.5 pr-3">{fmtMoney(c.adSpendMinor, cur)}</td>
                            <td className="py-2.5 pr-3">{c.uniqueLeadsCount} / {c.qualifiedLeadsCount}</td>
                            <td className="py-2.5 pr-3">{c.cpl?.minor !== null ? fmtMoney(c.cpl.minor, cur) : 'N/A'} / {c.qualifiedCpl?.minor !== null ? fmtMoney(c.qualifiedCpl.minor, cur) : 'N/A'}</td>
                            <td className="py-2.5 pr-3">{c.meetingsCount}/{c.reservationsCount}/{c.contractsCount}/{c.apartmentsSoldCount}</td>
                            <td className="py-2.5 pr-3">{c.cac?.minor !== null ? fmtMoney(c.cac.minor, cur) : 'N/A'}</td>
                            <td className="py-2.5 pr-3 font-medium">{fmtMoney(c.activeContractValueMinor, cur)}</td>
                            <td className="py-2.5 pr-3 text-emerald-700 font-medium">{fmtMoney(c.cashCollectedMinor, cur)}</td>
                            <td className="py-2.5 pr-3">{fmtRatio(c.roas)}</td>
                            <td className="py-2.5">{c.roi?.available ? `${c.roi.value}%` : 'N/A'}</td>
                          </tr>
                          {open && (c.adSets || []).map(as => (
                            <tr key={`${c.id}-${as.id}`} className="bg-slate-50/70 text-[11px] text-slate-600">
                              <td colSpan={10} className="py-1.5 pl-7">
                                <strong>{as.name}</strong> (лидов: {as.leadsCount}) → {(as.ads || []).map(ad => `${ad.name} (${ad.leadsCount})`).join(', ')}
                              </td>
                            </tr>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {sortedCampaigns.length > PAGE_SIZE && (
                <div className="flex justify-end gap-2 text-xs">
                  <button type="button" disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="rounded border px-2 py-1 disabled:opacity-40">Назад</button>
                  <span className="py-1">Стр. {page}</span>
                  <button type="button" disabled={page * PAGE_SIZE >= sortedCampaigns.length} onClick={() => setPage(p => p + 1)} className="rounded border px-2 py-1 disabled:opacity-40">Вперёд</button>
                </div>
              )}
            </div>
          )}

          {/* 4.4 Projects Comparison */}
          {subtab === 'projects' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Building2 className="h-4 w-4" />
                  Сравнение жилых комплексов (доступные пользователю ЖК)
                </h3>
                <span className="text-[11px] text-slate-500">
                  Архитектура портфеля: {(dashboard.meta.supportedPortfolioArchitecture || []).join(' · ')}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">ЖК</th>
                      <th className="py-2 pr-3">Ad Spend</th>
                      <th className="py-2 pr-3">Уник. лиды</th>
                      <th className="py-2 pr-3">Договоры</th>
                      <th className="py-2 pr-3">Contract Value</th>
                      <th className="py-2 pr-3">Recognized</th>
                      <th className="py-2 pr-3">Cash Collected</th>
                      <th className="py-2">Overdue Debt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dashboard.projectsComparison.map(p => (
                      <tr key={p.projectId}>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">{p.name}</td>
                        <td className="py-2.5 pr-3">{fmtMoney(p.adSpendMinor, cur)}</td>
                        <td className="py-2.5 pr-3">{p.uniqueLeadsCount}</td>
                        <td className="py-2.5 pr-3">{p.activeContractsCount}</td>
                        <td className="py-2.5 pr-3">{fmtMoney(p.activeContractValueMinor, cur)}</td>
                        <td className="py-2.5 pr-3">{fmtMoney(p.recognizedRevenueMinor, cur)}</td>
                        <td className="py-2.5 pr-3 text-emerald-700 font-medium">{fmtMoney(p.cashCollectedMinor, cur)}</td>
                        <td className="py-2.5 text-amber-700">{fmtMoney(p.overdueDebtMinor, cur)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4.5 Plan-Fact */}
          {subtab === 'plan_fact' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Target className="h-4 w-4" />
                  План-факт продаж (ориентир компании: {dashboard.planFact.companyMonthlyTarget} кв./мес)
                </h3>
                <span className="text-xs font-semibold text-slate-600">
                  Выполнение: {dashboard.planFact.completionPct?.display ?? 'N/A'}%
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${Math.min(100, Number(dashboard.planFact.completionPct?.value || 0))}%` }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
                <div className="rounded-xl bg-slate-50 p-3"><div className="text-slate-500">Факт (чистые)</div><div className="mt-1 text-base font-bold">{dashboard.planFact.actualNetSales}</div></div>
                <div className="rounded-xl bg-slate-50 p-3"><div className="text-slate-500">Отклонение</div><div className="mt-1 text-base font-bold">{dashboard.planFact.variance}</div></div>
                <div className="rounded-xl bg-slate-50 p-3"><div className="text-slate-500">Остаток</div><div className="mt-1 text-base font-bold">{dashboard.planFact.remaining}</div></div>
                <div className="rounded-xl bg-slate-50 p-3"><div className="text-slate-500">Нужный темп/день</div><div className="mt-1 text-base font-bold">{dashboard.planFact.requiredDailyPace?.display ?? 'N/A'}</div></div>
                <div className="rounded-xl bg-slate-50 p-3"><div className="text-slate-500">Прогноз на мес.</div><div className="mt-1 text-base font-bold">{dashboard.planFact.projectedEndOfMonth?.display ?? 'N/A'}</div></div>
              </div>
              <p className="text-xs text-amber-800 bg-amber-50 rounded-lg px-3 py-2">{dashboard.planFact.targetDistributionNotice}</p>
            </div>
          )}

          {/* 4.6 Dynamics & Data Quality / FX Audit */}
          {subtab === 'dynamics_dq' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <BarChart3 className="h-4 w-4" />
                  Динамика показателей ({filters.groupBy})
                </h3>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Период</th>
                        <th className="py-2 pr-3">Расходы</th>
                        <th className="py-2 pr-3">Лиды</th>
                        <th className="py-2 pr-3">CPL</th>
                        <th className="py-2 pr-3">Договоры</th>
                        <th className="py-2 pr-3">CAC</th>
                        <th className="py-2 pr-3">Поступления</th>
                        <th className="py-2">Конверсия</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dashboard.trends.map(t => (
                        <tr key={t.period}>
                          <td className="py-2 pr-3 font-medium">{t.period}</td>
                          <td className="py-2 pr-3">{fmtMoney(t.adSpendMinor, cur)}</td>
                          <td className="py-2 pr-3">{t.leadsCount}</td>
                          <td className="py-2 pr-3">{t.cpl?.minor !== null ? fmtMoney(t.cpl.minor, cur) : 'N/A'}</td>
                          <td className="py-2 pr-3">{t.contractsCount}</td>
                          <td className="py-2 pr-3">{t.cac?.minor !== null ? fmtMoney(t.cac.minor, cur) : 'N/A'}</td>
                          <td className="py-2 pr-3 text-emerald-700">{fmtMoney(t.cashCollectedMinor, cur)}</td>
                          <td className="py-2">{fmtPctRatio(t.conversionRate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Качество данных (Data Quality) и Исторические валютные курсы
                </h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3"><div className="text-slate-500">Отсутств. курсы</div><div className="mt-1 font-bold">{dashboard.dataQuality.missingFxRatesCount}</div></div>
                  <div className="rounded-xl bg-slate-50 p-3"><div className="text-slate-500">Договоры без типа</div><div className="mt-1 font-bold">{dashboard.dataQuality.unclassifiedContractsCount}</div></div>
                  <div className="rounded-xl bg-slate-50 p-3"><div className="text-slate-500">Платежи без договора</div><div className="mt-1 font-bold">{dashboard.dataQuality.orphanPaymentsCount}</div></div>
                  <div className="rounded-xl bg-slate-50 p-3"><div className="text-slate-500">Лиды без атрибуции</div><div className="mt-1 font-bold">{dashboard.dataQuality.unattributedLeadsCount}</div></div>
                  <div className="rounded-xl bg-slate-50 p-3"><div className="text-slate-500">Исключено тестов</div><div className="mt-1 font-bold">{dashboard.dataQuality.excludedTestRecords.total}</div></div>
                </div>
                <div className="text-xs text-slate-600">
                  <strong>Причины N/A и отсутствующие источники:</strong> {dashboard.dataQuality.missingFinancialSources.join(' · ')}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function MetricTile({ title, value, note, tone = 'default' }) {
  const toneCls = {
    blue: 'border-blue-200 bg-blue-50/40',
    indigo: 'border-indigo-200 bg-indigo-50/40',
    emerald: 'border-emerald-200 bg-emerald-50/40',
    amber: 'border-amber-200 bg-amber-50/40',
    slate: 'border-slate-200 bg-slate-50',
    default: 'border-slate-200 bg-white',
  }[tone] || 'border-slate-200 bg-white';

  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${toneCls}`}>
      <div className="flex items-start justify-between gap-2 text-[11px] font-semibold text-slate-600">
        <span>{title}</span>
        <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" title={note} />
      </div>
      <div className="mt-1.5 text-base font-bold text-slate-900">{value}</div>
      <div className="mt-1 text-[10px] leading-snug text-slate-500">{note}</div>
    </div>
  );
}

export default FinancialAnalyticsSection;

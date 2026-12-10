import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bot,
  CheckCircle2,
  Clock,
  DollarSign,
  Filter,
  Layers,
  LayoutDashboard,
  Megaphone,
  RefreshCw,
  Settings,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  exportMarketingCampaignsExcel,
  fetchMarketingAdSets,
  fetchMarketingAds,
  fetchMarketingOverview,
} from './api/marketingApi';
import {
  PERIOD_OPTIONS,
  formatDecimal,
  formatInt,
  formatMoneyMinor,
  formatPct,
  formatTimestampDushanbe,
  mapFriendlyMarketingError,
} from './utils/marketingFormatters';
import { MarketingCharts } from './components/MarketingCharts';
import { CampaignsTableSection } from './components/CampaignsTableSection';
import { AdSetsTableSection, AdsTableSection } from './components/DrilldownTables';
import {
  AnalyticsComparisonSection,
  ConnectionSettingsSection,
  PlannedFeatureSection,
} from './components/AnalyticsAndSettingsSections';

const TABS = [
  { id: 'overview', label: 'Обзор', icon: LayoutDashboard },
  { id: 'campaigns', label: 'Кампании', icon: Megaphone },
  { id: 'adsets', label: 'Группы объявлений', icon: Layers },
  { id: 'ads', label: 'Объявления', icon: Target },
  { id: 'analytics', label: 'Аналитика', icon: BarChart3 },
  { id: 'ai_targetolog', label: 'AI Таргетолог', badge: 'M03', icon: Bot },
  { id: 'sales_funnel', label: 'Воронка продаж', badge: 'M04', icon: Filter },
  { id: 'finance_roi', label: 'Финансовая эффективность', badge: 'M05', icon: DollarSign },
  { id: 'ai_recommendations', label: 'AI Рекомендации', badge: 'M06', icon: Sparkles },
  { id: 'settings', label: 'Настройки подключения', icon: Settings },
];

export function MarketingDashboardPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [period, setPeriod] = useState('last_7d');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);

  // Drill-down states
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [selectedAdSet, setSelectedAdSet] = useState(null);
  const [adSets, setAdSets] = useState([]);
  const [ads, setAds] = useState([]);
  const [drillLoading, setDrillLoading] = useState(false);

  const loadOverview = useCallback(async (forceRefresh = false) => {
    if (period === 'custom' && (!dateFrom || !dateTo)) return;
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await fetchMarketingOverview({ period, dateFrom, dateTo, refresh: forceRefresh });
      setData(result);
    } catch (err) {
      setError(mapFriendlyMarketingError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period, dateFrom, dateTo]);

  useEffect(() => {
    loadOverview(false);
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'adsets') {
      setDrillLoading(true);
      fetchMarketingAdSets({
        period, dateFrom, dateTo, campaignId: selectedCampaign?.externalCampaignId || '',
      })
        .then((res) => setAdSets(res?.items || []))
        .catch(() => setAdSets([]))
        .finally(() => setDrillLoading(false));
    } else if (activeTab === 'ads') {
      setDrillLoading(true);
      fetchMarketingAds({
        period,
        dateFrom,
        dateTo,
        campaignId: selectedCampaign?.externalCampaignId || '',
        adSetId: selectedAdSet?.externalAdSetId || '',
      })
        .then((res) => setAds(res?.items || []))
        .catch(() => setAds([]))
        .finally(() => setDrillLoading(false));
    }
  }, [activeTab, period, dateFrom, dateTo, selectedCampaign, selectedAdSet]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      await exportMarketingCampaignsExcel({ period, dateFrom, dateTo });
    } catch (err) {
      setError(mapFriendlyMarketingError(err));
    } finally {
      setExporting(false);
    }
  };

  const currency = data?.account?.currency || 'USD';
  const summary = data?.summary || {};
  const cmp = data?.comparison || {};
  const campaigns = Array.isArray(data?.campaigns) ? data.campaigns : [];

  return (
    <div className="space-y-5 p-4 md:p-6">
      {/* Executive Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Megaphone className="h-6 w-6 text-blue-600" />
            <h1 className="text-xl font-bold text-slate-900">Маркетинг — ЖК TOZON PLAZA</h1>
            {data && (
              data.connected ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Meta {data.mode === 'live' ? 'Live Read-Only' : 'Mock'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                  <XCircle className="h-3.5 w-3.5" />
                  Ошибка подключения
                </span>
              )
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span>Аккаунт: <strong className="text-slate-700">{data?.account?.name || '—'}</strong></span>
            <span>·</span>
            <span>{currency} · {data?.account?.timezoneName || 'Asia/Dushanbe'}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              Обновлено: {formatTimestampDushanbe(data?.lastSyncedAt)}
            </span>
          </div>
        </div>

        {/* Period & Refresh Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Период"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:border-blue-500 focus:outline-none"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          {period === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="Дата с"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 shadow-sm"
              />
              <span className="text-slate-400">—</span>
              <input
                type="date"
                aria-label="Дата по"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 shadow-sm"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => loadOverview(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Обновить
          </button>
        </div>
      </div>

      {/* 10-Section Horizontal Navigation Bar */}
      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm" role="tablist">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${active ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Error Alert */}
      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="font-semibold">Ошибка получения данных Meta</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
        </div>
      )}

      {/* Main Content */}
      {loading && !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
          Загрузка маркетинговых данных Meta...
        </div>
      ) : (
        <>
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* 11 Executive KPI Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                <KpiCard label="Расходы на рекламу" value={formatMoneyMinor(summary.spendMinor ?? 0, currency)} delta={cmp.spendPct} />
                <KpiCard label="Рекламные лиды" value={formatInt(summary.platformLeads ?? 0)} delta={cmp.leadsPct} accent="emerald" />
                <KpiCard label="Стоимость лида (CPL)" value={formatMoneyMinor(summary.cplMinor, currency)} delta={cmp.cplPct} invertDelta />
                <KpiCard label="Показы" value={formatInt(summary.impressions ?? 0)} delta={cmp.impressionsPct} />
                <KpiCard label="Охват" value={formatInt(summary.reach)} delta={cmp.reachPct} />
                <KpiCard label="Частота показов" value={formatDecimal(summary.frequency)} delta={cmp.frequencyPct} />
                <KpiCard label="Клики по ссылкам" value={formatInt(summary.inlineLinkClicks ?? 0)} delta={cmp.linkClicksPct} />
                <KpiCard label="CTR" value={formatPct(summary.linkCtrPct ?? summary.ctrPct)} delta={cmp.ctrPct} />
                <KpiCard label="CPC" value={formatMoneyMinor(summary.linkCpcMinor ?? summary.cpcMinor, currency)} delta={cmp.cpcPct} invertDelta />
                <KpiCard label="CPM" value={formatMoneyMinor(summary.cpmMinor, currency)} delta={cmp.cpmPct} invertDelta />
                <KpiCard label="Активные кампании" value={formatInt(summary.activeCampaignsCount ?? data?.counts?.activeCampaigns ?? 0)} />
              </div>

              {data?.isEmpty && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
                  <p className="text-sm font-semibold text-slate-800">Рекламные кампании по ЖК TOZON PLAZA ещё не запускались</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Интеграция с Meta Ads ({data.account?.name}) активна. Как только появятся первые показы, дашборд и графики заполнятся автоматически.
                  </p>
                </div>
              )}

              <MarketingCharts dailySeries={data?.dailySeries || []} currency={currency} />
            </div>
          )}

          {activeTab === 'campaigns' && (
            <CampaignsTableSection
              campaigns={campaigns}
              currency={currency}
              accountName={data?.account?.name}
              exporting={exporting}
              onExportExcel={handleExportExcel}
              onSelectCampaignForAdSets={(c) => {
                setSelectedCampaign(c);
                setSelectedAdSet(null);
                setActiveTab('adsets');
              }}
              onSelectCampaignForAds={(c) => {
                setSelectedCampaign(c);
                setSelectedAdSet(null);
                setActiveTab('ads');
              }}
            />
          )}

          {activeTab === 'adsets' && (
            <AdSetsTableSection
              adSets={adSets}
              loading={drillLoading}
              currency={currency}
              selectedCampaign={selectedCampaign}
              onClearCampaignFilter={() => setSelectedCampaign(null)}
              onSelectAdSetForAds={(s) => {
                setSelectedAdSet(s);
                setActiveTab('ads');
              }}
            />
          )}

          {activeTab === 'ads' && (
            <AdsTableSection
              ads={ads}
              loading={drillLoading}
              currency={currency}
              selectedCampaign={selectedCampaign}
              selectedAdSet={selectedAdSet}
              onClearFilters={() => { setSelectedCampaign(null); setSelectedAdSet(null); }}
            />
          )}

          {activeTab === 'analytics' && <AnalyticsComparisonSection data={data} />}

          {activeTab === 'ai_targetolog' && (
            <PlannedFeatureSection
              title="AI Таргетолог"
              stage="M03 / M05"
              description="Автоматический ежедневный аудит рекламных кампаний Meta, диагностика выгорания креативов и качества лидов без передачи PII."
              capabilities={[
                'Ежедневный бриф руководителя по ЖК TOZON PLAZA',
                'Выявление неэффективных объявлений и перерасхода бюджета',
                'Сравнение качества трафика с активностью отдела продаж',
              ]}
            />
          )}

          {activeTab === 'sales_funnel' && (
            <PlannedFeatureSection
              title="Сквозная воронка продаж"
              stage="M04"
              description="Полная связка рекламных кампаний Meta с лидами CRM, бронированиями, подписанными договорами и фактическими платежами."
              capabilities={[
                'Цепочка: Кампания → Объявление → Лид → Менеджер → Бронь → Договор → Оплаты',
                'Учёт расторгнутых договоров, возвратов и повторных обращений',
                'Обратная передача конверсий в Meta через Conversions API (CAPI)',
              ]}
            />
          )}

          {activeTab === 'finance_roi' && (
            <PlannedFeatureSection
              title="Финансовая эффективность (ROAS / ROMI)"
              stage="M04 / M05"
              description="Расчёт реальной окупаемости рекламных инвестиций на основе фактических поступлений кассы CRM без изменения финансового ядра."
              capabilities={[
                'Contract ROAS и Cash ROAS по каждому ЖК и рекламной кампании',
                'Стоимость привлечения реального покупателя (CAC)',
                'Учёт возвратов и агентских комиссий в ROMI',
              ]}
            />
          )}

          {activeTab === 'ai_recommendations' && (
            <PlannedFeatureSection
              title="AI Рекомендации и режим Copilot"
              stage="M05 / M06"
              description="Карточки конкретных действий (масштабировать, остановить, обновить креатив) с обязательным утверждением руководителем."
              capabilities={[
                'Action Cards с обоснованием на реальных цифрах',
                'Генерация двуязычных (RU/TG) текстов и баннеров на базе планировок ЖК',
                'Журнал утверждений и аварийный Kill Switch для будущей автоматизации',
              ]}
            />
          )}

          {activeTab === 'settings' && <ConnectionSettingsSection data={data} />}
        </>
      )}
    </div>
  );
}

function KpiCard({ label, value, delta = null, invertDelta = false, accent = 'default' }) {
  const hasDelta = delta !== null && delta !== undefined;
  const isGood = hasDelta ? (invertDelta ? delta <= 0 : delta >= 0) : true;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className={`mt-1.5 text-base font-bold ${accent === 'emerald' ? 'text-emerald-700' : 'text-slate-900'}`}>
        {value}
      </div>
      <div className="mt-1.5 min-h-[18px]">
        {hasDelta ? (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
              isGood ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
            }`}
          >
            {delta >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {delta > 0 ? `+${delta}%` : `${delta}%`}
          </span>
        ) : (
          <span className="text-[10px] text-slate-400">vs пред. период: —</span>
        )}
      </div>
    </div>
  );
}

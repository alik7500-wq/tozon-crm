import React from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { formatInt, formatMoneyMinor, formatPct } from '../utils/marketingFormatters';

export function AdSetsTableSection({
  adSets = [],
  loading = false,
  currency = 'USD',
  selectedCampaign = null,
  onClearCampaignFilter,
  onSelectAdSetForAds,
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Группы объявлений (Ad Sets)</h2>
          <p className="text-xs text-slate-500">
            {selectedCampaign ? `Фильтр по кампании: ${selectedCampaign.name}` : 'Все группы объявлений аккаунта'}
          </p>
        </div>
        {selectedCampaign && (
          <button
            type="button"
            onClick={onClearCampaignFilter}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Показать все группы
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Загрузка групп объявлений...</div>
      ) : adSets.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-800">Группы объявлений отсутствуют</p>
          <p className="mt-1 text-xs text-slate-500">
            Для выбранного фильтра в рекламном аккаунте пока нет групп объявлений.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Группа объявлений</th>
                <th className="px-3 py-3">Статус</th>
                <th className="px-3 py-3">Оптимизация</th>
                <th className="px-3 py-3 text-right">Бюджет</th>
                <th className="px-3 py-3 text-right">Расходы</th>
                <th className="px-3 py-3 text-right">Показы</th>
                <th className="px-3 py-3 text-right">Охват</th>
                <th className="px-3 py-3 text-right">Клики по ссылкам</th>
                <th className="px-3 py-3 text-right">CTR</th>
                <th className="px-3 py-3 text-right">Лиды</th>
                <th className="px-3 py-3 text-right">CPL</th>
                <th className="px-3 py-3 text-right">Объявления</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {adSets.map((s) => {
                const m = s.metrics || {};
                return (
                  <tr key={s.externalAdSetId} className="hover:bg-slate-50/80">
                    <td className="px-3 py-3 font-medium text-slate-900">{s.name}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${s.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {s.effectiveStatus || s.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-600">{s.optimizationGoal || '—'}</td>
                    <td className="px-3 py-3 text-right">{formatMoneyMinor(s.dailyBudgetMinor, s.currency || currency)}</td>
                    <td className="px-3 py-3 text-right font-medium">{formatMoneyMinor(m.spendMinor ?? 0, currency)}</td>
                    <td className="px-3 py-3 text-right">{formatInt(m.impressions ?? 0)}</td>
                    <td className="px-3 py-3 text-right">{formatInt(m.reach)}</td>
                    <td className="px-3 py-3 text-right">{formatInt(m.inlineLinkClicks ?? 0)}</td>
                    <td className="px-3 py-3 text-right">{formatPct(m.linkCtrPct ?? m.ctrPct)}</td>
                    <td className="px-3 py-3 text-right font-semibold text-emerald-700">{formatInt(m.platformLeads ?? 0)}</td>
                    <td className="px-3 py-3 text-right">{formatMoneyMinor(m.cplMinor, currency)}</td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectAdSetForAds?.(s)}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                      >
                        Открыть
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdsTableSection({
  ads = [],
  loading = false,
  currency = 'USD',
  selectedCampaign = null,
  selectedAdSet = null,
  onClearFilters,
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Объявления (Ads)</h2>
          <p className="text-xs text-slate-500">
            {selectedAdSet
              ? `Группа: ${selectedAdSet.name}`
              : selectedCampaign
                ? `Кампания: ${selectedCampaign.name}`
                : 'Все объявления аккаунта'}
          </p>
        </div>
        {(selectedCampaign || selectedAdSet) && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Сбросить фильтр
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Загрузка объявлений...</div>
      ) : ads.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-800">Объявления отсутствуют</p>
          <p className="mt-1 text-xs text-slate-500">
            Для выбранного фильтра в рекламном аккаунте пока нет объявлений.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Объявление</th>
                <th className="px-3 py-3">Статус</th>
                <th className="px-3 py-3 text-right">Расходы</th>
                <th className="px-3 py-3 text-right">Показы</th>
                <th className="px-3 py-3 text-right">Охват</th>
                <th className="px-3 py-3 text-right">Клики по ссылкам</th>
                <th className="px-3 py-3 text-right">CTR</th>
                <th className="px-3 py-3 text-right">CPC</th>
                <th className="px-3 py-3 text-right">CPM</th>
                <th className="px-3 py-3 text-right">Лиды</th>
                <th className="px-3 py-3 text-right">CPL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {ads.map((a) => {
                const m = a.metrics || {};
                return (
                  <tr key={a.externalAdId} className="hover:bg-slate-50/80">
                    <td className="px-3 py-3 font-medium text-slate-900">{a.name}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${a.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {a.effectiveStatus || a.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-medium">{formatMoneyMinor(m.spendMinor ?? 0, currency)}</td>
                    <td className="px-3 py-3 text-right">{formatInt(m.impressions ?? 0)}</td>
                    <td className="px-3 py-3 text-right">{formatInt(m.reach)}</td>
                    <td className="px-3 py-3 text-right">{formatInt(m.inlineLinkClicks ?? 0)}</td>
                    <td className="px-3 py-3 text-right">{formatPct(m.linkCtrPct ?? m.ctrPct)}</td>
                    <td className="px-3 py-3 text-right">{formatMoneyMinor(m.linkCpcMinor ?? m.cpcMinor, currency)}</td>
                    <td className="px-3 py-3 text-right">{formatMoneyMinor(m.cpmMinor, currency)}</td>
                    <td className="px-3 py-3 text-right font-semibold text-emerald-700">{formatInt(m.platformLeads ?? 0)}</td>
                    <td className="px-3 py-3 text-right">{formatMoneyMinor(m.cplMinor, currency)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

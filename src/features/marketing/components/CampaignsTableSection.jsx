import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronRight,
  Download,
  Layers,
  Search,
} from 'lucide-react';
import {
  formatInt,
  formatMoneyMinor,
  formatPct,
} from '../utils/marketingFormatters';

const PAGE_SIZE = 10;

export function CampaignsTableSection({
  campaigns = [],
  currency = 'USD',
  accountName = 'TOZON PLAZA — Ads',
  onSelectCampaignForAdSets,
  onSelectCampaignForAds,
  onExportExcel,
  exporting = false,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('spendMinor');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
    setPage(1);
  };

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = campaigns.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (q && !String(c.name || '').toLowerCase().includes(q) && !String(c.objective || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const getVal = (c, key) => {
      if (key === 'name' || key === 'status' || key === 'objective') return String(c[key] || '').toLowerCase();
      if (key === 'budget') return c.dailyBudgetMinor ?? c.lifetimeBudgetMinor ?? -1;
      return c.metrics?.[key] ?? -1;
    };

    return [...filtered].sort((a, b) => {
      const av = getVal(a, sortBy);
      const bv = getVal(b, sortBy);
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [campaigns, search, statusFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredAndSorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Рекламные кампании</h2>
          <p className="text-xs text-slate-500">Показано {filteredAndSorted.length} из {campaigns.length}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Поиск кампании..."
              aria-label="Поиск кампании"
              className="rounded-xl border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Фильтр статуса кампаний"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            <option value="ALL">Все статусы</option>
            <option value="ACTIVE">Активные</option>
            <option value="PAUSED">На паузе</option>
            <option value="ARCHIVED">В архиве</option>
          </select>

          <button
            type="button"
            onClick={onExportExcel}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {exporting ? 'Выгрузка...' : 'Экспорт Excel'}
          </button>
        </div>
      </div>

      {campaigns.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-800">Рекламные кампании отсутствуют</p>
          <p className="mt-1 text-xs text-slate-500">
            Аккаунт «{accountName}» подключён, но кампании ещё не запускались.
          </p>
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500">
          По заданным фильтрам кампании не найдены.
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <SortTh label="Название кампании" field="name" onSort={toggleSort} />
                  <SortTh label="Статус" field="status" onSort={toggleSort} />
                  <SortTh label="Цель" field="objective" onSort={toggleSort} />
                  <SortTh label="Бюджет" field="budget" align="right" onSort={toggleSort} />
                  <SortTh label="Расходы" field="spendMinor" align="right" onSort={toggleSort} />
                  <SortTh label="Показы" field="impressions" align="right" onSort={toggleSort} />
                  <SortTh label="Охват" field="reach" align="right" onSort={toggleSort} />
                  <SortTh label="Клики по ссылкам" field="inlineLinkClicks" align="right" onSort={toggleSort} />
                  <SortTh label="CTR" field="linkCtrPct" align="right" onSort={toggleSort} />
                  <SortTh label="CPC" field="linkCpcMinor" align="right" onSort={toggleSort} />
                  <SortTh label="CPM" field="cpmMinor" align="right" onSort={toggleSort} />
                  <SortTh label="Лиды" field="platformLeads" align="right" onSort={toggleSort} />
                  <SortTh label="CPL" field="cplMinor" align="right" onSort={toggleSort} />
                  <th className="px-3 py-3 text-right">Детали</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {pageItems.map((c) => {
                  const m = c.metrics || {};
                  const budgetMinor = c.dailyBudgetMinor ?? c.lifetimeBudgetMinor ?? null;
                  return (
                    <tr key={c.externalCampaignId} className="hover:bg-slate-50/80">
                      <td className="max-w-xs truncate px-3 py-3 font-medium text-slate-900" title={c.name}>
                        {c.name}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            c.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {c.effectiveStatus || c.status}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{c.objective}</td>
                      <td className="px-3 py-3 text-right">{formatMoneyMinor(budgetMinor, c.currency || currency)}</td>
                      <td className="px-3 py-3 text-right font-medium">{formatMoneyMinor(m.spendMinor ?? 0, currency)}</td>
                      <td className="px-3 py-3 text-right">{formatInt(m.impressions ?? 0)}</td>
                      <td className="px-3 py-3 text-right">{formatInt(m.reach)}</td>
                      <td className="px-3 py-3 text-right">{formatInt(m.inlineLinkClicks ?? 0)}</td>
                      <td className="px-3 py-3 text-right">{formatPct(m.linkCtrPct ?? m.ctrPct)}</td>
                      <td className="px-3 py-3 text-right">{formatMoneyMinor(m.linkCpcMinor ?? m.cpcMinor, currency)}</td>
                      <td className="px-3 py-3 text-right">{formatMoneyMinor(m.cpmMinor, currency)}</td>
                      <td className="px-3 py-3 text-right font-semibold text-emerald-700">{formatInt(m.platformLeads ?? 0)}</td>
                      <td className="px-3 py-3 text-right">{formatMoneyMinor(m.cplMinor, currency)}</td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectCampaignForAdSets?.(c)}
                            className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                          >
                            <Layers className="h-3 w-3" />
                            Группы
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectCampaignForAds?.(c)}
                            className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Объявл.
                            <ChevronRight className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
              <span>Страница {safePage} из {totalPages}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1 hover:bg-slate-50 disabled:opacity-40"
                >
                  Назад
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1 hover:bg-slate-50 disabled:opacity-40"
                >
                  Далее
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SortTh({ label, field, align = 'left', onSort }) {
  return (
    <th className={`px-3 py-3 ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={() => onSort(field)}
        className={`inline-flex items-center gap-1 hover:text-slate-800 ${align === 'right' ? 'flex-row-reverse' : ''}`}
      >
        <span>{label}</span>
        <ArrowUpDown className="h-3 w-3 opacity-60" />
      </button>
    </th>
  );
}

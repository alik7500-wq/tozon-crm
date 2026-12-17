import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { RefreshCw, AlertTriangle, FileSpreadsheet, Printer } from 'lucide-react';
import { api } from '../../api/client';
import { AnalyticsTabs } from '../../components/AnalyticsTabs';

const PROJECTS = [
  { id: 3, label: 'TOZON PLAZA' },
  { id: 4, label: 'TOZON PLAZA-2' },
];

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const PAY_TYPES = { INSTALLMENT: 'Рассрочка', FULL: 'Полная оплата', PARTIAL_BARTER: 'Частично бартер', BARTER: 'Бартер', UNSPECIFIED: 'Не указан' };
const SOURCES = { DIRECT: 'Напрямую', MARKETER: 'Через маркетолога', UNSPECIFIED: 'Не указан' };
const sourceLabel = (r) => SOURCES[r.salesSource || 'UNSPECIFIED'] || r.salesSource;

const usd = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU')} $`;
const monthLabel = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const quarterLabel = (q) => `${q.slice(0, 4)} ${['I', 'II', 'III', 'IV'][Number(q.slice(-1)) - 1]}`;
const dateLabel = (iso) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');

function Kpi({ title, value, note, danger }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-semibold text-slate-500">{title}</div>
      <div className={`mt-1 text-2xl font-bold ${danger ? 'text-red-600' : 'text-slate-900'}`}>{value}</div>
      {note && <div className="mt-1 text-xs text-slate-500">{note}</div>}
    </div>
  );
}

function Card({ title, sub, action, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        {action}
      </div>
      {sub && <p className="mb-3 mt-0.5 text-xs text-slate-500">{sub}</p>}
      {children}
    </section>
  );
}

function Bars({ rows, color = 'bg-emerald-600' }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.key} className="grid grid-cols-[72px_1fr_130px] items-center gap-3 text-sm">
          <span className="text-slate-600">{r.label}</span>
          <div className="h-3.5 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full rounded-full ${color}`} style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <span className="text-right tabular-nums text-slate-800">{r.text}</span>
        </div>
      ))}
    </div>
  );
}

function SalesTable({ rows, onOpen }) {
  const max = Math.max(1, ...rows.map((m) => m.amountUsd || 0));
  const hasSplit = rows.some((m) => m.salesCount != null);
  const salesSum = (m) => m.salesAmountUsd ?? m.amountUsd ?? 0;
  const residentsSum = (m) => m.compensationAmountUsd ?? Math.max(0, (m.amountUsd || 0) - salesSum(m));
  const total = rows.reduce((a, m) => ({
    amount: a.amount + (m.amountUsd || 0),
    sales: a.sales + (m.salesCount ?? m.count ?? 0),
    comp: a.comp + (m.compensationCount || 0),
    salesAmount: a.salesAmount + salesSum(m),
    compAmount: a.compAmount + residentsSum(m),
    salesArea: a.salesArea + (m.salesAreaM2 ?? m.areaM2 ?? 0),
  }), { amount: 0, sales: 0, comp: 0, salesAmount: 0, compAmount: 0, salesArea: 0 });
  const grid = hasSplit
    ? 'grid grid-cols-[64px_minmax(70px,1fr)_120px_70px_110px_70px_100px] items-center gap-3'
    : 'grid grid-cols-[64px_minmax(80px,1fr)_130px_90px_110px] items-center gap-3';
  const countButton = (m, n, kind, label) => (n > 0 ? (
    <button
      type="button"
      onClick={() => onOpen({ month: m, kind })}
      className={`rounded-lg px-2 py-0.5 tabular-nums underline decoration-dotted underline-offset-4 hover:bg-slate-100 ${kind === 'compensation' ? 'text-amber-700' : 'text-slate-900'}`}
      title={label}
    >
      {n}
    </button>
  ) : <span className="px-2 tabular-nums text-slate-400">0</span>);
  return (
    <div className="overflow-x-auto">
      <div className={`${hasSplit ? 'min-w-[760px]' : 'min-w-[660px]'} text-sm`}>
        {hasSplit && (
          <div className={`${grid} text-xs font-semibold`}>
            <span />
            <span />
            <span className="col-span-2 border-b border-emerald-200 pb-1 text-center text-emerald-700">Продажи</span>
            <span className="col-span-2 border-b border-amber-200 pb-1 text-center text-amber-700">Жители</span>
            <span />
          </div>
        )}
        <div className={`${grid} border-b border-slate-200 pb-2 pt-1 text-xs font-semibold text-slate-500`}>
          <span>Месяц</span>
          <span />
          {hasSplit ? (
            <>
              <span className="text-right">Сумма</span>
              <span className="text-right">Договоров</span>
              <span className="text-right">Сумма</span>
              <span className="text-right">Договоров</span>
            </>
          ) : (
            <>
              <span className="text-right">Сумма договоров</span>
              <span className="text-right">Договоров</span>
            </>
          )}
          <span className="text-right">Цена за м²</span>
        </div>
        <div className="space-y-2 pt-2">
          {rows.map((m) => (
            <div key={m.month} className={grid}>
              <span className="whitespace-nowrap text-slate-600">{monthLabel(m.month)}</span>
              <div className="flex h-3.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-emerald-600" style={{ width: `${(salesSum(m) / max) * 100}%` }} />
                {hasSplit && residentsSum(m) > 0 && <div className="h-full bg-amber-400" style={{ width: `${(residentsSum(m) / max) * 100}%` }} />}
              </div>
              {hasSplit ? (
                <>
                  <span className="whitespace-nowrap text-right tabular-nums font-semibold text-slate-900">{usd(salesSum(m))}</span>
                  <span className="text-right">{countButton(m, m.salesCount, 'sales', 'Показать договоры продажи за месяц')}</span>
                  <span className={`whitespace-nowrap text-right tabular-nums ${residentsSum(m) ? 'text-amber-700' : 'text-slate-400'}`}>{usd(residentsSum(m))}</span>
                  <span className="text-right">{countButton(m, m.compensationCount, 'compensation', 'Показать договоры с жителями снесённого дома')}</span>
                </>
              ) : (
                <>
                  <span className="whitespace-nowrap text-right tabular-nums font-semibold text-slate-900">{usd(m.amountUsd)}</span>
                  <span className="whitespace-nowrap text-right tabular-nums text-slate-800">{m.count}</span>
                </>
              )}
              <span className="whitespace-nowrap text-right tabular-nums text-slate-800">{m.pricePerM2Usd ? usd(m.pricePerM2Usd) : '—'}</span>
            </div>
          ))}
        </div>
        {rows.length > 0 && (
          <div className={`${grid} mt-2 border-t border-slate-200 pt-2 font-semibold text-slate-900`}>
            <span>Итого</span>
            <span />
            {hasSplit ? (
              <>
                <span className="whitespace-nowrap text-right tabular-nums">{usd(total.salesAmount)}</span>
                <span className="whitespace-nowrap px-2 text-right tabular-nums">{total.sales}</span>
                <span className="whitespace-nowrap text-right tabular-nums text-amber-700">{usd(total.compAmount)}</span>
                <span className="whitespace-nowrap px-2 text-right tabular-nums text-amber-700">{total.comp}</span>
              </>
            ) : (
              <>
                <span className="whitespace-nowrap text-right tabular-nums">{usd(total.amount)}</span>
                <span className="whitespace-nowrap px-2 text-right tabular-nums">{total.sales}</span>
              </>
            )}
            <span className="whitespace-nowrap text-right tabular-nums">{total.salesArea ? usd(total.salesAmount / total.salesArea) : '—'}</span>
          </div>
        )}
      </div>
    </div>
  );
}

// Context line for printed and exported lists: project name and the date of the data
const ListContext = createContext('');

const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function formatCell(v, fmt) {
  if (v == null || v === '') return '';
  if (fmt === 'usd') return usd(v);
  if (fmt === 'pct') return `${Math.round(Number(v) * 100)}%`;
  if (fmt === 'area') return `${(Math.round(Number(v) * 100) / 100).toLocaleString('ru-RU')} м²`;
  if (fmt === 'int') return String(Math.round(Number(v)));
  return String(v);
}

export function printList(spec, context) {
  const head = spec.columns.map((c) => `<th class="${c.fmt ? 'r' : ''}">${escapeHtml(c.title)}</th>`).join('');
  const body = spec.rows.map((r) => `<tr>${spec.columns.map((c, i) => `<td class="${c.fmt ? 'r' : ''}">${escapeHtml(formatCell(r[i], c.fmt))}</td>`).join('')}</tr>`).join('');
  const foot = spec.total
    ? `<tfoot><tr>${spec.columns.map((c, i) => `<td class="${c.fmt ? 'r' : ''}">${escapeHtml(i === 0 ? (spec.total[0] || 'Итого') : formatCell(spec.total[i], c.fmt))}</td>`).join('')}</tr></tfoot>`
    : '';
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(spec.title)}</title><style>
    @page { size: A4 ${spec.landscape ? 'landscape' : 'portrait'}; margin: 12mm 10mm; }
    body { font-family: Arial, sans-serif; color: #25384a; font-size: 10px; margin: 0; }
    h1 { font-size: 15px; color: #173c55; margin: 0 0 3px; }
    .sub { color: #5b6b7a; font-size: 9px; margin: 0 0 8px; }
    table { width: 100%; border-collapse: collapse; }
    thead { display: table-header-group; }
    th { background: #173c55; color: #fff; font-weight: bold; padding: 5px 4px; text-align: left; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    td { padding: 4px; border-bottom: 1px solid #dbe4ec; vertical-align: top; }
    tbody tr:nth-child(even) td { background: #f0f5fa; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    tfoot td { font-weight: bold; border-top: 1.5px solid #173c55; border-bottom: none; }
    tr { page-break-inside: avoid; }
    .r { text-align: right; white-space: nowrap; }
  </style></head><body><h1>${escapeHtml(spec.title)}</h1><p class="sub">${escapeHtml([context, spec.subtitle].filter(Boolean).join('. '))}</p>
  <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table></body></html>`;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  const done = () => setTimeout(() => frame.remove(), 1000);
  frame.contentWindow.onafterprint = done;
  setTimeout(() => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } finally {
      setTimeout(() => frame.remove(), 60000);
    }
  }, 50);
  return frame;
}

function ListActions({ spec }) {
  const context = useContext(ListContext);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toExcel = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await api.post('/reports/project-dashboard/list.xlsx', {
        title: spec.title,
        subtitle: [context, spec.subtitle].filter(Boolean).join('. '),
        landscape: !!spec.landscape,
        columns: spec.columns.map(({ title, fmt, width }) => ({ title, fmt, width })),
        rows: spec.rows,
        total: spec.total || null,
      }, { responseType: 'blob' });
      const blob = res instanceof Blob ? res : res?.data;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${spec.title.replace(/[\\/:*?"<>|]/g, ' ').trim()} ${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErr('Не удалось выгрузить');
    } finally {
      setBusy(false);
    }
  };
  const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
  return (
    <div className="flex shrink-0 items-center gap-2">
      {err && <span className="text-xs text-red-600">{err}</span>}
      <button type="button" onClick={toExcel} disabled={busy || !spec.rows.length} className={btn} aria-label="Выгрузить список в Excel">
        <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
        {busy ? 'Выгружаю…' : 'Excel'}
      </button>
      <button type="button" onClick={() => printList(spec, context)} disabled={!spec.rows.length} className={btn} aria-label="Печать списка">
        <Printer className="h-4 w-4 text-slate-600" />
        Печать
      </button>
    </div>
  );
}

const unitLabel = (r) => [r.block, r.unitNumber != null ? `кв. ${r.unitNumber}` : null].filter(Boolean).join(', ');

function ContractsModal({ open, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!open) return null;
  const { month, kind } = open;
  const all = month.contracts || [];
  const groups = [
    { key: 'sales', title: `Продажи · ${all.filter((c) => !c.isCompensation).length}`, rows: all.filter((c) => !c.isCompensation) },
    { key: 'compensation', title: `Жители снесённого дома · ${all.filter((c) => c.isCompensation).length}`, rows: all.filter((c) => c.isCompensation) },
  ].sort((a, b) => (a.key === kind ? -1 : b.key === kind ? 1 : 0)).filter((g) => g.rows.length);
  const unitText = (r) => unitLabel(r) || '—';
  const listRows = groups.flatMap((g) => g.rows);
  const spec = {
    title: `Договоры · ${monthLabel(month.month)}`,
    subtitle: 'Продажи и договоры с жителями снесённого старого дома',
    landscape: true,
    columns: [
      { title: 'Тип', width: 10 }, { title: 'Договор', width: 9 }, { title: 'Дата', width: 11 }, { title: 'Клиент', width: 32 },
      { title: 'Квартира', width: 15 }, { title: 'Площадь', fmt: 'area', width: 10 }, { title: 'Сумма', fmt: 'usd', width: 13 },
      { title: 'Цена за м²', fmt: 'usd', width: 11 }, { title: 'Оплата', width: 15 }, { title: 'Канал продаж', width: 16 },
    ],
    rows: listRows.map((r) => [r.isCompensation ? 'Жители' : 'Продажа', r.contractNumber || `#${r.dealId}`, dateLabel(r.dealDate), r.clientName || '', unitLabel(r), r.areaM2, r.priceUsd, r.pricePerM2Usd, PAY_TYPES[r.paymentType] || '', sourceLabel(r)]),
    total: ['Итого', null, null, null, null, listRows.reduce((a, r) => a + (r.areaM2 || 0), 0), listRows.reduce((a, r) => a + (r.priceUsd || 0), 0), null, null, null],
  };
  const th = 'px-3 py-2 text-left text-xs font-semibold text-slate-500';
  const thr = `${th} text-right`;
  const td = 'px-3 py-2 align-top';
  const tdr = `${td} whitespace-nowrap text-right tabular-nums`;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Договоры · {monthLabel(month.month)}</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Подписанные договоры по дате договора. Жители: квартиры жителям снесённого старого дома по договорам компенсации.
            </p>
          </div>
          <div className="flex shrink-0 items-start gap-2">
            <ListActions spec={spec} />
            <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100" aria-label="Закрыть">×</button>
          </div>
        </div>
        <div className="overflow-auto">
          {groups.map((g) => (
            <div key={g.key} className="pb-3">
              <div className={`sticky top-0 bg-white px-3 pt-3 text-sm font-bold ${g.key === 'compensation' ? 'text-amber-700' : 'text-slate-900'}`}>{g.title}</div>
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className={th}>Договор</th>
                    <th className={th}>Дата</th>
                    <th className={th}>Клиент</th>
                    <th className={th}>Квартира</th>
                    <th className={thr}>Площадь</th>
                    <th className={thr}>Сумма</th>
                    <th className={thr}>Цена за м²</th>
                    <th className={th}>Оплата</th>
                    <th className={th}>Канал продаж</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {g.rows.map((r) => (
                    <tr key={r.dealId}>
                      <td className={`${td} whitespace-nowrap`}>
                        <a href={`/deals?search=${encodeURIComponent(r.contractNumber || r.clientName || '')}`} className="text-emerald-700 hover:underline">{r.contractNumber || `#${r.dealId}`}</a>
                      </td>
                      <td className={`${td} whitespace-nowrap text-slate-700`}>{dateLabel(r.dealDate)}</td>
                      <td className={`${td} text-slate-900`}>{r.clientName || '—'}</td>
                      <td className={`${td} whitespace-nowrap text-slate-700`}>{unitText(r)}</td>
                      <td className={tdr}>{r.areaM2 ? `${r.areaM2.toLocaleString('ru-RU')} м²` : '—'}</td>
                      <td className={`${tdr} font-semibold text-slate-900`}>{usd(r.priceUsd)}</td>
                      <td className={tdr}>{r.pricePerM2Usd ? usd(r.pricePerM2Usd) : '—'}</td>
                      <td className={`${td} whitespace-nowrap text-slate-700`}>{PAY_TYPES[r.paymentType] || '—'}</td>
                      <td className={`${td} whitespace-nowrap text-slate-700`}>{sourceLabel(r)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 font-semibold text-slate-900">
                    <td className={td} colSpan={4}>Итого</td>
                    <td className={tdr}>{`${Math.round(g.rows.reduce((a, r) => a + (r.areaM2 || 0), 0) * 100) / 100} м²`}</td>
                    <td className={tdr}>{usd(g.rows.reduce((a, r) => a + (r.priceUsd || 0), 0))}</td>
                    <td className={tdr} colSpan={3} />
                  </tr>
                </tfoot>
              </table>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function devClass(n) {
  if (n < -0.5) return 'text-red-600';
  if (n > 0.5) return 'text-emerald-700';
  return 'text-slate-800';
}
const signedUsd = (n) => `${n > 0.5 ? '+' : ''}${usd(n)}`;

function PlanFactTable({ rows, onOpen }) {
  const total = rows.reduce((a, m) => ({ plan: a.plan + (m.planUsd || 0), fact: a.fact + (m.factUsd || 0) }), { plan: 0, fact: 0 });
  const grid = 'grid grid-cols-[64px_minmax(160px,1fr)_110px_110px_60px_170px] items-center gap-3';
  const pct = (f, p) => (p > 0 ? `${Math.round((f / p) * 100)}%` : '—');
  const max = Math.max(1, ...rows.map((m) => Math.max(m.planUsd || 0, m.factUsd || 0)));
  const w = (n) => `${Math.min(100, ((n || 0) / max) * 100)}%`;
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[760px] text-sm">
        <div className="mb-2 flex items-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-5 rounded-full bg-emerald-600" />Фактически</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-0.5 bg-slate-800" />План</span>
        </div>
        <div className={`${grid} border-b border-slate-200 pb-2 text-xs font-semibold text-slate-500`}>
          <span>Месяц</span>
          <span />
          <span className="text-right">По плану</span>
          <span className="text-right">Фактически</span>
          <span className="text-right">Выполн.</span>
          <span className="text-right">Отклонение</span>
        </div>
        <div className="divide-y divide-slate-100">
          {rows.map((m) => (
            <div key={m.month} className={`${grid} py-1.5`}>
              <span className="whitespace-nowrap text-slate-600">{monthLabel(m.month)}</span>
              <div className="relative h-3.5 rounded-full bg-slate-100" title={`План ${usd(m.planUsd)}, факт ${usd(m.factUsd)}`}>
                <div className="absolute inset-y-0 left-0 rounded-full bg-emerald-600" style={{ width: w(m.factUsd) }} />
                {m.planUsd > 0 && <div className="absolute -inset-y-0.5 w-0.5 rounded bg-slate-800" style={{ left: `calc(${w(m.planUsd)} - 1px)` }} />}
              </div>
              <span className="whitespace-nowrap text-right tabular-nums text-slate-800">{usd(m.planUsd)}</span>
              <span className="whitespace-nowrap text-right tabular-nums font-semibold text-slate-900">{usd(m.factUsd)}</span>
              <span className="whitespace-nowrap text-right tabular-nums text-slate-500">{pct(m.factUsd, m.planUsd)}</span>
              <span className="text-right">
                {m.shortfallCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => onOpen(m)}
                    className={`whitespace-nowrap rounded-lg px-2 py-0.5 text-right tabular-nums font-semibold underline decoration-dotted underline-offset-4 hover:bg-slate-100 ${devClass(m.deviationUsd)}`}
                    title="Показать клиентов, которые не оплатили по плану"
                  >
                    {signedUsd(m.deviationUsd)}
                    <span className="ml-2 text-xs font-normal text-slate-500 no-underline">{m.shortfallCount} кл.</span>
                  </button>
                ) : (
                  <span className={`whitespace-nowrap px-2 tabular-nums font-semibold ${devClass(m.deviationUsd)}`}>{signedUsd(m.deviationUsd)}</span>
                )}
              </span>
            </div>
          ))}
        </div>
        {rows.length > 0 && (
          <div className={`${grid} mt-1 border-t border-slate-200 pt-2 font-semibold text-slate-900`}>
            <span>Итого</span>
            <span />
            <span className="whitespace-nowrap text-right tabular-nums">{usd(total.plan)}</span>
            <span className="whitespace-nowrap text-right tabular-nums">{usd(total.fact)}</span>
            <span className="whitespace-nowrap text-right tabular-nums text-slate-500">{pct(total.fact, total.plan)}</span>
            <span className={`whitespace-nowrap px-2 text-right tabular-nums ${devClass(total.fact - total.plan)}`}>{signedUsd(total.fact - total.plan)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function ShortfallModal({ month, asOf, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!month) return null;
  const rows = month.shortfall || [];
  const unitText = (r) => [r.block, r.unitNumber != null ? `кв. ${r.unitNumber}` : null].filter(Boolean).join(', ') || '—';
  const sum = (f) => rows.reduce((a, r) => a + (r[f] || 0), 0);
  const spec = {
    title: `Не оплатили по плану · ${monthLabel(month.month)}`,
    subtitle: `${rows.length} клиентов, недоплата ${usd(month.shortfallUsd)}`,
    landscape: true,
    columns: [
      { title: 'Клиент', width: 32 }, { title: 'Договор', width: 9 }, { title: 'Квартира', width: 15 }, { title: 'Срок', width: 14 },
      { title: 'План', fmt: 'usd', width: 12 }, { title: 'Оплачено', fmt: 'usd', width: 12 }, { title: 'Недоплата', fmt: 'usd', width: 12 }, { title: 'Долг сегодня', fmt: 'usd', width: 13 }, { title: 'Канал продаж', width: 16 },
    ],
    rows: rows.map((r) => [r.clientName || '', r.contractNumber || `#${r.dealId}`, unitLabel(r), `${(r.dueDates || []).map(dateLabel).join(', ')}${r.notYetDue ? ' (срок ещё не наступил)' : ''}`, r.planUsd, r.factUsd, r.shortUsd, r.debtNowUsd > 0.5 ? r.debtNowUsd : 0, sourceLabel(r)]),
    total: ['Итого', null, null, null, sum('planUsd'), sum('factUsd'), sum('shortUsd'), null, null],
  };
  const th = 'px-3 py-2 text-left text-xs font-semibold text-slate-500';
  const thr = `${th} text-right`;
  const td = 'px-3 py-2 align-top';
  const tdr = `${td} whitespace-nowrap text-right tabular-nums`;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Не оплатили по плану · {monthLabel(month.month)}</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {rows.length} клиентов, недоплата {usd(month.shortfallUsd)}. План: платежи по графику и первый взнос со сроком в этом месяце.
              Оплачено: деньги, полученные в этом же месяце. Долг сегодня: всё, что должно было поступить до {dateLabel(asOf)}, минус всё оплаченное.
            </p>
          </div>
          <div className="flex shrink-0 items-start gap-2">
            <ListActions spec={spec} />
            <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100" aria-label="Закрыть">×</button>
          </div>
        </div>
        <div className="overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-slate-50">
              <tr>
                <th className={th}>Клиент</th>
                <th className={th}>Договор</th>
                <th className={th}>Квартира</th>
                <th className={th}>Срок</th>
                <th className={thr}>План</th>
                <th className={thr}>Оплачено</th>
                <th className={thr}>Недоплата</th>
                <th className={thr}>Долг сегодня</th>
                <th className={th}>Канал продаж</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.dealId}>
                  <td className={`${td} text-slate-900`}>{r.clientName || '—'}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    <a href={`/deals?search=${encodeURIComponent(r.contractNumber || r.clientName || '')}`} className="text-emerald-700 hover:underline">{r.contractNumber || `#${r.dealId}`}</a>
                  </td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{unitText(r)}</td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>
                    {(r.dueDates || []).map(dateLabel).join(', ')}
                    {r.notYetDue && <div className="text-xs text-amber-600">срок ещё не наступил</div>}
                  </td>
                  <td className={tdr}>{usd(r.planUsd)}</td>
                  <td className={tdr}>{usd(r.factUsd)}</td>
                  <td className={`${tdr} font-semibold text-red-600`}>{usd(r.shortUsd)}</td>
                  <td className={`${tdr} ${r.debtNowUsd > 0.5 ? 'text-red-600' : 'text-emerald-700'}`}>{r.debtNowUsd > 0.5 ? usd(r.debtNowUsd) : 'нет'}</td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{sourceLabel(r)}</td>
                </tr>
              ))}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-200 font-semibold text-slate-900">
                  <td className={td} colSpan={4}>Итого</td>
                  <td className={tdr}>{usd(sum('planUsd'))}</td>
                  <td className={tdr}>{usd(sum('factUsd'))}</td>
                  <td className={`${tdr} text-red-600`}>{usd(sum('shortUsd'))}</td>
                  <td className={tdr} colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}

const INTERVAL_LABEL = { 1: 'каждый месяц', 2: 'раз в 2 месяца', 3: 'раз в 3 мес. и реже' };
const pctText = (n) => (n == null ? '—' : `${Math.round(n)}%`);

function ForecastMonths({ rows }) {
  const total = rows.reduce((a, m) => ({ s: a.s + (m.scheduleUsd || 0), f: a.f + (m.forecastUsd || 0) }), { s: 0, f: 0 });
  const grid = 'grid grid-cols-[64px_minmax(160px,1fr)_110px_110px_60px_110px] items-center gap-3';
  const max = Math.max(1, ...rows.map((m) => Math.max(m.scheduleUsd || 0, m.forecastUsd || 0)));
  const w = (n) => `${Math.min(100, ((n || 0) / max) * 100)}%`;
  const pct = (f, s) => (s > 0 ? `${Math.round((f / s) * 100)}%` : '—');
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[720px] text-sm">
        <div className="mb-2 flex items-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-5 rounded-full bg-sky-600" />Прогноз</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-0.5 bg-slate-800" />По графику</span>
        </div>
        <div className={`${grid} border-b border-slate-200 pb-2 text-xs font-semibold text-slate-500`}>
          <span>Месяц</span>
          <span />
          <span className="text-right">По графику</span>
          <span className="text-right">Прогноз</span>
          <span className="text-right">Доля</span>
          <span className="text-right">Разница</span>
        </div>
        <div className="divide-y divide-slate-100">
          {rows.map((m) => (
            <div key={m.month} className={`${grid} py-1.5`}>
              <span className="whitespace-nowrap text-slate-600">{monthLabel(m.month)}</span>
              <div className="relative h-3.5 rounded-full bg-slate-100" title={`По графику ${usd(m.scheduleUsd)}, прогноз ${usd(m.forecastUsd)}`}>
                <div className="absolute inset-y-0 left-0 rounded-full bg-sky-600" style={{ width: w(m.forecastUsd) }} />
                {m.scheduleUsd > 0 && <div className="absolute -inset-y-0.5 w-0.5 rounded bg-slate-800" style={{ left: `calc(${w(m.scheduleUsd)} - 1px)` }} />}
              </div>
              <span className="whitespace-nowrap text-right tabular-nums text-slate-800">{usd(m.scheduleUsd)}</span>
              <span className="whitespace-nowrap text-right tabular-nums font-semibold text-slate-900">{usd(m.forecastUsd)}</span>
              <span className="whitespace-nowrap text-right tabular-nums text-slate-500">{pct(m.forecastUsd, m.scheduleUsd)}</span>
              <span className={`whitespace-nowrap text-right tabular-nums font-semibold ${devClass(m.forecastUsd - m.scheduleUsd)}`}>{signedUsd(m.forecastUsd - m.scheduleUsd)}</span>
            </div>
          ))}
        </div>
        {rows.length > 0 && (
          <div className={`${grid} mt-1 border-t border-slate-200 pt-2 font-semibold text-slate-900`}>
            <span>Итого</span>
            <span />
            <span className="whitespace-nowrap text-right tabular-nums">{usd(total.s)}</span>
            <span className="whitespace-nowrap text-right tabular-nums">{usd(total.f)}</span>
            <span className="whitespace-nowrap text-right tabular-nums text-slate-500">{pct(total.f, total.s)}</span>
            <span className={`whitespace-nowrap text-right tabular-nums ${devClass(total.f - total.s)}`}>{signedUsd(total.f - total.s)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function ForecastSegments({ segments, onOpen }) {
  const th = 'px-3 py-2 text-left text-xs font-semibold text-slate-500';
  const thr = `${th} text-right`;
  const tdr = 'px-3 py-2 whitespace-nowrap text-right tabular-nums';
  const sum = (f) => segments.reduce((a, s) => a + (s[f] || 0), 0);
  return (
    <div className="overflow-x-auto">
      <table className="min-w-[720px] w-full text-sm">
        <thead className="border-b border-slate-200">
          <tr>
            <th className={th}>Как платят</th>
            <th className={thr}>Клиентов</th>
            <th className={thr}>Оплатили от графика</th>
            <th className={thr}>Долг сегодня</th>
            <th className={thr}>По графику, 12 мес.</th>
            <th className={thr}>Прогноз</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {segments.map((s) => (
            <tr key={s.key}>
              <td className="px-3 py-2">
                <button
                  type="button"
                  onClick={() => onOpen(s)}
                  disabled={!s.count}
                  className="font-semibold text-emerald-700 underline decoration-dotted underline-offset-4 hover:text-emerald-800 disabled:text-slate-400 disabled:no-underline"
                  title="Показать клиентов этой группы"
                >
                  {s.label}
                </button>
              </td>
              <td className={tdr}>{s.count}</td>
              <td className={`${tdr} text-slate-600`}>{pctText(s.paidPercent)}</td>
              <td className={`${tdr} ${s.debtNowUsd > 0.5 ? 'text-red-600' : 'text-slate-500'}`}>{s.debtNowUsd > 0.5 ? usd(s.debtNowUsd) : 'нет'}</td>
              <td className={tdr}>{usd(s.scheduleUsd)}</td>
              <td className={`${tdr} font-semibold text-slate-900`}>{usd(s.forecastUsd)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-200 font-semibold text-slate-900">
            <td className="px-3 py-2">Итого</td>
            <td className={tdr}>{sum('count')}</td>
            <td className={tdr} />
            <td className={`${tdr} text-red-600`}>{usd(sum('debtNowUsd'))}</td>
            <td className={tdr}>{usd(sum('scheduleUsd'))}</td>
            <td className={tdr}>{usd(sum('forecastUsd'))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ForecastClientsModal({ segment, clients, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!segment) return null;
  const rows = (clients || []).filter((c) => c.segment === segment.key)
    .sort((a, b) => (b.scheduleUsd || 0) - (a.scheduleUsd || 0));
  const fsum = (f) => rows.reduce((a, r) => a + (r[f] || 0), 0);
  const spec = {
    title: `Прогноз: ${segment.label}`,
    subtitle: `${rows.length} клиентов. Прогноз поступлений на 12 месяцев`,
    landscape: true,
    columns: [
      { title: 'Клиент', width: 30 }, { title: 'Договор', width: 9 }, { title: 'Квартира', width: 14 }, { title: 'Оплатили', fmt: 'pct', width: 9 },
      { title: 'Как часто', width: 14 }, { title: 'Опоздание, дн.', fmt: 'int', width: 10 }, { title: 'Последний платёж', width: 12 },
      { title: 'Долг сегодня', fmt: 'usd', width: 12 }, { title: 'По графику', fmt: 'usd', width: 12 }, { title: 'Прогноз', fmt: 'usd', width: 12 }, { title: 'Доля графика', fmt: 'pct', width: 9 }, { title: 'Канал продаж', width: 16 },
    ],
    rows: rows.map((r) => [r.clientName || '', r.contractNumber || `#${r.dealId}`, unitLabel(r), r.paidPercent == null ? null : r.paidPercent / 100, INTERVAL_LABEL[r.intervalMonths] || '', r.avgDelayDays > 0 ? r.avgDelayDays : null, r.lastPaymentDate ? dateLabel(r.lastPaymentDate) : 'не было', r.debtNowUsd > 0.5 ? r.debtNowUsd : 0, r.scheduleUsd, r.forecastUsd, r.forecastPercent == null ? null : r.forecastPercent / 100, sourceLabel(r)]),
    total: ['Итого', null, null, null, null, null, null, fsum('debtNowUsd'), fsum('scheduleUsd'), fsum('forecastUsd'), null, null],
  };
  const unitText = (r) => [r.block, r.unitNumber != null ? `кв. ${r.unitNumber}` : null].filter(Boolean).join(', ') || '—';
  const th = 'px-3 py-2 text-left text-xs font-semibold text-slate-500';
  const thr = `${th} text-right`;
  const td = 'px-3 py-2 align-top';
  const tdr = `${td} whitespace-nowrap text-right tabular-nums`;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{segment.label} · {rows.length} клиентов</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Оплатили: какую долю наступивших платежей рассрочки клиент уже внёс. Как часто: обычный промежуток между месяцами с оплатой.
              Опоздание: на сколько дней в среднем позже срока. Прогноз: сколько ждём от клиента за 12 месяцев и какая это доля его графика.
            </p>
          </div>
          <div className="flex shrink-0 items-start gap-2">
            <ListActions spec={spec} />
            <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100" aria-label="Закрыть">×</button>
          </div>
        </div>
        <div className="overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-slate-50">
              <tr>
                <th className={th}>Клиент</th>
                <th className={th}>Договор</th>
                <th className={th}>Квартира</th>
                <th className={thr}>Оплатили</th>
                <th className={th}>Как часто</th>
                <th className={thr}>Опоздание</th>
                <th className={th}>Последний платёж</th>
                <th className={thr}>Долг сегодня</th>
                <th className={thr}>По графику</th>
                <th className={thr}>Прогноз</th>
                <th className={th}>Канал продаж</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.dealId}>
                  <td className={`${td} text-slate-900`}>{r.clientName || '—'}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    <a href={`/deals?search=${encodeURIComponent(r.contractNumber || r.clientName || '')}`} className="text-emerald-700 hover:underline">{r.contractNumber || `#${r.dealId}`}</a>
                  </td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{unitText(r)}</td>
                  <td className={tdr}>{pctText(r.paidPercent)}</td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{INTERVAL_LABEL[r.intervalMonths] || '—'}</td>
                  <td className={tdr}>{r.avgDelayDays > 0 ? `${Math.round(r.avgDelayDays)} дн.` : '—'}</td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{r.lastPaymentDate ? dateLabel(r.lastPaymentDate) : 'не было'}</td>
                  <td className={`${tdr} ${r.debtNowUsd > 0.5 ? 'text-red-600' : 'text-emerald-700'}`}>{r.debtNowUsd > 0.5 ? usd(r.debtNowUsd) : 'нет'}</td>
                  <td className={tdr}>{usd(r.scheduleUsd)}</td>
                  <td className={`${tdr} font-semibold text-slate-900`}>
                    {usd(r.forecastUsd)}
                    <div className="text-xs font-normal text-slate-500">{pctText(r.forecastPercent)}</div>
                  </td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{sourceLabel(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function OtherUnits({ title, unit, st }) {
  if (!st || !st.total) return null;
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
      <span className="font-semibold text-slate-800">{title}</span>
      <span>{st.total} {unit}, {Math.round(st.totalAreaM2 || 0)} м²</span>
      <span>продано {st.SOLD || 0}</span>
      <span>бронь {st.RESERVED || 0}</span>
      {st.BLOCKED ? <span>закрыто {st.BLOCKED}</span> : null}
      <span>свободно {st.AVAILABLE || 0}</span>
    </div>
  );
}

function CountTable({ title, data, labels, onOpen }) {
  const rows = Object.entries(data || {}).sort((a, b) => b[1] - a[1]);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-slate-200 text-xs text-slate-500">
          <th className="py-2 text-left font-medium">{title}</th>
          <th className="py-2 text-right font-medium">Договоров</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-b border-slate-100">
            <td className="py-2">{labels[k] || k}</td>
            <td className="py-2 text-right tabular-nums">
              {onOpen && v > 0 ? (
                <button
                  type="button"
                  onClick={() => onOpen(k)}
                  className="rounded-lg px-2 py-0.5 tabular-nums underline decoration-dotted underline-offset-4 hover:bg-slate-100"
                  title={`Показать список: ${labels[k] || k}`}
                >
                  {v}
                </button>
              ) : v}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function BuyersModal({ open, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!open) return null;
  const { title, rows } = open;
  const residents = rows.filter((r) => r.isCompensation).length;
  const reserved = rows.filter((r) => r.status === 'RESERVED').length;
  const sub = [
    `${rows.length} всего`,
    reserved ? `броней ${reserved}` : null,
    residents ? `жителей ${residents}` : null,
  ].filter(Boolean).join(' · ');
  const unitText = (r) => unitLabel(r) || '—';
  const spec = {
    title,
    subtitle: `${sub}. Подписанные договоры и брони`,
    landscape: true,
    columns: [
      { title: 'Клиент', width: 32 }, { title: 'Тип', width: 10 }, { title: 'Статус', width: 9 }, { title: 'Договор', width: 9 }, { title: 'Дата', width: 11 },
      { title: 'Квартира', width: 15 }, { title: 'Площадь', fmt: 'area', width: 10 }, { title: 'Сумма', fmt: 'usd', width: 13 }, { title: 'Оплата', width: 15 }, { title: 'Канал продаж', width: 16 },
    ],
    rows: rows.map((r) => [r.clientName || '', r.isCompensation ? 'Жители' : 'Продажа', r.status === 'RESERVED' ? 'Бронь' : 'Договор', r.contractNumber || '', dateLabel(r.dealDate), unitLabel(r), r.areaM2, r.priceUsd, PAY_TYPES[r.paymentType || 'UNSPECIFIED'] || '', sourceLabel(r)]),
    total: ['Итого', null, null, null, null, null, rows.reduce((a, r) => a + (r.areaM2 || 0), 0), rows.reduce((a, r) => a + (r.priceUsd || 0), 0), null, null],
  };
  const th = 'px-3 py-2 text-left text-xs font-semibold text-slate-500';
  const thr = `${th} text-right`;
  const td = 'px-3 py-2 align-top';
  const tdr = `${td} whitespace-nowrap text-right tabular-nums`;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{sub}. Подписанные договоры и брони.</p>
          </div>
          <div className="flex shrink-0 items-start gap-2">
            <ListActions spec={spec} />
            <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100" aria-label="Закрыть">×</button>
          </div>
        </div>
        <div className="overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-slate-50">
              <tr>
                <th className={th}>Клиент</th>
                <th className={th}>Договор</th>
                <th className={th}>Дата</th>
                <th className={th}>Квартира</th>
                <th className={thr}>Площадь</th>
                <th className={thr}>Сумма</th>
                <th className={th}>Оплата</th>
                <th className={th}>Канал продаж</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.dealId}>
                  <td className={`${td} text-slate-900`}>
                    {r.clientName || '—'}
                    {r.isCompensation && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Жители</span>}
                    {r.status === 'RESERVED' && <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">Бронь</span>}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    {r.contractNumber ? (
                      <a href={`/deals?search=${encodeURIComponent(r.contractNumber)}`} className="text-emerald-700 hover:underline">{r.contractNumber}</a>
                    ) : <span className="text-slate-400">—</span>}
                  </td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{dateLabel(r.dealDate)}</td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{unitText(r)}</td>
                  <td className={tdr}>{r.areaM2 ? `${r.areaM2.toLocaleString('ru-RU')} м²` : '—'}</td>
                  <td className={`${tdr} font-semibold text-slate-900`}>{usd(r.priceUsd)}</td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{PAY_TYPES[r.paymentType || 'UNSPECIFIED'] || '—'}</td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{sourceLabel(r)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 font-semibold text-slate-900">
                <td className={td} colSpan={4}>Итого</td>
                <td className={tdr}>{`${(Math.round(rows.reduce((a, r) => a + (r.areaM2 || 0), 0) * 100) / 100).toLocaleString('ru-RU')} м²`}</td>
                <td className={tdr}>{usd(rows.reduce((a, r) => a + (r.priceUsd || 0), 0))}</td>
                <td className={td} colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ProjectDashboardPage() {
  const [projectId, setProjectId] = useState(3);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [shortfallMonth, setShortfallMonth] = useState(null);
  const [forecastSegment, setForecastSegment] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [contractsOpen, setContractsOpen] = useState(null);
  const [buyersOpen, setBuyersOpen] = useState(null);

  const exportExcel = useCallback(async () => {
    setExporting(true);
    setError('');
    try {
      const res = await api.get('/reports/project-dashboard/export.xlsx', { params: { projectId }, responseType: 'blob' });
      const blob = res instanceof Blob ? res : res?.data;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const name = PROJECTS.find((p) => p.id === projectId)?.label || 'проект';
      a.href = url;
      a.download = `Дашборд ${name} ${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || 'Не удалось выгрузить Excel');
    } finally {
      setExporting(false);
    }
  }, [projectId]);

  const excelIcon = (
    <button
      type="button"
      onClick={exportExcel}
      disabled={exporting}
      title="Выгрузить в Excel для печати"
      aria-label="Выгрузить в Excel"
      className="shrink-0 rounded-lg border border-emerald-200 p-1.5 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
    >
      <FileSpreadsheet className="h-5 w-5" />
    </button>
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/reports/project-dashboard', { params: { projectId } });
      setData(res.data || res);
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || 'Не удалось загрузить дашборд');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  const k = data?.kpi;
  const listContext = data ? [data.project?.name, data.asOf ? `данные на ${dateLabel(data.asOf)}` : null].filter(Boolean).join(' · ') : '';

  return (
    <ListContext.Provider value={listContext}>
    <div className="p-6">
      <AnalyticsTabs />
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Дашборд проекта</h1>
          <p className="text-sm text-slate-500">
            {data ? `${data.project?.name} · данные на ${dateLabel(data.asOf)} · суммы в долларах США` : 'Живые данные CRM'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={projectId}
            onChange={(e) => setProjectId(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            {PROJECTS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <button
            type="button"
            onClick={load}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Обновить
          </button>
          <button
            type="button"
            onClick={exportExcel}
            disabled={exporting || !data}
            title="Выгрузить поступления и прогноз в Excel для печати"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" /> {exporting ? 'Готовлю Excel…' : 'Excel'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4" /> {error}
        </div>
      )}

      {!data && loading && <div className="text-sm text-slate-500">Загрузка…</div>}

      {k && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi title="Подписано договоров" value={k.signedCount} note={`на ${usd(k.contractsUsd)}`} />
            <Kpi title="Получено от покупателей" value={usd(k.receivedUsd)} note={`${k.receivedPercent}% от суммы договоров`} />
            <Kpi title="Просрочено клиентами" value={usd(k.overdueUsd)} note={`${k.overdueDeals} договоров, ${k.overduePayments} платежей`} danger />
            <Kpi title="Ждём за 30 дней" value={usd(k.next30Usd)} note={`${k.next30Payments} платежей до ${dateLabel(k.next30End)}`} />
          </div>

          <Card
            title="Продажи по месяцам"
            sub="Подписанные договоры по дате договора: на какую сумму и сколько штук. Продажи и квартиры жителям снесённого старого дома показаны отдельно, цена за м² считается только по продажам. Нажмите на число, чтобы увидеть договоры."
          >
            <SalesTable rows={data.salesByMonth || []} onOpen={setContractsOpen} />
          </Card>
          <ContractsModal open={contractsOpen} onClose={() => setContractsOpen(null)} />

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card title="Помещения по блокам" sub="Текущий статус квартир, парковки и коммерческого этажа">
              <div className="space-y-5">
                {(data.unitsByBlock || []).map((b) => {
                  const pct = (n) => `${((n || 0) / Math.max(1, b.total)) * 100}%`;
                  return (
                    <div key={b.block}>
                      <div className="text-sm font-semibold text-slate-800">{b.block}</div>
                      <div className="mt-1 text-xs font-semibold text-slate-600">Квартиры · {b.total}</div>
                      <div className="my-1.5 flex h-5 overflow-hidden rounded-md bg-slate-100">
                        <div className="bg-emerald-600" style={{ width: pct(b.SOLD) }} />
                        <div className="bg-amber-500" style={{ width: pct(b.RESERVED) }} />
                        <div className="bg-slate-400" style={{ width: pct(b.BLOCKED) }} />
                      </div>
                      <div className="flex flex-wrap gap-x-4 text-xs text-slate-500">
                        <span>продано {b.SOLD || 0}</span>
                        <span>бронь {b.RESERVED || 0}</span>
                        {b.BLOCKED ? <span>закрыто {b.BLOCKED}</span> : null}
                        <span>свободно {b.AVAILABLE || 0} ({Math.round(b.availableAreaM2 || 0)} м²)</span>
                      </div>
                      <div className="mt-2 space-y-1">
                        <OtherUnits title="Парковка" unit="мест" st={b.parking} />
                        <OtherUnits title="Коммерческий этаж (1 этаж)" unit="помещ." st={b.commercial} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
            <Card title="Как покупают" sub={data.buyers ? 'Подписанные договоры и брони. Нажмите на число, чтобы увидеть людей.' : 'Подписанные договоры и брони'}>
              <CountTable
                title="Оплата"
                data={data.paymentTypes}
                labels={PAY_TYPES}
                onOpen={data.buyers ? (k) => setBuyersOpen({
                  title: `Оплата: ${PAY_TYPES[k] || k}`,
                  rows: data.buyers.filter((b) => (b.paymentType || 'UNSPECIFIED') === k),
                }) : undefined}
              />
              <div className="h-4" />
              <CountTable
                title="Канал продаж"
                data={data.salesSources}
                labels={SOURCES}
                onOpen={data.buyers ? (k) => setBuyersOpen({
                  title: `Канал продаж: ${SOURCES[k] || k}`,
                  rows: data.buyers.filter((b) => (b.salesSource || 'UNSPECIFIED') === k),
                }) : undefined}
              />
            </Card>
            <BuyersModal open={buyersOpen} onClose={() => setBuyersOpen(null)} />
          </div>

          {data.paymentsPlanFact ? (
            <Card
              title="Поступления от покупателей по месяцам"
              action={excelIcon}
              sub="План: платежи по графикам и первый взнос в месяце договора. Факт: активные платежи по подписанным договорам, без аннулированных. Нажмите на отклонение, чтобы увидеть, кто не оплатил по плану."
            >
              <PlanFactTable rows={data.paymentsPlanFact} onOpen={setShortfallMonth} />
            </Card>
          ) : (
            <Card title="Поступления от покупателей по месяцам" sub="Активные платежи по подписанным договорам, без аннулированных">
              <Bars rows={(data.receivedByMonth || []).map((m) => ({
                key: m.month, label: monthLabel(m.month), value: m.amountUsd, text: usd(m.amountUsd),
              }))} />
            </Card>
          )}
          <ShortfallModal month={shortfallMonth} asOf={data.asOf} onClose={() => setShortfallMonth(null)} /> 

          <Card title="Сколько ещё получить по графикам" sub={`Неоплаченные платежи с ${dateLabel(data.asOf)}, всего ${usd(k.futureUsd)}. Просрочка сюда не входит.`}>
            <Bars color="bg-amber-500" rows={(data.futureByQuarter || []).map((q) => ({
              key: q.quarter, label: quarterLabel(q.quarter), value: q.amountUsd, text: usd(q.amountUsd),
            }))} />
          </Card>

          {data.paymentForecast && (
            <Card
              title="Прогноз поступлений на 12 месяцев"
              action={excelIcon}
              sub={`Сколько реально придёт по графикам, если каждый клиент будет платить так же, как платил до сих пор. Для клиента с тремя и более наступившими платежами берём его собственную долю оплаты, с одним или двумя — среднее между его долей и долей по всем клиентам (сейчас ${pctText(data.paymentForecast.portfolioPaidPercent)}), без истории — долю по всем клиентам. Деньги ставим в те месяцы, в которые клиент обычно платит. Уже накопленный долг ${usd(data.paymentForecast.totals?.debtNowUsd)} сюда не входит. Прогноз верен, только если все полученные деньги внесены в CRM.`}
            >
              <ForecastMonths rows={data.paymentForecast.months || []} />
              <div className="mt-5 text-sm font-semibold text-slate-800">Клиенты по тому, как они платят</div>
              <p className="mb-2 text-xs text-slate-500">Нажмите на группу, чтобы увидеть её клиентов.</p>
              <ForecastSegments segments={data.paymentForecast.segments || []} onOpen={setForecastSegment} />
            </Card>
          )}
          <ForecastClientsModal segment={forecastSegment} clients={data.paymentForecast?.clients} onClose={() => setForecastSegment(null)} />

          <p className="text-xs text-slate-500">
            Брони: {k.reservedCount} на {usd(k.reservedUsd)}. Отменено: {k.cancelledCount} на {usd(k.cancelledUsd)}.
            Просрочка считается по графикам платежей со сроком до вчерашнего дня, без отменённых графиков.
          </p>
        </div>
      )}
    </div>
    </ListContext.Provider>
  );
}

export default ProjectDashboardPage;

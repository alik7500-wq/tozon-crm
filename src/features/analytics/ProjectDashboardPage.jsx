import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { api } from '../../api/client';
import { AnalyticsTabs } from '../../components/AnalyticsTabs';

const PROJECTS = [
  { id: 3, label: 'TOZON PLAZA' },
  { id: 4, label: 'TOZON PLAZA-2' },
];

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const PAY_TYPES = { INSTALLMENT: 'Рассрочка', FULL: 'Полная оплата', PARTIAL_BARTER: 'Частично бартер', BARTER: 'Бартер', UNSPECIFIED: 'Не указан' };
const SOURCES = { DIRECT: 'Напрямую', MARKETER: 'Через маркетолога', UNSPECIFIED: 'Не указан' };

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

function Card({ title, sub, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-bold text-slate-900">{title}</h2>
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

function SalesTable({ rows }) {
  const max = Math.max(1, ...rows.map((m) => m.amountUsd || 0));
  const total = rows.reduce((a, m) => ({ amount: a.amount + (m.amountUsd || 0), count: a.count + (m.count || 0), area: a.area + (m.areaM2 || 0) }), { amount: 0, count: 0, area: 0 });
  const grid = 'grid grid-cols-[64px_minmax(80px,1fr)_130px_90px_110px] items-center gap-3';
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[560px] text-sm">
        <div className={`${grid} border-b border-slate-200 pb-2 text-xs font-semibold text-slate-500`}>
          <span>Месяц</span>
          <span />
          <span className="text-right">Сумма договоров</span>
          <span className="text-right">Договоров</span>
          <span className="text-right">Цена за м²</span>
        </div>
        <div className="space-y-2 pt-2">
          {rows.map((m) => (
            <div key={m.month} className={grid}>
              <span className="whitespace-nowrap text-slate-600">{monthLabel(m.month)}</span>
              <div className="h-3.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${((m.amountUsd || 0) / max) * 100}%` }} />
              </div>
              <span className="whitespace-nowrap text-right tabular-nums font-semibold text-slate-900">{usd(m.amountUsd)}</span>
              <span className="whitespace-nowrap text-right tabular-nums text-slate-800">{m.count}</span>
              <span className="whitespace-nowrap text-right tabular-nums text-slate-800">{m.pricePerM2Usd ? usd(m.pricePerM2Usd) : '—'}</span>
            </div>
          ))}
        </div>
        {rows.length > 0 && (
          <div className={`${grid} mt-2 border-t border-slate-200 pt-2 font-semibold text-slate-900`}>
            <span>Итого</span>
            <span />
            <span className="whitespace-nowrap text-right tabular-nums">{usd(total.amount)}</span>
            <span className="whitespace-nowrap text-right tabular-nums">{total.count}</span>
            <span className="whitespace-nowrap text-right tabular-nums">{total.area ? usd(total.amount / total.area) : '—'}</span>
          </div>
        )}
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

function CountTable({ title, data, labels }) {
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
            <td className="py-2 text-right tabular-nums">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ProjectDashboardPage() {
  const [projectId, setProjectId] = useState(3);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  return (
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

          <Card title="Продажи по месяцам" sub="Подписанные договоры по дате подписания: на какую сумму, сколько штук и средняя цена за м²">
            <SalesTable rows={data.salesByMonth || []} />
          </Card>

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
            <Card title="Как покупают" sub="Подписанные договоры и брони">
              <CountTable title="Оплата" data={data.paymentTypes} labels={PAY_TYPES} />
              <div className="h-4" />
              <CountTable title="Канал продажи" data={data.salesSources} labels={SOURCES} />
            </Card>
          </div>

          <Card title="Поступления от покупателей по месяцам" sub="Активные платежи по подписанным договорам, без аннулированных">
            <Bars rows={(data.receivedByMonth || []).map((m) => ({
              key: m.month, label: monthLabel(m.month), value: m.amountUsd, text: usd(m.amountUsd),
            }))} />
          </Card>

          <Card title="Сколько ещё получить по графикам" sub={`Неоплаченные платежи с ${dateLabel(data.asOf)}, всего ${usd(k.futureUsd)}. Просрочка сюда не входит.`}>
            <Bars color="bg-amber-500" rows={(data.futureByQuarter || []).map((q) => ({
              key: q.quarter, label: quarterLabel(q.quarter), value: q.amountUsd, text: usd(q.amountUsd),
            }))} />
          </Card>

          <p className="text-xs text-slate-500">
            Брони: {k.reservedCount} на {usd(k.reservedUsd)}. Отменено: {k.cancelledCount} на {usd(k.cancelledUsd)}.
            Просрочка считается по графикам платежей со сроком до вчерашнего дня, без отменённых графиков.
          </p>
        </div>
      )}
    </div>
  );
}

export default ProjectDashboardPage;

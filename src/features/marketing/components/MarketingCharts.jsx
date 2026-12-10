import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { formatShortDate } from '../utils/marketingFormatters';

export function MarketingCharts({ dailySeries = [], currency = 'USD' }) {
  if (!Array.isArray(dailySeries) || dailySeries.length === 0) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">Динамика расходов и лидов</h3>
          <div className="mt-6 flex h-52 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-500">
            Нет дневных данных за выбранный период для построения графика
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">Динамика стоимости лида (CPL)</h3>
          <div className="mt-6 flex h-52 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-500">
            Нет подтверждённых рекламных лидов за выбранный период
          </div>
        </div>
      </div>
    );
  }

  const chartData = dailySeries.map((d) => ({
    dateLabel: formatShortDate(d.date),
    spend: Number((d.spendMinor / 100).toFixed(2)),
    leads: d.platformLeads,
    cpl: d.cplMinor !== null && d.cplMinor !== undefined ? Number((d.cplMinor / 100).toFixed(2)) : null,
  }));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Динамика расходов и лидов</h3>
            <p className="text-xs text-slate-500">Расход ({currency}) и подтверждённые лиды по дням</p>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="dateLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip
                contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar yAxisId="left" dataKey="spend" name={`Расход (${currency})`} fill="#3154f5" radius={[6, 6, 0, 0]} maxBarSize={36} />
              <Line yAxisId="right" type="monotone" dataKey="leads" name="Лиды" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3.5 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Динамика стоимости лида (CPL)</h3>
            <p className="text-xs text-slate-500">Рассчитывается только при наличии лидов ({currency})</p>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="dateLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip
                formatter={(val) => (val === null ? '—' : `${val} ${currency}`)}
                contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
              />
              <Area
                type="monotone"
                dataKey="cpl"
                name={`CPL (${currency})`}
                stroke="#6366f1"
                fill="#eef2ff"
                strokeWidth={2.5}
                connectNulls={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

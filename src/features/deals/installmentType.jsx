import React from 'react';
import { AlertTriangle } from 'lucide-react';

// Installment schedule types offered in the deal wizard.
// ANNUITY is the existing method: equal payments on the remaining balance.
// HYBRID: share of the base payment in ordinary months, top-up every N-th month.
// INCREASING_BALANCE: built as an annuity; after a partial payment the shortfall is spread
// equally over the following months (done on the server when the payment is recorded).
export const INSTALLMENT_TYPE_OPTIONS = [
  { value: 'ANNUITY', label: 'Аннуитет', hint: 'Остаток делится на равные платежи' },
  { value: 'HYBRID', label: 'Гибрид', hint: 'В обычные месяцы часть платежа, раз в несколько месяцев доплата до полной суммы' },
  { value: 'INCREASING_BALANCE', label: 'С нарастающим остатком', hint: 'График строится как аннуитет. Если клиент внесёт за месяц меньше, недоплата делится поровну на следующие месяцы' },
];

export const CALCULATED_INSTALLMENT_TYPES = ['ANNUITY', 'HYBRID', 'INCREASING_BALANCE'];

export const HYBRID_DEFAULTS = { regularSharePercent: 40, topUpEveryMonths: 6 };

export const hybridSettingsError = (sharePercent, everyMonths) => {
  const share = Number(sharePercent), every = Number(everyMonths);
  if (!Number.isFinite(share) || share <= 0 || share >= 100 || Math.round(share * 100) !== share * 100) return 'Доля платежа в обычные месяцы должна быть больше 0% и меньше 100%';
  if (!Number.isInteger(every) || every < 2 || every > 60) return 'Доплата должна приходиться на каждый 2–60-й месяц';
  return '';
};

// Same rule as the server (tozon-backend src/modules/deals/installmentType.js), in cents:
// base = remaining / months; ordinary month = share·base; every N-th month = (N − (N−1)·share)·base;
// the last payment closes the balance so the total is exact.
export function buildHybridAmounts(remainingMinor, months, sharePercent, everyMonths) {
  const r = Number(remainingMinor), n = Number(months), s = Number(sharePercent) / 100, every = Number(everyMonths);
  const regular = Math.round((r * s) / n);
  const topUp = Math.round((r * (every - (every - 1) * s)) / n);
  const amounts = [];
  let sum = 0;
  for (let i = 1; i < n; i++) {
    const a = i % every === 0 ? topUp : regular;
    amounts.push(a);
    sum += a;
  }
  amounts.push(r - sum);
  return amounts;
}

export function HybridSettingsFields({ sharePercent, everyMonths, onShareChange, onEveryChange }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="block text-xs font-bold text-slate-700">
        Доля платежа в обычные месяцы, %
        <input type="number" min="1" max="99" step="1" aria-label="Доля платежа в обычные месяцы" value={sharePercent}
          onChange={(e) => onShareChange(e.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-blue-500" />
      </label>
      <label className="block text-xs font-bold text-slate-700">
        Доплата каждый … месяц
        <input type="number" min="2" max="60" step="1" aria-label="Доплата каждый месяц" value={everyMonths}
          onChange={(e) => onEveryChange(e.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-blue-500" />
      </label>
    </div>
  );
}

export const INSTALLMENT_TYPE_PENDING_TEXT = 'Расчёт этого типа рассрочки ещё настраивается. Чтобы оформить сделку сейчас, выберите другой тип.';

export const isInstallmentTypeCalculated = (type) => CALCULATED_INSTALLMENT_TYPES.includes(type);

export const installmentTypeLabel = (type) =>
  INSTALLMENT_TYPE_OPTIONS.find((o) => o.value === type)?.label || 'Аннуитет';

export function InstallmentTypeSelect({ value, onChange, disabled = false }) {
  const current = INSTALLMENT_TYPE_OPTIONS.find((o) => o.value === value) || INSTALLMENT_TYPE_OPTIONS[0];
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <label htmlFor="installment-type" className="block text-xs font-bold text-slate-700 mb-1">
        Тип рассрочки
      </label>
      <select
        id="installment-type"
        aria-label="Тип рассрочки"
        value={current.value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-blue-500"
      >
        {INSTALLMENT_TYPE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <span className="mt-1 block text-[11px] text-slate-500">{current.hint}</span>
    </div>
  );
}

export function InstallmentTypePendingNote({ type }) {
  return (
    <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
      <div>
        <strong className="block">«{installmentTypeLabel(type)}»: расчёт графика ещё настраивается</strong>
        <span>{INSTALLMENT_TYPE_PENDING_TEXT}</span>
      </div>
    </div>
  );
}

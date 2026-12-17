import React from 'react';
import { AlertTriangle } from 'lucide-react';

// Installment schedule types offered in the deal wizard.
// ANNUITY is the existing method: equal payments on the remaining balance.
// HYBRID and INCREASING_BALANCE are listed but not calculated yet.
export const INSTALLMENT_TYPE_OPTIONS = [
  { value: 'ANNUITY', label: 'Аннуитет', hint: 'Остаток делится на равные платежи' },
  { value: 'HYBRID', label: 'Гибрид', hint: 'Расчёт ещё настраивается' },
  { value: 'INCREASING_BALANCE', label: 'С нарастающим остатком', hint: 'Расчёт ещё настраивается' },
];

export const CALCULATED_INSTALLMENT_TYPES = ['ANNUITY'];

export const INSTALLMENT_TYPE_PENDING_TEXT = 'Расчёт этого типа рассрочки ещё настраивается. Чтобы оформить сделку сейчас, выберите «Аннуитет».';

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

import React, { useState } from 'react';
import { api } from '../../api/client';
import {
  InstallmentTypeSelect, HybridSettingsFields, HYBRID_DEFAULTS, hybridSettingsError, installmentTypeLabel,
} from './installmentType';

// Changes the installment type of an existing contract (admin only on the server).
// Months that already received money stay as they are; only unpaid months are recalculated,
// their dates and their total stay the same, so the contract price does not change.
// The «график изменён» SMS only goes to the confirmation queue; staff send it themselves.
export function InstallmentTypeChanger({ deal, blockedReason = '', onChanged }) {
  const currentType = deal?.installment_type || 'ANNUITY';
  const settings = deal?.installment_settings || {};
  const [type, setType] = useState(currentType);
  const [share, setShare] = useState(String(settings.regular_share_percent ?? HYBRID_DEFAULTS.regularSharePercent));
  const [every, setEvery] = useState(String(settings.top_up_every_months ?? HYBRID_DEFAULTS.topUpEveryMonths));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const hybridError = type === 'HYBRID' ? hybridSettingsError(share, every) : '';
  const sameAsNow = type === currentType && (type !== 'HYBRID'
    || (Number(share) === Number(settings.regular_share_percent) && Number(every) === Number(settings.top_up_every_months)));
  const disabled = busy || Boolean(blockedReason) || Boolean(hybridError) || sameAsNow;

  const submit = async () => {
    const ok = window.confirm(`Сменить тип рассрочки на «${installmentTypeLabel(type)}»?\n\nОплаченные месяцы останутся как есть. Неоплаченные месяцы будут пересчитаны, сумма договора не изменится. SMS клиенту о новом графике встанет в очередь и уйдёт только после подтверждения сотрудником.`);
    if (!ok) return;
    setBusy(true);
    setError('');
    try {
      const payload = { installment_type: type, expected_updated_at: deal.updated_at };
      if (type === 'HYBRID') payload.installment_settings = { regular_share_percent: Number(share), top_up_every_months: Number(every) };
      const res = await api.post(`/deals/${deal.id}/installment-type`, payload);
      onChanged?.(res.data?.deal || res.deal);
    } catch (err) {
      setError(err.message || 'Не удалось сменить тип рассрочки');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Смена типа рассрочки" className="mt-3 space-y-2 rounded-xl border border-blue-200 bg-blue-50/40 p-3">
      <p className="text-xs font-bold text-slate-800">Сейчас: {installmentTypeLabel(currentType)}</p>
      <InstallmentTypeSelect value={type} onChange={setType} disabled={busy} />
      {type === 'HYBRID' && (
        <HybridSettingsFields sharePercent={share} everyMonths={every} onShareChange={setShare} onEveryChange={setEvery} />
      )}
      <p className="text-[11px] text-slate-600">Оплаченные месяцы не меняются. Неоплаченные месяцы пересчитываются под новый тип, даты и сумма договора остаются прежними.</p>
      {(blockedReason || hybridError) && <p className="text-xs text-amber-800">{blockedReason || hybridError}</p>}
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      <button type="button" onClick={submit} disabled={disabled}
        className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300">
        {busy ? 'Пересчитываю…' : 'Сменить тип рассрочки'}
      </button>
    </section>
  );
}

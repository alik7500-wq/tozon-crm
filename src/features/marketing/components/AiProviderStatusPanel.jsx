import React, { useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  DollarSign,
  History,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { formatTimestampDushanbe } from '../utils/marketingFormatters';

export function AiProviderStatusPanel({ status, lastGenerationUsage = null, onUpdateLimits, savingLimits = false }) {
  const [showConfig, setShowConfig] = useState(false);
  const [dailyLimit, setDailyLimit] = useState(String(status?.usage?.dailyLimit ?? 10));
  const [testBudgetUsd, setTestBudgetUsd] = useState(String(status?.usage?.testBudgetUsd ?? 5));
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState(String(status?.usage?.monthlyBudgetUsd ?? 20));

  if (!status) return null;

  const usage = status.usage || {};
  const isLive = status.mode === 'live';

  const handleSave = async (e) => {
    e.preventDefault();
    await onUpdateLimits?.({
      dailyLimit: Number(dailyLimit),
      testBudgetUsd: Number(testBudgetUsd),
      monthlyBudgetUsd: Number(monthlyBudgetUsd),
    });
    setShowConfig(false);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Cpu className="h-4 w-4 text-indigo-600" />
          <span className="text-sm font-semibold text-slate-900">AI Provider и контроль расходов</span>
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${isLive ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
            Режим: {isLive ? 'Live (OpenAI)' : 'Mock (без платных вызовов)'}
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${status.liveReady ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
            {status.liveStatus}
          </span>
        </div>

        {status.canManageConfig && (
          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Лимиты AI (Admin)
          </button>
        )}
      </div>

      {usage.nearLimitWarning && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>Внимание: использование суточного лимита или бюджета AI приблизилось к порогу (≥ 80%).</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
        <StatBox label="Модель" value={status.model} sub={`OpenAI: ${status.configuredOpenAiModel}`} />
        <StatBox label="Суточный лимит" value={`${usage.dailyUsed ?? 0} / ${usage.dailyLimit ?? 10}`} sub={`Осталось: ${usage.dailyRemaining ?? 0}`} />
        <StatBox
          label="Месячные расходы"
          value={`$${Number(usage.monthlySpentUsd || 0).toFixed(4)}`}
          sub={`Лимит: $${Number(usage.activeBudgetCapUsd || 5).toFixed(2)} (мес. $${Number(usage.monthlyBudgetUsd || 20).toFixed(0)})`}
        />
        <StatBox
          label="Использовано токенов"
          value={`${((usage.totalInputTokens || 0) + (usage.totalOutputTokens || 0)).toLocaleString('ru-RU')}`}
          sub={`In: ${usage.totalInputTokens || 0} · Out: ${usage.totalOutputTokens || 0}`}
        />
        <StatBox
          label="Последняя генерация"
          value={lastGenerationUsage ? `$${Number(lastGenerationUsage.estimatedCostUsd || 0).toFixed(5)}` : '—'}
          sub={lastGenerationUsage ? `${(lastGenerationUsage.promptTokens || 0) + (lastGenerationUsage.completionTokens || 0)} ток.` : 'Нет данных'}
        />
        <StatBox
          label="Приватность API"
          value={status.storeDisabled ? 'store: false' : 'default'}
          sub="Zero-PII · без хранения"
        />
      </div>

      {showConfig && status.canManageConfig && (
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 rounded-xl border border-blue-200 bg-blue-50/40 p-3 text-xs sm:grid-cols-4">
          <div>
            <label className="block font-medium text-slate-700">Лимит в сутки</label>
            <input type="number" min="1" max="100" value={dailyLimit} onChange={(e) => setDailyLimit(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5" />
          </div>
          <div>
            <label className="block font-medium text-slate-700">Тест-бюджет ($)</label>
            <input type="number" min="1" step="0.5" value={testBudgetUsd} onChange={(e) => setTestBudgetUsd(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5" />
          </div>
          <div>
            <label className="block font-medium text-slate-700">Мес. бюджет ($)</label>
            <input type="number" min="1" step="1" value={monthlyBudgetUsd} onChange={(e) => setMonthlyBudgetUsd(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5" />
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" disabled={savingLimits} className="rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              Сохранить
            </button>
            <button type="button" onClick={() => setShowConfig(false)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-600">
              Отмена
            </button>
          </div>
        </form>
      )}

      {Array.isArray(usage.recentHistory) && usage.recentHistory.length > 0 && (
        <details className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs">
          <summary className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
            <History className="h-3.5 w-3.5 text-slate-500" />
            История генераций и расходов ({usage.recentHistory.length})
          </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="min-w-full text-left text-[11px]">
              <thead className="text-slate-500">
                <tr>
                  <th className="py-1 pr-3">Время</th>
                  <th className="py-1 pr-3">Провайдер / Модель</th>
                  <th className="py-1 pr-3">Статус</th>
                  <th className="py-1 pr-3 text-right">Токены (In/Out)</th>
                  <th className="py-1 text-right">Стоимость</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {usage.recentHistory.slice(0, 8).map((h) => (
                  <tr key={h.id}>
                    <td className="py-1 pr-3 text-slate-600">{formatTimestampDushanbe(h.createdAt)}</td>
                    <td className="py-1 pr-3 font-medium text-slate-800">{h.provider} · {h.model}</td>
                    <td className="py-1 pr-3">{h.status}{h.errorCode ? ` (${h.errorCode})` : ''}</td>
                    <td className="py-1 pr-3 text-right">{h.inputTokens} / {h.outputTokens}</td>
                    <td className="py-1 text-right font-semibold">${Number(h.actualCostUsd || 0).toFixed(5)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}

function StatBox({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
      <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-0.5 font-bold text-slate-900">{value}</div>
      {sub && <div className="mt-0.5 text-[10px] text-slate-500">{sub}</div>}
    </div>
  );
}

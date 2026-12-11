import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bot, Sparkles } from 'lucide-react';
import {
  exportStrategyMediaPlanExcel,
  fetchAiStatus,
  fetchStrategyCatalog,
  generateStrategy,
  listStrategies,
  transitionStrategyStatus,
  updateAiConfig,
  updateStrategy,
} from '../api/marketingApi';
import { AiTargetingResultTabs } from './AiTargetingResultTabs';
import { AiProviderStatusPanel } from './AiProviderStatusPanel';
import { formatMoneyMinor } from '../utils/marketingFormatters';

const PLACEMENT_OPTIONS = [
  { id: 'INSTAGRAM_FEED', label: 'Instagram Feed' },
  { id: 'INSTAGRAM_REELS', label: 'Instagram Reels' },
  { id: 'INSTAGRAM_STORIES', label: 'Instagram Stories' },
  { id: 'FACEBOOK_FEED', label: 'Facebook Feed' },
];

export function AiTargetingSection() {
  const [catalog, setCatalog] = useState(null);
  const [aiStatus, setAiStatus] = useState(null);
  const [savingLimits, setSavingLimits] = useState(false);
  const [history, setHistory] = useState([]);
  const [activeRecord, setActiveRecord] = useState(null);

  const [objective, setObjective] = useState('OUTCOME_LEADS');
  const [unitSelectionMode, setUnitSelectionMode] = useState('AVAILABLE');
  const [selectedUnitIds, setSelectedUnitIds] = useState([]);
  const [offer, setOffer] = useState('Квартиры в рассрочку до 24 месяцев от застройщика ТОЗОН');
  const [geography, setGeography] = useState('Худжанд и окрестности');
  const [country, setCountry] = useState('TJ');
  const [languages, setLanguages] = useState(['ru', 'tg']);
  const [budgetType, setBudgetType] = useState('DAILY');
  const [budgetUsd, setBudgetUsd] = useState('20');
  const [durationDays, setDurationDays] = useState('14');
  const [placements, setPlacements] = useState(['INSTAGRAM_FEED', 'INSTAGRAM_REELS', 'INSTAGRAM_STORIES', 'FACEBOOK_FEED']);
  const [managerWishes, setManagerWishes] = useState('');

  const [generating, setGenerating] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchAiStatus(3).then(setAiStatus).catch(() => {});
    fetchStrategyCatalog(3).then(setCatalog).catch(() => {});
    listStrategies(3).then((list) => {
      const arr = Array.isArray(list) ? list : [];
      setHistory(arr);
      if (arr.length > 0) setActiveRecord(arr[0]);
    }).catch(() => {});
  }, []);

  const toggleItem = (list, setter, val) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError(null);
    const budgetMinor = Math.round(Number(budgetUsd) * 100);
    const days = Number(durationDays);
    if (!Number.isFinite(budgetMinor) || budgetMinor < 100) {
      setError('Укажите корректный бюджет (минимум $1.00).');
      return;
    }
    if (!Number.isInteger(days) || days < 1 || days > 180) {
      setError('Укажите длительность от 1 до 180 дней.');
      return;
    }
    if (languages.length === 0) {
      setError('Выберите хотя бы один язык рекламных материалов.');
      return;
    }

    setGenerating(true);
    try {
      const created = await generateStrategy({
        projectId: 3,
        objective,
        unitSelectionMode,
        selectedUnitIds: unitSelectionMode === 'CUSTOM' ? selectedUnitIds : [],
        offer,
        geography,
        countries: [country],
        languages,
        budgetType,
        budgetAmountMinor: budgetMinor,
        durationDays: days,
        placements,
        managerWishes,
      });
      setActiveRecord(created);
      setHistory((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
      fetchAiStatus(3).then(setAiStatus).catch(() => {});
    } catch (err) {
      setError(err?.response?.data?.error?.message || err?.message || 'Ошибка генерации стратегии');
      fetchAiStatus(3).then(setAiStatus).catch(() => {});
    } finally {
      setGenerating(false);
    }
  };

  const handleUpdateLimits = async (payload) => {
    setSavingLimits(true);
    setError(null);
    try {
      const updated = await updateAiConfig(payload);
      setAiStatus(updated);
    } catch (err) {
      setError(err?.response?.data?.error?.message || err?.message || 'Ошибка сохранения лимитов AI');
    } finally {
      setSavingLimits(false);
    }
  };

  const handleSaveEdit = async (id, payload) => {
    setBusyAction(true);
    setError(null);
    try {
      const updated = await updateStrategy(id, payload);
      setActiveRecord(updated);
      setHistory((prev) => prev.map((x) => (x.id === id ? updated : x)));
    } catch (err) {
      setError(err?.response?.data?.error?.message || err?.message || 'Ошибка сохранения');
    } finally {
      setBusyAction(false);
    }
  };

  const handleTransitionStatus = async (id, status) => {
    setBusyAction(true);
    setError(null);
    try {
      const updated = await transitionStrategyStatus(id, { status });
      setActiveRecord(updated);
      setHistory((prev) => prev.map((x) => (x.id === id ? updated : x)));
    } catch (err) {
      setError(err?.response?.data?.error?.message || err?.message || 'Ошибка смены статуса');
    } finally {
      setBusyAction(false);
    }
  };

  const handleExportMediaPlan = async (rec) => {
    try {
      await exportStrategyMediaPlanExcel(rec.id, rec.version);
    } catch (err) {
      setError(err?.message || 'Ошибка экспорта медиаплана');
    }
  };

  return (
    <div className="space-y-5">
      {/* AI Provider Status & Cost Control Panel (M03.1) */}
      <AiProviderStatusPanel
        status={aiStatus}
        lastGenerationUsage={activeRecord?.tokenUsage || null}
        onUpdateLimits={handleUpdateLimits}
        savingLimits={savingLimits}
      />

      {/* Transparency Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950 print:hidden">
        <Bot className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
        <div>
          <p className="font-semibold">TOZON AI Targeting Assistant (M03 · Режим MockAIProvider)</p>
          <p className="mt-0.5 text-indigo-800">
            Стратегия строится на достоверных коммерческих данных каталога CRM без выдуманных цен и скидок.
            Утверждение стратегии НЕ запускает рекламу в Meta Ads автоматически; прогнозы являются гипотезами.
          </p>
        </div>
      </div>

      {/* Strategy Builder Form */}
      <form onSubmit={handleGenerate} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Конструктор рекламной стратегии — ЖК TOZON PLAZA</h2>
          {catalog?.stats && (
            <span className="text-xs text-slate-500">
              Свободно: <strong>{catalog.stats.availableUnits}</strong> · Со скидкой: <strong>{catalog.stats.discountedUnits}</strong> · Низкий темп: <strong>{catalog.stats.slowMovingUnits}</strong>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="ai-objective" className="block text-xs font-medium text-slate-700">Цель рекламы</label>
            <select
              id="ai-objective"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="OUTCOME_LEADS">Заявки (Лиды / Instant Forms)</option>
              <option value="OUTCOME_TRAFFIC">Трафик</option>
              <option value="OUTCOME_AWARENESS">Охват и узнаваемость</option>
            </select>
          </div>

          <div>
            <label htmlFor="ai-units-mode" className="block text-xs font-medium text-slate-700">Выбор квартир CRM</label>
            <select
              id="ai-units-mode"
              value={unitSelectionMode}
              onChange={(e) => setUnitSelectionMode(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="AVAILABLE">Все доступные квартиры</option>
              <option value="DISCOUNTED">Квартиры с подтверждёнными скидками</option>
              <option value="SLOW_MOVING">Квартиры с низким темпом продаж</option>
              <option value="CUSTOM">Выбрать конкретные квартиры</option>
            </select>
          </div>

          <div>
            <label htmlFor="ai-country" className="block text-xs font-medium text-slate-700">Страна показа (проверка Housing)</label>
            <select
              id="ai-country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="TJ">Таджикистан (TJ)</option>
              <option value="UZ">Узбекистан (UZ)</option>
              <option value="KZ">Казахстан (KZ)</option>
              <option value="US">США (US — обязательна категория HOUSING)</option>
              <option value="DE">Германия / ЕС (DE — обязательна категория HOUSING)</option>
            </select>
          </div>
        </div>

        {unitSelectionMode === 'CUSTOM' && catalog?.units && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-medium text-slate-700">Выберите квартиры ЖК TOZON PLAZA:</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {catalog.units.filter((u) => u.status === 'FREE').map((u) => (
                <label key={u.id} className="flex items-center gap-2 rounded-lg bg-white p-2 text-xs">
                  <input
                    type="checkbox"
                    checked={selectedUnitIds.includes(u.id)}
                    onChange={() => toggleItem(selectedUnitIds, setSelectedUnitIds, u.id)}
                  />
                  <span>
                    <strong>{u.unitNumber}</strong> ({u.rooms}к, {(u.areaM2x100 / 100).toFixed(1)} м²) · {formatMoneyMinor(u.totalPriceMinor, 'USD')}
                    {u.discountMinor > 0 ? ` · скидка -${formatMoneyMinor(u.discountMinor, 'USD')}` : ''}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="ai-offer" className="block text-xs font-medium text-slate-700">Рекламное предложение</label>
            <input
              id="ai-offer"
              type="text"
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="ai-geo" className="block text-xs font-medium text-slate-700">География показа</label>
            <input
              id="ai-geo"
              type="text"
              value={geography}
              onChange={(e) => setGeography(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div>
            <label htmlFor="ai-budget-type" className="block text-xs font-medium text-slate-700">Тип бюджета</label>
            <select
              id="ai-budget-type"
              value={budgetType}
              onChange={(e) => setBudgetType(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="DAILY">Дневной (USD/день)</option>
              <option value="TOTAL">Общий (USD за период)</option>
            </select>
          </div>
          <div>
            <label htmlFor="ai-budget-amount" className="block text-xs font-medium text-slate-700">Бюджет (USD)</label>
            <input
              id="ai-budget-amount"
              type="number"
              min="1"
              step="1"
              value={budgetUsd}
              onChange={(e) => setBudgetUsd(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="ai-duration" className="block text-xs font-medium text-slate-700">Длительность (дней)</label>
            <input
              id="ai-duration"
              type="number"
              min="1"
              max="180"
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <span className="block text-xs font-medium text-slate-700">Языки креативов</span>
            <div className="mt-2 flex gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={languages.includes('ru')} onChange={() => toggleItem(languages, setLanguages, 'ru')} />
                Русский
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={languages.includes('tg')} onChange={() => toggleItem(languages, setLanguages, 'tg')} />
                Тоҷикӣ
              </label>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <span className="block text-xs font-medium text-slate-700">Каналы размещения</span>
            <div className="mt-2 flex flex-wrap gap-3 text-xs">
              {PLACEMENT_OPTIONS.map((p) => (
                <label key={p.id} className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={placements.includes(p.id)} onChange={() => toggleItem(placements, setPlacements, p.id)} />
                  {p.label}
                </label>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="ai-wishes" className="block text-xs font-medium text-slate-700">Дополнительные пожелания руководителя (без PII)</label>
            <input
              id="ai-wishes"
              type="text"
              value={managerWishes}
              onChange={(e) => setManagerWishes(e.target.value)}
              placeholder="Например: акцент на семейные 2к и 3к планировки"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {generating ? 'Генерация стратегии...' : 'Сгенерировать стратегию'}
          </button>
        </div>
      </form>

      {/* Results & 9 Tabs */}
      <AiTargetingResultTabs
        record={activeRecord}
        history={history}
        busyAction={busyAction}
        onSelectFromHistory={(item) => setActiveRecord(item)}
        onSaveEdit={handleSaveEdit}
        onTransitionStatus={handleTransitionStatus}
        onExportMediaPlan={handleExportMediaPlan}
      />
    </div>
  );
}

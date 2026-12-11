import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import { AiTargetingSection } from '../components/AiTargetingSection';
import * as marketingApi from '../api/marketingApi';

vi.mock('../api/marketingApi', () => ({
  fetchAiStatus: vi.fn(),
  updateAiConfig: vi.fn(),
  fetchStrategyCatalog: vi.fn(),
  listStrategies: vi.fn(),
  generateStrategy: vi.fn(),
  updateStrategy: vi.fn(),
  transitionStrategyStatus: vi.fn(),
  exportStrategyMediaPlanExcel: vi.fn(),
}));

const GENERATED_RECORD = {
  id: 'strat-12345678',
  projectId: 3,
  projectName: 'ЖК TOZON PLAZA',
  title: 'ЖК TOZON PLAZA · Худжанд и окрестности · $20/день (14 дн.)',
  status: 'GENERATED',
  version: 1,
  isMockAi: true,
  aiProvider: 'MOCK_AI_PROVIDER',
  createdByName: 'Директор ТОЗОН',
  createdAt: '2026-12-11T03:30:00.000Z',
  managerNotes: '',
  policyReport: {
    housingCategoryRequired: false,
    policyMetadata: { source: 'https://developers.facebook.com/docs/marketing-api/special-ad-categories/', checkedAt: '2026-12-11' },
    warnings: [{ code: 'LEAD_FORM_PRIVACY_POLICY_REQUIRED', message: 'Обязательна Политика конфиденциальности' }],
  },
  strategy: {
    productAnalysis: { verifiedFacts: ['Объект: ЖК TOZON PLAZA (Худжанд), 3 кв.'] },
    buyerPersonas: [{ name: 'Семьи', need: '2–3к в рассрочку' }],
    recommendedGeography: { primaryLocation: 'Худжанд и окрестности', radiusKm: 20, countries: ['TJ'] },
    audienceSettings: { ageRange: '25–55', gender: 'Все', interests: ['Недвижимость'] },
    campaignStructure: { campaignName: 'TOZON PLAZA Leads', adSets: [{ name: 'AdSet 1', audienceFocus: 'Худжанд', budgetSharePct: 100, placements: ['INSTAGRAM_FEED'] }] },
    mediaPlan: {
      currency: 'USD', dailyBudgetMinor: 2000, totalBudgetMinor: 28000, durationDays: 14,
      rows: [{ phase: 'Фаза 1', adSetName: 'AdSet 1', sharePct: 100, dailyBudgetMinor: 2000, totalBudgetMinor: 28000 }],
    },
    creativeConcepts: [
      { id: 'c1', title: 'Рассрочка', angle: 'До 24 мес.', visualHook: 'Фасад' },
      { id: 'c2', title: 'Планировки', angle: '62.5 м²', visualHook: '2D-план' },
      { id: 'c3', title: 'Локация', angle: 'Худжанд', visualHook: 'Видео' },
    ],
    adCopies: [
      { language: 'ru', headline: 'TOZON PLAZA — рассрочка', primaryText: 'Текст RU', cta: 'Получить прайс' },
      { language: 'tg', headline: 'TOZON PLAZA — пардохти қисмӣ', primaryText: 'Матни TG', cta: 'Гирифтани нархнома' },
    ],
    videoScripts: [{ language: 'ru', title: 'Reels 25 сек', durationSec: 25, hook: 'Хук', body: 'Тело', offerCallout: 'Оффер', cta: 'CTA' }],
    leadForm: { formName: 'Форма TOZON PLAZA', introTitle: 'Прайс', introBody: 'Рассрочка', fields: ['Имя', 'Телефон'], qualifyingQuestions: ['Комнаты?'] },
    leadHandlingPlan: { slaFirstResponseMinutes: 15 },
    forecastScenarios: {
      disclaimer: 'Прогнозные сценарии являются гипотезами',
      pessimistic: { label: 'Пессимистичный', estimatedImpressions: 50000, estimatedLinkClicks: 500, estimatedLeads: 25, estimatedCplMinor: 1120, assumptions: 'A' },
      base: { label: 'Базовый', estimatedImpressions: 70000, estimatedLinkClicks: 1050, estimatedLeads: 84, estimatedCplMinor: 333, assumptions: 'B' },
      optimistic: { label: 'Оптимистичный', estimatedImpressions: 87500, estimatedLinkClicks: 1750, estimatedLeads: 192, estimatedCplMinor: 146, assumptions: 'C' },
    },
    manualLaunchGuide: ['Шаг 1: Откройте Ads Manager'],
  },
};

describe('AiTargetingSection (M03 Strategy Builder & 9 Result Tabs)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    marketingApi.fetchAiStatus.mockResolvedValue({
      providerId: 'MOCK_AI_PROVIDER',
      mode: 'mock',
      model: 'mock-deterministic-v1',
      configuredOpenAiModel: 'gpt-4.1-mini',
      liveEnabled: false,
      liveReady: false,
      liveStatus: 'AI_LIVE_BLOCKED',
      storeDisabled: true,
      canManageConfig: true,
      usage: {
        dailyUsed: 2,
        dailyLimit: 10,
        dailyRemaining: 8,
        monthlySpentUsd: 0,
        testBudgetUsd: 5,
        monthlyBudgetUsd: 20,
        activeBudgetCapUsd: 5,
        nearLimitWarning: false,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        recentHistory: [],
      },
    });
    marketingApi.fetchStrategyCatalog.mockResolvedValue({
      project: { id: 3, name: 'ЖК TOZON PLAZA' },
      stats: { availableUnits: 3, discountedUnits: 2, slowMovingUnits: 2 },
      units: [],
    });
    marketingApi.listStrategies.mockResolvedValue([]);
    marketingApi.generateStrategy.mockResolvedValue(GENERATED_RECORD);
    marketingApi.transitionStrategyStatus.mockResolvedValue({ ...GENERATED_RECORD, status: 'APPROVED', version: 2 });
    marketingApi.exportStrategyMediaPlanExcel.mockResolvedValue();
  });
  afterEach(() => {
    cleanup();
  });

  it('generates Khujand $20/day x 14d strategy, switches across 9 tabs, approves, and exports Excel', async () => {
    render(<AiTargetingSection />);

    fireEvent.click(screen.getByRole('button', { name: /Сгенерировать стратегию/i }));

    await waitFor(() => {
      expect(marketingApi.generateStrategy).toHaveBeenCalledWith(expect.objectContaining({
        projectId: 3,
        geography: 'Худжанд и окрестности',
        budgetAmountMinor: 2000,
        durationDays: 14,
        languages: ['ru', 'tg'],
      }));
    });

    await waitFor(() => {
      expect(screen.getByText(/MockAIProvider \(не реальный OpenAI\)/)).toBeDefined();
    });

    // All 9 result sub-tabs rendered
    expect(screen.getAllByRole('tab')).toHaveLength(9);

    // Check bilingual ad copies tab
    fireEvent.click(screen.getByRole('tab', { name: /Рекламные тексты/i }));
    expect(screen.getByText(/TOZON PLAZA — пардохти қисмӣ/)).toBeDefined();

    // Check forecast hypothesis disclaimer
    fireEvent.click(screen.getByRole('tab', { name: /Прогноз и KPI/i }));
    expect(screen.getByText(/Прогнозные сценарии являются гипотезами/)).toBeDefined();

    // Approve & export Excel
    fireEvent.click(screen.getByRole('button', { name: /Утвердить/i }));
    await waitFor(() => {
      expect(marketingApi.transitionStrategyStatus).toHaveBeenCalledWith('strat-12345678', { status: 'APPROVED' });
    });

    fireEvent.click(screen.getByRole('button', { name: /Медиаплан Excel/i }));
    await waitFor(() => {
      expect(marketingApi.exportStrategyMediaPlanExcel).toHaveBeenCalled();
    });
  });
});

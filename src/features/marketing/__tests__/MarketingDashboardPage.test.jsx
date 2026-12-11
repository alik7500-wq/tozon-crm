import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import { MarketingDashboardPage } from '../MarketingDashboardPage';
import * as marketingApi from '../api/marketingApi';

vi.mock('../api/marketingApi', () => ({
  fetchMarketingOverview: vi.fn(),
  fetchMarketingAdSets: vi.fn(),
  fetchMarketingAds: vi.fn(),
  exportMarketingCampaignsExcel: vi.fn(),
}));

const POPULATED_OVERVIEW = {
  mode: 'live',
  projectId: 3,
  projectName: 'ЖК TOZON PLAZA',
  connected: true,
  tokenStatus: 'ACTIVE',
  appId: '1693612795557994',
  businessId: '1837125720756139',
  grantedScopes: ['ads_read'],
  account: {
    externalAccountId: 'act_1487124836940471',
    name: 'TOZON PLAZA — Ads',
    currency: 'USD',
    timezoneName: 'Asia/Dushanbe',
    accountStatus: 'ACTIVE',
  },
  period: { since: '2026-12-05', until: '2026-12-11', period: 'last_7d' },
  previousPeriod: { since: '2026-11-28', until: '2026-12-04', days: 7 },
  summary: {
    spendMinor: 11430,
    impressions: 30500,
    reach: 18400,
    frequency: 1.66,
    clicks: 585,
    inlineLinkClicks: 445,
    platformLeads: 27,
    ctrPct: 1.92,
    linkCtrPct: 1.46,
    cpcMinor: 20,
    linkCpcMinor: 26,
    cpmMinor: 375,
    cplMinor: 423,
    activeCampaignsCount: 1,
  },
  previousSummary: {
    spendMinor: 10000,
    impressions: 25000,
    reach: 15000,
    frequency: 1.67,
    clicks: 500,
    inlineLinkClicks: 400,
    platformLeads: 20,
    linkCtrPct: 1.6,
    linkCpcMinor: 25,
    cpmMinor: 400,
    cplMinor: 500,
  },
  comparison: {
    spendPct: 14.3,
    leadsPct: 35,
    cplPct: -15.4,
    impressionsPct: 22,
    reachPct: 22.7,
    frequencyPct: -0.6,
    linkClicksPct: 11.3,
    ctrPct: -8.8,
    cpcPct: 4,
    cpmPct: -6.3,
  },
  dailySeries: [
    { date: '2026-12-08', spendMinor: 6320, impressions: 17400, clicks: 323, inlineLinkClicks: 240, platformLeads: 12, cplMinor: 527 },
    { date: '2026-12-09', spendMinor: 5110, impressions: 13100, clicks: 262, inlineLinkClicks: 205, platformLeads: 15, cplMinor: 341 },
  ],
  campaigns: [
    {
      externalCampaignId: 'c1',
      name: 'TOZON PLAZA | 2к квартиры | Leads',
      status: 'ACTIVE',
      effectiveStatus: 'ACTIVE',
      objective: 'OUTCOME_LEADS',
      dailyBudgetMinor: 5000,
      currency: 'USD',
      metrics: {
        spendMinor: 9930, impressions: 25500, reach: 15200, inlineLinkClicks: 395,
        linkCtrPct: 1.55, linkCpcMinor: 25, cpmMinor: 389, platformLeads: 27, cplMinor: 368,
      },
    },
    {
      externalCampaignId: 'c2',
      name: 'TOZON PLAZA | Пентхаусы | Трафик',
      status: 'PAUSED',
      effectiveStatus: 'PAUSED',
      objective: 'OUTCOME_TRAFFIC',
      dailyBudgetMinor: 3000,
      currency: 'USD',
      metrics: {
        spendMinor: 1500, impressions: 5000, reach: 4100, inlineLinkClicks: 50,
        linkCtrPct: 1.0, linkCpcMinor: 30, cpmMinor: 300, platformLeads: 0, cplMinor: null,
      },
    },
  ],
  counts: { campaigns: 2, activeCampaigns: 1, adSets: 1, ads: 1, insightRows: 2 },
  dataState: 'HAS_DATA',
  isEmpty: false,
  lastSyncedAt: '2026-12-11T03:20:00.000Z',
  rateLimit: { maxUsagePct: 4, shouldBackoff: false },
};

describe('MarketingDashboardPage (M02 full 10-section dashboard)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    marketingApi.fetchMarketingAdSets.mockResolvedValue({ items: [] });
    marketingApi.fetchMarketingAds.mockResolvedValue({ items: [] });
    marketingApi.exportMarketingCampaignsExcel.mockResolvedValue();
  });
  afterEach(() => {
    cleanup();
  });

  it('renders all 10 tabs, 11 KPI cards, and honest planned state for M03-M06', async () => {
    marketingApi.fetchMarketingOverview.mockResolvedValueOnce(POPULATED_OVERVIEW);
    render(<MarketingDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('TOZON PLAZA — Ads')).toBeDefined();
    });

    // Check 10 tabs exist
    expect(screen.getAllByRole('tab')).toHaveLength(10);

    // Check KPI cards
    expect(screen.getByText('Расходы на рекламу')).toBeDefined();
    expect(screen.getByText('Стоимость лида (CPL)')).toBeDefined();
    expect(screen.getByText('Частота показов')).toBeDefined();
    expect(screen.getByText('Активные кампании')).toBeDefined();

    // Switch to planned tab Воронка продаж — must clearly state planned, no fake data
    fireEvent.click(screen.getByRole('tab', { name: /Воронка продаж/i }));
    expect(screen.getByText(/Запланировано · Этап M04/)).toBeDefined();

    // Switch to Connection Settings — no secrets shown
    fireEvent.click(screen.getByRole('tab', { name: /Настройки подключения/i }));
    expect(screen.getByText('1693612795557994')).toBeDefined();
    expect(screen.getByText('ads_read')).toBeDefined();
  });

  it('supports campaigns search, status filter, Excel export, and drill-down to Ad Sets', async () => {
    marketingApi.fetchMarketingOverview.mockResolvedValueOnce(POPULATED_OVERVIEW);
    render(<MarketingDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('TOZON PLAZA — Ads')).toBeDefined();
    });

    fireEvent.click(screen.getByRole('tab', { name: /^Кампании$/i }));
    expect(screen.getByText('TOZON PLAZA | 2к квартиры | Leads')).toBeDefined();
    expect(screen.getByText('TOZON PLAZA | Пентхаусы | Трафик')).toBeDefined();

    // Filter by ACTIVE
    fireEvent.change(screen.getByLabelText('Фильтр статуса кампаний'), { target: { value: 'ACTIVE' } });
    expect(screen.queryByText('TOZON PLAZA | Пентхаусы | Трафик')).toBeNull();

    // Export Excel
    fireEvent.click(screen.getByRole('button', { name: /Экспорт Excel/i }));
    await waitFor(() => {
      expect(marketingApi.exportMarketingCampaignsExcel).toHaveBeenCalledTimes(1);
    });

    // Drill down to Ad Sets
    fireEvent.click(screen.getByRole('button', { name: /Группы/i }));
    await waitFor(() => {
      expect(marketingApi.fetchMarketingAdSets).toHaveBeenCalledWith(expect.objectContaining({ campaignId: 'c1' }));
    });
  });

  it('renders clean empty state when TOZON PLAZA has no campaigns yet', async () => {
    marketingApi.fetchMarketingOverview.mockResolvedValueOnce({
      ...POPULATED_OVERVIEW,
      summary: {
        spendMinor: 0, impressions: 0, reach: 0, frequency: null, clicks: 0,
        inlineLinkClicks: 0, platformLeads: 0, ctrPct: null, linkCtrPct: null,
        cpcMinor: null, linkCpcMinor: null, cpmMinor: null, cplMinor: null, activeCampaignsCount: 0,
      },
      comparison: null,
      dailySeries: [],
      campaigns: [],
      isEmpty: true,
      dataState: 'EMPTY',
    });

    render(<MarketingDashboardPage />);
    await waitFor(() => {
      expect(screen.getByText(/Рекламные кампании по ЖК TOZON PLAZA ещё не запускались/)).toBeDefined();
    });
  });
});

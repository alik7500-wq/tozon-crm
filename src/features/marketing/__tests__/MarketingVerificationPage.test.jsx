import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react';
import { MarketingVerificationPage } from '../MarketingVerificationPage';
import * as marketingApi from '../api/marketingApi';

vi.mock('../api/marketingApi', () => ({
  fetchMarketingOverview: vi.fn(),
}));

describe('MarketingVerificationPage (M01 minimal UI)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    cleanup();
  });

  it('renders connected Live empty state cleanly when TOZON PLAZA has no campaigns yet', async () => {
    marketingApi.fetchMarketingOverview.mockResolvedValueOnce({
      mode: 'live',
      connected: true,
      tokenStatus: 'ACTIVE',
      account: {
        externalAccountId: 'act_1487124836940471',
        name: 'TOZON PLAZA — Ads',
        currency: 'USD',
        timezoneName: 'Asia/Dushanbe',
      },
      period: { since: '2026-12-05', until: '2026-12-11', period: 'last_7d' },
      summary: {
        spendMinor: 0,
        impressions: 0,
        reach: 0,
        clicks: 0,
        ctrPct: null,
        cpcMinor: null,
        cpmMinor: null,
        resultsCount: 0,
        costPerResultMinor: null,
        platformLeads: 0,
        cplMinor: null,
      },
      campaigns: [],
      counts: { campaigns: 0, adSets: 0, ads: 0, insightRows: 0 },
      isEmpty: true,
      lastSyncedAt: '2026-12-11T03:00:00.000Z',
    });

    render(<MarketingVerificationPage />);

    await waitFor(() => {
      expect(screen.getByText('TOZON PLAZA — Ads')).toBeDefined();
    });
    expect(screen.getByText(/Подключено \(Live Read-Only\)/)).toBeDefined();
    expect(screen.getByText('Рекламные данные пока отсутствуют')).toBeDefined();
    expect(screen.getByText(/USD · Asia\/Dushanbe/)).toBeDefined();
  });

  it('renders non-empty campaigns and metrics and reloads on period change', async () => {
    marketingApi.fetchMarketingOverview.mockResolvedValue({
      mode: 'live',
      connected: true,
      tokenStatus: 'ACTIVE',
      account: {
        externalAccountId: 'act_1487124836940471',
        name: 'TOZON PLAZA — Ads',
        currency: 'USD',
        timezoneName: 'Asia/Dushanbe',
      },
      period: { since: '2026-11-12', until: '2026-12-11', period: 'last_30d' },
      summary: {
        spendMinor: 6000,
        impressions: 15000,
        reach: 12200,
        clicks: 350,
        ctrPct: 2.33,
        cpcMinor: 17,
        cpmMinor: 400,
        resultsCount: 15,
        costPerResultMinor: 400,
        platformLeads: 10,
        cplMinor: 600,
      },
      campaigns: [
        {
          externalCampaignId: 'c_1',
          name: 'TOZON PLAZA 2к Leads',
          status: 'ACTIVE',
          effectiveStatus: 'ACTIVE',
          objective: 'OUTCOME_LEADS',
          dailyBudgetMinor: 5000,
          currency: 'USD',
        },
      ],
      counts: { campaigns: 1, adSets: 2, ads: 4, insightRows: 10 },
      isEmpty: false,
      lastSyncedAt: '2026-12-11T03:05:00.000Z',
    });

    render(<MarketingVerificationPage />);

    await waitFor(() => {
      expect(screen.getByText('TOZON PLAZA 2к Leads')).toBeDefined();
    });
    expect(screen.getByText('2.33%')).toBeDefined();

    fireEvent.change(screen.getByLabelText('Период'), { target: { value: 'last_30d' } });
    await waitFor(() => {
      expect(marketingApi.fetchMarketingOverview).toHaveBeenCalledWith({ period: 'last_30d', refresh: false });
    });
  });

  it('shows clear Russian error message when Meta token is expired', async () => {
    const err = new Error('Token expired');
    err.code = 'MARKETING_TOKEN_EXPIRED';
    err.status = 401;
    marketingApi.fetchMarketingOverview.mockRejectedValueOnce(err);

    render(<MarketingVerificationPage />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeDefined();
    });
    expect(screen.getByText(/Токен доступа Meta недействителен или истёк/)).toBeDefined();
  });
});

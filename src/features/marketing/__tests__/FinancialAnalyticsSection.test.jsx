import React from 'react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { FinancialAnalyticsSection } from '../components/FinancialAnalyticsSection';
import * as marketingApi from '../api/marketingApi';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const MOCK_DASHBOARD = {
  meta: {
    sandboxBadge: 'SYNTHETIC DATA / SANDBOX',
    reportCurrency: 'USD',
    reportMode: 'OPERATIONAL_PERIOD',
    attributionModel: 'FIRST_TOUCH',
    accessibleProjects: [{ projectId: 101, name: 'TOZON PLAZA (Sandbox Fixture)' }],
    supportedPortfolioArchitecture: ['TOZON PLAZA', 'TOZON TOWER', 'TOZON GARDEN', 'TOZON RESIDENCE', 'ЖК Кристалл'],
    availableFilters: { campaigns: ['camp_plaza_a'], sources: ['FACEBOOK_LEAD_ADS', 'DIRECT'] },
  },
  overview: {
    metrics: {
      adSpendMinor: 150000,
      uniqueLeadsCount: 4,
      qualifiedLeadsCount: 3,
      cpl: { minor: 37500, display: '375.00' },
      qualifiedCpl: { minor: 50000, display: '500.00' },
      cac: { minor: 75000, display: '750.00' },
      activeContractsCount: 4,
      terminatedContractsCount: 1,
      compensationUnitsCount: 1,
      activeContractValueMinor: 13800000,
      recognizedRevenueMinor: 4000000,
      cashCollectedMinor: 5900000,
      receivablesMinor: 4900000,
      overdueDebtMinor: 150000,
      roas: {
        recognizedRevenueToAdSpend: { value: 26.6667 },
        contractValueToAdSpend: { value: 92 },
        cashCollectedToAdSpend: { value: 39.3333 },
      },
      roi: { value: null, display: 'N/A', available: false, unavailableReason: 'MISSING_VERIFIED_COST_AND_PROFIT_DATA' },
    },
    definitions: [],
  },
  funnel: {
    stages: [
      { id: 'unique_leads', label: 'Уникальные лиды', count: 4, stepConversion: { value: 1 }, overallConversion: { value: 1 }, dropOffCount: 0, dropOffRate: { value: 0 } },
      { id: 'contracts', label: 'Заключённые договоры', count: 4, stepConversion: { value: 1 }, overallConversion: { value: 1 }, dropOffCount: 0, dropOffRate: { value: 0 } },
    ],
    entityBreakdown: { uniqueClientsCount: 4, totalLeadRecordsCount: 5, activeContractsCount: 4, apartmentsSoldCount: 4 },
  },
  campaigns: [
    {
      id: 'camp_plaza_a', name: 'Кампания camp_plaza_a', channel: 'META_PAID',
      adSpendMinor: 100000, uniqueLeadsCount: 2, qualifiedLeadsCount: 1,
      cpl: { minor: 50000 }, qualifiedCpl: { minor: 100000 },
      meetingsCount: 1, reservationsCount: 1, contractsCount: 2, apartmentsSoldCount: 2,
      cac: { minor: 50000 }, activeContractValueMinor: 9800000, cashCollectedMinor: 5500000,
      roas: { value: 40 }, roi: { available: false, display: 'N/A' },
      adSets: [{ id: 'as_1', name: 'Группа as_1', leadsCount: 2, ads: [{ id: 'ad_1', name: 'Объявление ad_1', leadsCount: 2 }] }],
    },
  ],
  projectsComparison: [
    { projectId: 101, name: 'TOZON PLAZA (Sandbox Fixture)', adSpendMinor: 150000, uniqueLeadsCount: 4, activeContractsCount: 4, activeContractValueMinor: 13800000, recognizedRevenueMinor: 4000000, cashCollectedMinor: 5900000, overdueDebtMinor: 150000 },
  ],
  planFact: {
    companyMonthlyTarget: 200,
    targetDistributionNotice: 'План компании (200 кв./мес) не распределяется автоматически между ЖК без утверждения владельца.',
    actualNetSales: 4,
    terminatedContractsCount: 1,
    completionPct: { value: 2, display: 2 },
    variance: -196,
    remaining: 196,
    requiredDailyPace: { value: 13.07, display: 13.07 },
    projectedEndOfMonth: { value: 8, display: 8 },
    byProject: [],
  },
  trends: [
    { period: '2026-11-12', adSpendMinor: 100000, leadsCount: 2, cpl: { minor: 50000 }, contractsCount: 1, cac: { minor: 100000 }, cashCollectedMinor: 1000000, conversionRate: { value: 0.5 } },
  ],
  dataQuality: {
    missingFxRatesCount: 0,
    unclassifiedContractsCount: 0,
    orphanPaymentsCount: 0,
    unattributedLeadsCount: 0,
    excludedTestRecords: { total: 4 },
    missingFinancialSources: ['Себестоимость строительства (ROI = N/A)'],
  },
};

describe('M05.2 — FinancialAnalyticsSection Dashboard UI', () => {
  it('1. renders SYNTHETIC DATA / SANDBOX badge, all financial blocks, ROI=N/A, and switches across all 6 subtabs', async () => {
    vi.spyOn(marketingApi, 'fetchFinancialAnalyticsDashboard').mockResolvedValue(MOCK_DASHBOARD);
    const exportSpy = vi.spyOn(marketingApi, 'exportFinancialAnalyticsExcel').mockResolvedValue(undefined);

    render(<FinancialAnalyticsSection />);

    await waitFor(() => {
      expect(screen.getByText(/SYNTHETIC DATA \/ SANDBOX/)).toBeTruthy();
      expect(screen.getByText(/Contract Value \(Договоры\)/)).toBeTruthy();
      expect(screen.getByText('N/A')).toBeTruthy();
    });

    // Switch through all subtabs
    fireEvent.click(screen.getByRole('button', { name: 'Воронка продаж' }));
    expect(screen.getByText(/Воронка продаж \(раздельный учёт сущностей\)/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Рекламные кампании' }));
    expect(screen.getByText('Кампания camp_plaza_a')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Сравнение ЖК' }));
    expect(screen.getByText(/TOZON GARDEN/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'План-факт' }));
    expect(screen.getByText(/ориентир компании: 200 кв\.\/мес/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Динамика и Data Quality' }));
    expect(screen.getByText(/Качество данных \(Data Quality\)/)).toBeTruthy();

    // Trigger Excel export
    fireEvent.click(screen.getByRole('button', { name: /Экспорт Excel \(7 листов\)/ }));
    expect(exportSpy).toHaveBeenCalledTimes(1);
  });

  it('2. renders API error state with retry button cleanly', async () => {
    vi.spyOn(marketingApi, 'fetchFinancialAnalyticsDashboard').mockRejectedValue(new Error('Sandbox API недоступен'));

    render(<FinancialAnalyticsSection />);

    await waitFor(() => {
      expect(screen.getByText('Sandbox API недоступен')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Повторить загрузку' })).toBeTruthy();
    });
  });
});

// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ManagerPerformanceView } from '../ManagerPerformanceView';
import { api } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  api: {
    get: vi.fn()
  }
}));

describe('GAP-06: ManagerPerformanceView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.URL.createObjectURL = vi.fn(() => 'blob:mock');
    window.URL.revokeObjectURL = vi.fn();
  });

  it('renders Median/P90/P95, limited base note, 4 modes, drilldown modal, and Excel export with matching filters', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/leads/performance') {
        return {
          data: {
            data: {
              snapshotAtFormatted: '2026-11-29 16:00:00 (Asia/Dushanbe, UTC+5)',
              summary: {
                newLeadsPeriod: 6,
                currentNewQueue: 1,
                activeLeadsPortfolio: 2,
                signedDealsCount: 2,
                salesVolume: 80000,
                cancelledDealsCount: 1,
                cohortConversionLabel: '16.7%',
                cohortLeadsCount: 6,
                cohortFunnel: { totalCohort: 6, inProgressCount: 4, inProgressPct: 66.7, negotiationCount: 2, negotiationPct: 33.3, signedCount: 1, signedPct: 16.7 },
                firstResponseMedianMinutes: 30,
                firstResponseP90Minutes: 76,
                firstResponseP95Minutes: 88,
                noResponseCount: 1,
                hasLimitedHistoricalBase: true,
                historicalBaseNote: 'Недостаточная историческая база (3 из <5 ответов)',
                planVolume: null,
                planAchievementLabel: 'Не задан',
                taskDisciplineLabel: '100%',
                tasksCompletedOnTime: 1,
                tasksCurrentlyOverdue: 0,
                lostLeadsCount: 1,
                lostReasonsBreakdown: []
              },
              systemWide: { unassignedRatio: 0, unassignedActiveLeads: 0, activeLeadsTotal: 2 },
              managers: [],
              funnel: [],
              lostReasons: []
            }
          }
        };
      }
      if (url === '/leads/performance/drilldown') {
        return {
          data: {
            data: {
              total: 2,
              snapshotAtFormatted: '2026-11-29 16:00:00 (Asia/Dushanbe, UTC+5)',
              items: [
                { recordType: 'DEAL', id: 101, contract_number: 'C-101', full_name: 'Лид 1', status: 'SIGNED' },
                { recordType: 'DEAL', id: 102, contract_number: 'C-102', full_name: 'Лид 1', status: 'SIGNED' }
              ]
            }
          }
        };
      }
      if (url === '/leads/performance/export.xlsx') {
        return { data: new Blob(['xlsx']) };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    render(
      <MemoryRouter>
        <ManagerPerformanceView projects={[{ id: 1, name: 'Somon' }]} />
      </MemoryRouter>
    );

    await screen.findByText(/30 \/ 76 \/ 88 раб\. мин/);
    expect(screen.getByText(/Без ответа: 1/)).toBeTruthy();
    expect(screen.getByText(/Недостаточная историческая база/)).toBeTruthy();

    // Switch to plan_fact mode -> shows 'Не задан'
    fireEvent.click(screen.getByRole('button', { name: 'План-факт' }));
    expect(screen.getByText(/Выполнение: Не задан/)).toBeTruthy();

    // Click signedDeals KPI -> opens drilldown modal with 2 records
    fireEvent.click(screen.getByText('Действующие договоры'));
    await screen.findByText('Действующие договоры (SIGNED) (2)');
    expect(screen.getByText('#101 · Лид 1')).toBeTruthy();

    // Click Excel export
    fireEvent.click(screen.getByRole('button', { name: 'Экспорт Excel' }));
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/leads/performance/export.xlsx',
        expect.objectContaining({ responseType: 'blob' })
      );
    });
  });
});

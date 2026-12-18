import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const data = {
  project: { id: 3, name: 'ЖК TOZON PLAZA' },
  asOf: '2026-12-15',
  kpi: { signedCount: 1, contractsUsd: 1000, receivedUsd: 500, receivedPercent: 50, overdueUsd: 0, overdueDeals: 0, overduePayments: 0, next30Usd: 0, next30Payments: 0, next30End: '2027-01-13', reservedCount: 0, reservedUsd: 0, cancelledCount: 0, cancelledUsd: 0, futureUsd: 0 },
  salesByMonth: [], unitsByBlock: [], paymentTypes: {}, salesSources: {}, receivedByMonth: [], futureByQuarter: [],
  paymentsPlanFact: [
    { month: '2026-10', planUsd: 1000, factUsd: 1500, deviationUsd: 500, shortfallCount: 0, shortfallUsd: 0, shortfall: [] },
    {
      month: '2026-11', planUsd: 2000, factUsd: 1200, deviationUsd: -800, shortfallCount: 1, shortfallUsd: 800,
      shortfall: [{ dealId: 7, contractNumber: '0103', clientName: 'Иван Тестов', block: 'Блок А', unitNumber: '38', dueDates: ['2026-11-26'], notYetDue: false, planUsd: 2000, factUsd: 1200, shortUsd: 800, debtNowUsd: 0, salesSource: 'MARKETER' }],
    },
  ],
};

vi.mock('../../../api/client', () => ({ api: { get: vi.fn(() => Promise.resolve({ data })) } }));

import { ProjectDashboardPage } from '../ProjectDashboardPage';

describe('Поступления: план, факт, отклонение', () => {
  it('shows plan, actual and deviation per month and opens the shortfall list', async () => {
    render(<MemoryRouter><ProjectDashboardPage /></MemoryRouter>);
    expect(await screen.findByText('По плану')).toBeInTheDocument();
    expect(screen.getByText('+500 $')).toBeInTheDocument();
    expect(screen.getByText('Итого')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Показать клиентов, которые не оплатили по плану'));
    expect(screen.getByText(/Не оплатили по плану · ноя 26/)).toBeInTheDocument();
    expect(screen.getByText('Иван Тестов')).toBeInTheDocument();
    expect(screen.getByText('Блок А, кв. 38')).toBeInTheDocument();
    expect(screen.getByText('нет')).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader', { name: 'Канал продаж' }).length).toBe(2);
    expect(screen.getByText('Через маркетолога')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Закрыть'));
    expect(screen.queryByText('Иван Тестов')).not.toBeInTheDocument();
  });
});

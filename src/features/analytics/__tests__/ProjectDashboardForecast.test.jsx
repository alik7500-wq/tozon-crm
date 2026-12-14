import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const data = {
  project: { id: 3, name: 'ЖК TOZON PLAZA' },
  asOf: '2026-12-15',
  kpi: { signedCount: 2, contractsUsd: 24000, receivedUsd: 4000, receivedPercent: 17, overdueUsd: 4000, overdueDeals: 1, overduePayments: 4, next30Usd: 0, next30Payments: 0, next30End: '2027-01-13', reservedCount: 0, reservedUsd: 0, cancelledCount: 0, cancelledUsd: 0, futureUsd: 16000 },
  salesByMonth: [], unitsByBlock: [], paymentTypes: {}, salesSources: {}, receivedByMonth: [], futureByQuarter: [],
  paymentForecast: {
    horizonMonths: 12,
    portfolioPaidPercent: 50,
    totals: { scheduleUsd: 3000, forecastUsd: 1500, debtNowUsd: 4000 },
    months: [{ month: '2027-01', scheduleUsd: 3000, forecastUsd: 1500, diffUsd: -1500 }],
    segments: [
      { key: 'onTime', label: 'Платят вовремя', count: 1, paidPercent: 100, debtNowUsd: 0, scheduleUsd: 1000, forecastUsd: 1000 },
      { key: 'nonPaying', label: 'Почти не платят', count: 1, paidPercent: 0, debtNowUsd: 4000, scheduleUsd: 1000, forecastUsd: 0 },
    ],
    clients: [
      { dealId: 1, contractNumber: '0001', clientName: 'Анна Исмоилова', block: 'Блок А', unitNumber: '5', segment: 'onTime', paidPercent: 100, intervalMonths: 1, avgDelayDays: 0, lastPaymentDate: '2026-12-10', debtNowUsd: 0, forecastPercent: 100, scheduleUsd: 1000, forecastUsd: 1000 },
      { dealId: 2, contractNumber: '0002', clientName: 'Бахром Каримов', block: 'Блок Б', unitNumber: '9', segment: 'nonPaying', paidPercent: 0, intervalMonths: null, avgDelayDays: 96, lastPaymentDate: null, debtNowUsd: 4000, forecastPercent: 0, scheduleUsd: 1000, forecastUsd: 0 },
    ],
  },
};

const get = vi.fn((url) => (url.endsWith('.xlsx') ? Promise.resolve(new Blob(['x'])) : Promise.resolve({ data })));
vi.mock('../../../api/client', () => ({ api: { get: (...a) => get(...a) } }));

import { ProjectDashboardPage } from '../ProjectDashboardPage';

describe('Прогноз поступлений', () => {
  it('shows the forecast by month and the clients of a group', async () => {
    render(<MemoryRouter><ProjectDashboardPage /></MemoryRouter>);
    expect(await screen.findByText('Прогноз поступлений на 12 месяцев')).toBeInTheDocument();
    expect(screen.getAllByText('1 500 $').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^[-−]1 500 \$$/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Почти не платят' }));
    const dialog = screen.getByText('Почти не платят · 1 клиентов').closest('div.flex.max-h-\\[90vh\\]');
    expect(within(dialog).getByText('Бахром Каримов')).toBeInTheDocument();
    expect(within(dialog).getByText('не было')).toBeInTheDocument();
    expect(within(dialog).queryByText('Анна Исмоилова')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Закрыть'));
    expect(screen.queryByText('Бахром Каримов')).not.toBeInTheDocument();
  });

  it('downloads the dashboard as an Excel file', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<MemoryRouter><ProjectDashboardPage /></MemoryRouter>);
    await screen.findByText('Прогноз поступлений на 12 месяцев');
    fireEvent.click(screen.getAllByLabelText('Выгрузить в Excel')[0]);
    await vi.waitFor(() => expect(click).toHaveBeenCalled());
    expect(get).toHaveBeenCalledWith('/reports/project-dashboard/export.xlsx', { params: { projectId: 3 }, responseType: 'blob' });
  });
});

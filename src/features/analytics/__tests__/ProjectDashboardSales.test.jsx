import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const data = {
  project: { id: 3, name: 'ЖК TOZON PLAZA' },
  asOf: '2026-12-15',
  kpi: { signedCount: 2, contractsUsd: 50000, receivedUsd: 0, receivedPercent: 0, overdueUsd: 0, overdueDeals: 0, overduePayments: 0, next30Usd: 0, next30Payments: 0, next30End: '2027-01-13', reservedCount: 0, reservedUsd: 0, cancelledCount: 0, cancelledUsd: 0, futureUsd: 0 },
  unitsByBlock: [], paymentTypes: {}, salesSources: {}, receivedByMonth: [], futureByQuarter: [],
  salesByMonth: [{
    month: '2026-05', count: 2, salesCount: 1, compensationCount: 1, amountUsd: 57510, areaM2: 150, salesAmountUsd: 50000, compensationAmountUsd: 7510, salesAreaM2: 100, pricePerM2Usd: 500,
    contracts: [
      { dealId: 2, contractNumber: '0017', dealDate: '2026-05-03', clientName: 'Житель Старого', block: 'Блок Б', unitNumber: '9', areaM2: 50, priceUsd: 0, pricePerM2Usd: 0, paymentType: 'FULL', isCompensation: true },
      { dealId: 1, contractNumber: '0016', dealDate: '2026-05-09', clientName: 'Покупатель Новый', block: 'Блок А', unitNumber: '5', areaM2: 100, priceUsd: 50000, pricePerM2Usd: 500, paymentType: 'INSTALLMENT', isCompensation: false },
    ],
  }],
};

vi.mock('../../../api/client', () => ({ api: { get: vi.fn(() => Promise.resolve({ data })) } }));

import { ProjectDashboardPage } from '../ProjectDashboardPage';

describe('Продажи по месяцам: продажи и компенсация', () => {
  it('splits the count and opens the contract list by clicking a number', async () => {
    render(<MemoryRouter><ProjectDashboardPage /></MemoryRouter>);
    expect(await screen.findByText('Жители')).toBeInTheDocument();
    expect(screen.getAllByText('7 510 $').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTitle('Показать договоры с жителями снесённого дома'));
    expect(screen.getByText('Договоры · май 26')).toBeInTheDocument();
    expect(screen.getByText('Жители снесённого дома · 1')).toBeInTheDocument();
    expect(screen.getByText('Продажи · 1')).toBeInTheDocument();
    expect(screen.getByText('Житель Старого')).toBeInTheDocument();
    expect(screen.getByText('Покупатель Новый')).toBeInTheDocument();
    expect(screen.getByText('03.05.2026')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Закрыть'));
    expect(screen.queryByText('Житель Старого')).not.toBeInTheDocument();
  });
});

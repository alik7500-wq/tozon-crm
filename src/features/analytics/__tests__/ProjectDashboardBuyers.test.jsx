import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
afterEach(cleanup);
import { MemoryRouter } from 'react-router-dom';

const buyers = [
  { dealId: 1, status: 'SIGNED', contractNumber: '0016', dealDate: '2026-05-09', clientName: 'Покупатель Рассрочки', block: 'Блок А', unitNumber: '5', areaM2: 100, priceUsd: 50000, paymentType: 'INSTALLMENT', salesSource: 'MARKETER', isCompensation: false },
  { dealId: 2, status: 'SIGNED', contractNumber: '0017', dealDate: '2026-05-03', clientName: 'Житель Старого', block: 'Блок Б', unitNumber: '9', areaM2: 50, priceUsd: 0, paymentType: 'FULL', salesSource: 'DIRECT', isCompensation: true },
  { dealId: 3, status: 'RESERVED', contractNumber: null, dealDate: '2026-12-01', clientName: 'Бронь Клиент', block: 'Блок А', unitNumber: '7', areaM2: 60, priceUsd: 40000, paymentType: 'FULL', salesSource: null, isCompensation: false },
];
const data = {
  project: { id: 3, name: 'ЖК TOZON PLAZA' },
  asOf: '2026-12-15',
  kpi: { signedCount: 2, contractsUsd: 50000, receivedUsd: 0, receivedPercent: 0, overdueUsd: 0, overdueDeals: 0, overduePayments: 0, next30Usd: 0, next30Payments: 0, next30End: '2027-01-13', reservedCount: 1, reservedUsd: 40000, cancelledCount: 0, cancelledUsd: 0, futureUsd: 0 },
  unitsByBlock: [], receivedByMonth: [], futureByQuarter: [], salesByMonth: [],
  paymentTypes: { INSTALLMENT: 1, FULL: 2 },
  salesSources: { MARKETER: 1, DIRECT: 1, UNSPECIFIED: 1 },
  buyers,
};

vi.mock('../../../api/client', () => ({ api: { get: vi.fn(() => Promise.resolve({ data })) } }));

import { ProjectDashboardPage } from '../ProjectDashboardPage';

describe('Как покупают: списки по клику', () => {
  it('opens the people behind a payment type, marking residents and reservations', async () => {
    render(<MemoryRouter><ProjectDashboardPage /></MemoryRouter>);
    fireEvent.click(await screen.findByTitle('Показать список: Полная оплата'));
    expect(screen.getByText('Оплата: Полная оплата')).toBeInTheDocument();
    expect(screen.getByText('Житель Старого')).toBeInTheDocument();
    expect(screen.getByText('Бронь Клиент')).toBeInTheDocument();
    expect(screen.queryByText('Покупатель Рассрочки')).not.toBeInTheDocument();
    expect(screen.getAllByText('Жители').length).toBeGreaterThan(0);
    expect(screen.getByText('Бронь')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Закрыть'));
  });

  it('opens the people behind a sales channel', async () => {
    render(<MemoryRouter><ProjectDashboardPage /></MemoryRouter>);
    fireEvent.click(await screen.findByTitle('Показать список: Через маркетолога'));
    expect(screen.getByText('Канал продажи: Через маркетолога')).toBeInTheDocument();
    expect(screen.getByText('Покупатель Рассрочки')).toBeInTheDocument();
    expect(screen.queryByText('Житель Старого')).not.toBeInTheDocument();
  });
});

describe('Списки: Excel и печать', () => {
  it('sends the opened list to Excel and prints it', async () => {
    const { api } = await import('../../../api/client');
    api.post = vi.fn(() => Promise.resolve(new Blob(['x'])));
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    render(<MemoryRouter><ProjectDashboardPage /></MemoryRouter>);
    fireEvent.click(await screen.findByTitle('Показать список: Полная оплата'));
    fireEvent.click(screen.getByLabelText('Выгрузить список в Excel'));
    await vi.waitFor(() => expect(api.post).toHaveBeenCalled());
    const [url, body] = api.post.mock.calls[0];
    expect(url).toBe('/reports/project-dashboard/list.xlsx');
    expect(body.title).toBe('Оплата: Полная оплата');
    expect(body.subtitle).toContain('ЖК TOZON PLAZA');
    expect(body.rows.map((r) => r[0])).toEqual(['Житель Старого', 'Бронь Клиент']);
    expect(body.rows[0][1]).toBe('Жители');
    expect(body.total[7]).toBe(40000);

    const before = document.querySelectorAll('iframe').length;
    fireEvent.click(screen.getByLabelText('Печать списка'));
    const frames = document.querySelectorAll('iframe');
    expect(frames.length).toBe(before + 1);
    const html = frames[frames.length - 1].contentWindow.document.body.innerHTML;
    expect(html).toContain('Житель Старого');
    expect(html).toContain('Оплата: Полная оплата');
  });
});

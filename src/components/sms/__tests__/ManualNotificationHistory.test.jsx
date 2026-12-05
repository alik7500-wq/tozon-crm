// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../../../api/client';
import ManualNotificationHistory from '../ManualNotificationHistory';

vi.mock('../../../api/client', () => ({ api: { get: vi.fn(), post: vi.fn() } }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('crypto', { randomUUID: () => '00000000-0000-4000-8000-000000000001' });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('allows a pending notification to be confirmed from client history after the composer was closed', async () => {
  const pending = {
    id: 12, client_id: 4, channel: 'TELEGRAM', language: 'tj',
    phone: '+79000000000', message: 'Салом', status: 'LINK_REQUESTED',
    parent_id: null, created_at: '2026-12-02T12:00:00Z'
  };
  const confirmation = { ...pending, id: 13, parent_id: 12, status: 'MANUALLY_CONFIRMED' };
  api.get.mockResolvedValueOnce({ data: [pending] })
    .mockResolvedValueOnce({ data: [confirmation, pending] });
  api.post.mockResolvedValue({ data: confirmation });

  render(<ManualNotificationHistory clientId={4} />);
  const button = await screen.findByRole('button', { name: 'Подтверждаю, что отправил сообщение' });
  const link = screen.getByRole('link', { name: 'Открыть Telegram' });
  expect(new URL(link.href).searchParams.get('text')).toBe('Салом');
  fireEvent.click(button);
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/sms/manual-notifications/12/confirm', {
    operationId: '00000000-0000-4000-8000-000000000001'
  }));
  await screen.findByText(/Доставка неизвестна/);
  expect(screen.queryByRole('button', { name: 'Подтверждаю, что отправил сообщение' })).toBeNull();
});

it('does not claim that a failed confirmation was sent', async () => {
  api.get.mockResolvedValue({ data: [{
    id: 21, channel: 'WHATSAPP', language: 'ru', phone: '+79000000000',
    message: 'Здравствуйте', status: 'LINK_REQUESTED', parent_id: null,
    created_at: '2026-12-02T12:00:00Z'
  }] });
  api.post.mockRejectedValue({ response: { status: 404 } });
  render(<ManualNotificationHistory clientId={8} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Подтверждаю, что отправил сообщение' }));
  await screen.findByRole('alert');
  expect(screen.getByText(/Отправка не подтверждена/)).toBeTruthy();
});

it('displays confirmations when the latest 100 original notifications are returned with their matching events', async () => {
  const originals = Array.from({ length: 100 }, (_, i) => ({
    id: i + 1, client_id: 8, project_id: 1, created_by: 5,
    channel: 'TELEGRAM', language: 'tj', phone: '+79000000000',
    message: `test ${i + 1}`, status: 'LINK_REQUESTED',
    parent_id: null, created_at: '2026-12-02T12:00:00Z'
  }));
  const lateConfirmation = {
    ...originals[0], id: 250, status: 'MANUALLY_CONFIRMED',
    parent_id: originals[0].id
  };
  api.get.mockResolvedValue({ data: [lateConfirmation, ...originals] });
  render(<ManualNotificationHistory clientId={8} />);
  await screen.findByText('test 1');
  expect(screen.getAllByText(/Доставка неизвестна/)).toHaveLength(1);
  expect(screen.getAllByText(/Ссылка подготовлена/)).toHaveLength(99);
});

it('shows a specific access message when the shared API client preserves HTTP 404', async () => {
  api.get.mockResolvedValue({ data: [{
    id: 37, channel: 'WHATSAPP', language: 'ru', phone: '+79000000000',
    message: 'Здравствуйте', status: 'LINK_REQUESTED', parent_id: null,
    created_at: '2026-12-02T12:00:00Z'
  }] });
  api.post.mockRejectedValue({ status: 404, response: { status: 404 } });
  render(<ManualNotificationHistory clientId={8} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Подтверждаю, что отправил сообщение' }));
  await screen.findByText(/только сотрудник, подготовивший уведомление/);
  expect(screen.getByText(/Отправка не подтверждена/)).toBeTruthy();
});

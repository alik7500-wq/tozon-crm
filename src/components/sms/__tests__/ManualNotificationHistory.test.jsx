// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../../../api/client';
import ManualNotificationHistory from '../ManualNotificationHistory';

vi.mock('../../../api/client', () => ({ api: { get: vi.fn(), post: vi.fn() } }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('crypto', { randomUUID: () => '00000000-0000-4000-8000-000000000001' });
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

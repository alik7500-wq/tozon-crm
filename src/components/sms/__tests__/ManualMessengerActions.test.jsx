// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { api } from '../../../api/client';
import ManualMessengerActions from '../ManualMessengerActions';

vi.mock('../../../api/client', () => ({ api: { post: vi.fn() } }));

it('registers the draft and records the employee confirmation after opening the chat', async () => {
  api.post.mockResolvedValueOnce({ data: { id: 12, channel: 'TELEGRAM', phone: '+79000000000', message: 'Салом' } })
    .mockResolvedValueOnce({ data: { id: 13 } });
  render(<ManualMessengerActions clientId={4} dealId={5} phone="+79000000000" text="Салом" />);
  fireEvent.click(screen.getByRole('button', { name: 'Telegram' }));
  const link = await screen.findByRole('link', { name: 'Открыть Telegram' });
  expect(api.post).toHaveBeenCalledWith('/sms/manual-notifications', expect.objectContaining({
    clientId: 4, dealId: 5, language: 'tj', channel: 'TELEGRAM'
  }));
  expect(screen.queryByRole('button', { name: /Подтверждаю/ })).toBeNull();
  link.addEventListener('click', event => event.preventDefault());
  fireEvent.click(link);
  fireEvent.click(screen.getByRole('button', { name: /Подтверждаю/ }));
  await screen.findByText(/Статус доставки неизвестен/);
  expect(api.post).toHaveBeenCalledTimes(2);
  expect(api.post).toHaveBeenLastCalledWith('/sms/manual-notifications/12/confirm', { operationId: expect.any(String) });
});

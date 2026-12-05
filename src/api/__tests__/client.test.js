import { AxiosError } from 'axios';
import { expect, it } from 'vitest';
import { api } from '../client.js';

const httpError = (status, data) => async config => {
  throw new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, null, {
    status, data, headers: {}, config
  });
};

it.each([
  ['/sms/manual-notifications/12/confirm', 404, { message: 'Запись не найдена' }, 'Запись не найдена'],
  ['/finance/expenses', 422, { error: { code: 'VALIDATION', message: 'Проверьте сумму' } }, 'Проверьте сумму'],
  ['/analytics/sales', 403, { message: 'Недостаточно прав' }, 'Недостаточно прав']
])('preserves the HTTP error contract for %s', async (path, status, data, message) => {
  const request = api.get(path, { adapter: httpError(status, data) });
  await expect(request).rejects.toBeInstanceOf(Error);
  await expect(request).rejects.toMatchObject({ message, status, response: { status, data } });
});

it('preserves Instagram-specific messages and error codes', async () => {
  const data = { code: 'INSTAGRAM_RECONNECT_REQUIRED' };
  await expect(api.get('/integrations/instagram/accounts', { adapter: httpError(409, data) }))
    .rejects.toMatchObject({
      message: 'Необходимо переподключить Instagram.',
      code: data.code,
      response: { status: 409, data }
    });
});

it('distinguishes network errors from HTTP responses', async () => {
  const adapter = async config => { throw new AxiosError('Network Error', 'ERR_NETWORK', config); };
  const error = await api.get('/deals', { adapter }).catch(cause => cause);
  expect(error).toBeInstanceOf(Error);
  expect(error.message).toBe('Network Error');
  expect(error.response).toBeUndefined();
});

it('continues returning the response body for successful requests', async () => {
  const data = { success: true, data: [{ id: 1 }] };
  const adapter = async config => ({ data, status: 200, headers: {}, config });
  await expect(api.get('/deals', { adapter })).resolves.toEqual(data);
});

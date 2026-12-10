import { api } from '../../../api/client';

export async function fetchMarketingOverview({ period = 'last_7d', refresh = false } = {}) {
  const params = { period };
  if (refresh) params.refresh = '1';
  const response = await api.get('/marketing/overview', { params });
  return response?.data ?? response;
}

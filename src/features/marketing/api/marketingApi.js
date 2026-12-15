import { api } from '../../../api/client';

function buildParams({ period = 'last_7d', dateFrom = '', dateTo = '', refresh = false, campaignId = '', adSetId = '' } = {}) {
  const params = { period };
  if (period === 'custom' && dateFrom && dateTo) {
    params.date_from = dateFrom;
    params.date_to = dateTo;
  }
  if (refresh) params.refresh = '1';
  if (campaignId) params.campaign_id = campaignId;
  if (adSetId) params.adset_id = adSetId;
  return params;
}

export async function fetchMarketingOverview(options = {}) {
  const response = await api.get('/marketing/overview', { params: buildParams(options) });
  return response?.data ?? response;
}

export async function fetchMarketingAdSets(options = {}) {
  const response = await api.get('/marketing/adsets', { params: buildParams(options) });
  return response?.data ?? response;
}

export async function fetchMarketingAds(options = {}) {
  const response = await api.get('/marketing/ads', { params: buildParams(options) });
  return response?.data ?? response;
}

export async function exportMarketingCampaignsExcel(options = {}) {
  const blob = await api.get('/marketing/campaigns/export', {
    params: buildParams(options),
    responseType: 'blob',
  });
  const url = window.URL.createObjectURL(new Blob([blob]));
  const link = document.createElement('a');
  link.href = url;
  const suffix = options.period === 'custom' && options.dateFrom && options.dateTo
    ? `${options.dateFrom}_${options.dateTo}`
    : (options.period || 'last_7d');
  link.setAttribute('download', `tozon-marketing-campaigns-${suffix}.xlsx`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

// --- M03 / M03.1 AI Targeting Assistant API ---

export async function fetchAiStatus(projectId = 3) {
  const response = await api.get('/marketing/strategies/ai-status', { params: { project_id: projectId } });
  return response?.data ?? response;
}

export async function updateAiConfig(payload) {
  const response = await api.patch('/marketing/strategies/ai-config', payload);
  return response?.data ?? response;
}

export async function fetchStrategyCatalog(projectId = 3) {
  const response = await api.get('/marketing/strategies/catalog', { params: { project_id: projectId } });
  return response?.data ?? response;
}

export async function listStrategies(projectId = 3) {
  const response = await api.get('/marketing/strategies', { params: { project_id: projectId } });
  return response?.data ?? response;
}

export async function generateStrategy(payload) {
  const response = await api.post('/marketing/strategies/generate', payload);
  return response?.data ?? response;
}

export async function updateStrategy(id, payload) {
  const response = await api.patch(`/marketing/strategies/${id}`, payload);
  return response?.data ?? response;
}

export async function transitionStrategyStatus(id, { status, reason = '' }) {
  const response = await api.post(`/marketing/strategies/${id}/status`, { status, reason });
  return response?.data ?? response;
}

export async function exportStrategyMediaPlanExcel(id, version = 1) {
  const blob = await api.get(`/marketing/strategies/${id}/mediaplan.xlsx`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([blob]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `tozon-ai-mediaplan-${String(id).slice(0, 8)}-v${version}.xlsx`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

// --- M05.2 Marketing Financial Analytics Dashboard API ---

export async function fetchFinancialAnalyticsDashboard(params = {}) {
  const response = await api.get('/marketing/analytics/dashboard', { params });
  return response?.data ?? response;
}

export async function exportFinancialAnalyticsExcel(params = {}) {
  const blob = await api.get('/marketing/analytics/export', {
    params,
    responseType: 'blob',
  });
  const url = window.URL.createObjectURL(new Blob([blob]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `tozon-financial-analytics-${params.currency || 'USD'}.xlsx`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

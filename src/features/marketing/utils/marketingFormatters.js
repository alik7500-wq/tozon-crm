export const PERIOD_OPTIONS = [
  { value: 'today', label: 'Сегодня' },
  { value: 'yesterday', label: 'Вчера' },
  { value: 'last_7d', label: '7 дней' },
  { value: 'last_14d', label: '14 дней' },
  { value: 'last_30d', label: '30 дней' },
  { value: 'custom', label: 'Произвольный период' },
];

export function formatMoneyMinor(minor, currency = 'USD') {
  if (minor === null || minor === undefined) return '—';
  const value = Number(minor) / 100;
  return `${value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

export function formatInt(val) {
  if (val === null || val === undefined) return '—';
  return Number(val).toLocaleString('ru-RU');
}

export function formatDecimal(val, suffix = '') {
  if (val === null || val === undefined) return '—';
  return `${Number(val).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${suffix}`;
}

export function formatPct(val) {
  if (val === null || val === undefined) return '—';
  return `${Number(val).toFixed(2)}%`;
}

export function formatTimestampDushanbe(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      timeZone: 'Asia/Dushanbe',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatShortDate(isoDate) {
  if (!isoDate || isoDate.length < 10) return isoDate || '—';
  return `${isoDate.slice(8, 10)}.${isoDate.slice(5, 7)}`;
}

export function mapFriendlyMarketingError(err) {
  const code = err?.code || err?.response?.data?.error?.code;
  const status = err?.status || err?.response?.status;
  if (code === 'MARKETING_TOKEN_EXPIRED' || status === 401) {
    return 'Токен доступа Meta недействителен или истёк. Обратитесь к администратору для обновления подключения.';
  }
  if (code === 'MARKETING_PROJECT_FORBIDDEN' || code === 'MARKETING_FORBIDDEN' || status === 403) {
    return 'У вашей учётной записи нет доступа к рекламным данным ЖК TOZON PLAZA.';
  }
  if (code === 'MARKETING_RATE_LIMITED' || status === 429) {
    return 'Превышен лимит запросов Meta API. Повторите обновление через несколько минут.';
  }
  if (code === 'MARKETING_UPSTREAM_TIMEOUT' || status === 504 || status === 503) {
    return 'Сервер Meta API временно не отвечает. Попробуйте обновить позже.';
  }
  return err?.message || 'Не удалось загрузить данные Meta Marketing API.';
}

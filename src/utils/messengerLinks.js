// Ссылки «открыть чат» для WhatsApp и Telegram в личном аккаунте сотрудника.
// Ничего не отправляется автоматически: CRM только открывает чат, сотрудник сам нажимает «Отправить».

const COUNTRY_LABELS = [
  ['992', 'Таджикистан'],
  ['998', 'Узбекистан'],
  ['996', 'Кыргызстан'],
  ['994', 'Азербайджан'],
  ['993', 'Туркменистан'],
  ['374', 'Армения'],
  ['375', 'Беларусь'],
  ['380', 'Украина'],
  ['90', 'Турция'],
  ['971', 'ОАЭ'],
  ['77', 'Казахстан'],
  ['7', 'Россия'],
  ['1', 'США/Канада'],
  ['44', 'Великобритания'],
  ['49', 'Германия'],
  ['82', 'Корея'],
];

/**
 * Приводит телефон из карточки клиента к международному виду без «+» (только цифры).
 * 9 цифр — местный таджикский номер (+992). 11 цифр с ведущей 8 — российский/казахстанский (8 → 7).
 * Номер с «00» в начале — международный формат. Возвращает null, если номер не похож на телефон.
 */
export function internationalDigits(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 9) return `992${digits}`;
  if (digits.length === 11 && digits.startsWith('8') && !raw.startsWith('+')) return `7${digits.slice(1)}`;
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

export function phoneCountry(digits) {
  if (!digits) return null;
  const hit = COUNTRY_LABELS.find(([code]) => digits.startsWith(code));
  return hit ? hit[1] : null;
}

export const isTajikNumber = digits => Boolean(digits && digits.startsWith('992'));

/**
 * WhatsApp Web в браузере: сообщение уходит с того номера, под которым сотрудник вошёл в WhatsApp Web.
 * Так не важно, сколько приложений WhatsApp стоит на компьютере. Без номера WhatsApp предложит выбрать чат.
 */
export function whatsappUrl(digits, text) {
  const params = [];
  if (digits) params.push(`phone=${digits}`);
  if (text) params.push(`text=${encodeURIComponent(text)}`);
  return `https://web.whatsapp.com/send${params.length ? `?${params.join('&')}` : ''}`;
}

/**
 * Telegram не умеет подставлять текст в чат, открытый по номеру телефона.
 * Поэтому текст копируется в буфер, а чат открывается по номеру (t.me/+номер).
 * Без номера — окно «Поделиться» Telegram с текстом, где сотрудник выбирает чат.
 */
export function telegramUrl(digits, text) {
  if (digits) return `https://t.me/+${digits}`;
  return `https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${encodeURIComponent(text || '')}`;
}

export async function copyText(text) {
  if (!text) return false;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* старый способ ниже */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

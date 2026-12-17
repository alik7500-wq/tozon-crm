import React, { useEffect, useState } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import { api } from '../../api/client';
import { copyText, internationalDigits, isTajikNumber, phoneCountry, telegramUrl, whatsappUrl } from '../../utils/messengerLinks';

const openExternal = url => { window.open(url, '_blank', 'noopener,noreferrer'); };

/**
 * Кнопки «WhatsApp» и «Telegram» рядом с «Отправить SMS».
 * Открывают чат с клиентом в личном аккаунте сотрудника, с тем же текстом, что в SMS.
 * Сотрудник отправляет сообщение сам; CRM ничего не отправляет и SMS-очередь не меняет.
 */
export function MessengerShareButtons({ phone, dealId, text, tone = 'light', disabled = false }) {
  const [loadedPhone, setLoadedPhone] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoadedPhone(null);
    if (phone || !dealId) return undefined;
    api.get(`/deals/${dealId}`)
      .then(res => {
        const deal = res?.data?.deal || res?.data || res;
        if (!cancelled) setLoadedPhone(deal?.lead_phone || deal?.lead_secondary_phone || null);
      })
      .catch(() => { /* без номера кнопки откроют выбор контакта */ });
    return () => { cancelled = true; };
  }, [phone, dealId]);

  const digits = internationalDigits(phone || loadedPhone);
  const country = phoneCountry(digits);
  const blocked = disabled || !text;

  const openWhatsapp = () => {
    if (blocked) return;
    setNotice('');
    // Одна и та же вкладка WhatsApp Web: несколько открытых вкладок WhatsApp не любит.
    const tab = window.open(whatsappUrl(digits, text), 'tozon_whatsapp_web');
    if (tab) { try { tab.opener = null; } catch { /* ignore */ } }
  };
  const openTelegram = () => {
    if (blocked) return;
    // Окно открываем сразу в обработчике нажатия, иначе браузер может его заблокировать.
    const copying = digits ? copyText(text) : Promise.resolve(true);
    openExternal(telegramUrl(digits, text));
    copying.then(ok => setNotice(digits
      ? (ok ? 'Текст скопирован. В Telegram вставьте его в чат и нажмите «Отправить».' : 'Не удалось скопировать текст. Скопируйте его из окна выше.')
      : ''));
  };

  const dark = tone === 'dark';
  const base = 'flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition cursor-pointer disabled:opacity-50';
  return (
    <div className="space-y-1.5" data-testid="messenger-share">
      <div className="flex items-center gap-2">
        <button type="button" onClick={openWhatsapp} disabled={blocked}
          className={`${base} ${dark ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20' : 'bg-emerald-600 text-white hover:bg-emerald-700'}`}
          title="Открыть чат с клиентом в WhatsApp Web с этим текстом">
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" /><span>WhatsApp Web</span>
        </button>
        <button type="button" onClick={openTelegram} disabled={blocked}
          className={`${base} ${dark ? 'border border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20' : 'bg-sky-500 text-white hover:bg-sky-600'}`}
          title="Скопировать текст и открыть чат с клиентом в вашем Telegram">
          <Send className="h-3.5 w-3.5" aria-hidden="true" /><span>Telegram</span>
        </button>
      </div>
      <p className={`text-[11px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
        {digits
          ? `+${digits}${country ? ` · ${country}` : ''}${isTajikNumber(digits) ? '' : ' · SMS на этот номер не доходит, отправьте в мессенджер'}`
          : 'Номер клиента не найден: мессенджер предложит выбрать контакт.'}
        {' '}Отправляете вы сами: WhatsApp Web уйдёт с номера, под которым вы вошли в браузере.
      </p>
      {notice && <p className={`text-[11px] font-semibold ${dark ? 'text-sky-300' : 'text-sky-700'}`} role="status">{notice}</p>}
    </div>
  );
}

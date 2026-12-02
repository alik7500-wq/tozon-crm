import React, { useState } from 'react';
import { messengerLinks } from './messengerLinks.js';

export default function ManualMessengerActions({ phone, text, disabled = false }) {
  const [copyStatus, setCopyStatus] = useState('');
  const links = messengerLinks(phone, text);
  if (!links || disabled) return null;
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('Текст скопирован');
    } catch {
      setCopyStatus('Не удалось скопировать. Выделите текст вручную.');
    }
  }
  return <div className="space-y-2">
    <div className="grid grid-cols-2 gap-2">
      <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="rounded-lg bg-green-700 px-3 py-2 text-center font-semibold text-white">WhatsApp</a>
      <a href={links.telegram} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="rounded-lg bg-sky-700 px-3 py-2 text-center font-semibold text-white">Telegram</a>
    </div>
    <button type="button" onClick={copy} className="w-full rounded-lg border px-3 py-2 text-sm">Скопировать текст</button>
    <p role="status" className="text-xs text-slate-500">{copyStatus || 'Проверьте получателя и отправьте сообщение в мессенджере вручную. CRM не подтверждает доставку.'}</p>
  </div>;
}

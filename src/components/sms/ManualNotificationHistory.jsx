import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function ManualNotificationHistory({ clientId, refreshTrigger }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    api.get('/sms/manual-notifications', { params: { clientId } })
      .then(response => { if (active) setResult({ rows: response.data }); })
      .catch(() => { if (active) setResult({ error: true }); });
    return () => { active = false; };
  }, [clientId, refreshTrigger]);

  const rows = result?.rows ?? [];
  const confirmedParents = new Set(rows.filter(row => row.parent_id != null).map(row => row.parent_id));
  return <section className="rounded-2xl border border-slate-200 bg-white p-4">
    <h4 className="mb-3 font-bold">История WhatsApp и Telegram</h4>
    {!result && <p role="status">Загрузка…</p>}
    {result?.error && <p role="alert">Журнал недоступен. Проверьте права доступа или обновите страницу.</p>}
    {result?.rows && rows.length === 0 && <p>Записей нет.</p>}
    <ul className="space-y-3">
      {rows.filter(row => !confirmedParents.has(row.id)).map(row => (
        <li key={row.id} className="border-b pb-2 text-sm">
          <p className="font-semibold">{row.channel === 'WHATSAPP' ? 'WhatsApp' : 'Telegram'} · {row.phone} · {row.language === 'tj' ? 'Тоҷикӣ' : 'Русский'}</p>
          <p>{new Date(row.created_at).toLocaleString('ru-RU')} · {row.status === 'MANUALLY_CONFIRMED'
            ? 'Отправка подтверждена сотрудником. Доставка неизвестна.'
            : 'Ссылка подготовлена. Отправка не подтверждена.'}</p>
          <p className="whitespace-pre-wrap break-words">{row.message}</p>
        </li>
      ))}
    </ul>
  </section>;
}

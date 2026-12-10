import React, { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { MessageSquare, Clock, CheckCircle2, AlertTriangle, RefreshCw, ShieldAlert, Inbox, History } from 'lucide-react';
import { SmsOutboxQueueTable } from './SmsOutboxQueueTable';

function maskPhone(phone) {
  if (!phone || typeof phone !== 'string') return '—';
  const trimmed = phone.trim();
  if (trimmed === 'PENDING') return 'PENDING';
  if (trimmed.length < 7) return trimmed;
  if (trimmed.startsWith('+992') && trimmed.length === 13) {
    return `${trimmed.slice(0, 7)} *** ${trimmed.slice(9)}`;
  }
  if (trimmed.length >= 10) {
    return `${trimmed.slice(0, 6)} *** ${trimmed.slice(-4)}`;
  }
  return trimmed;
}

const payomReviewLabels = {
  sent: 'Отправлено',
  delivered: 'Доставлено',
  not_accepted: 'Payom не принял SMS'
};

function getDisplayStatus(row) {
  if (row.payom_checked_status) return row.payom_checked_status;
  if (row.status === 'failed' && (
    ['PAYOM_TIMEOUT', 'PAYOM_NETWORK_ERROR', 'PAYOM_HTTP_408'].includes(row.error_code)
    || /^PAYOM_HTTP_5[0-9]{2}$/.test(row.error_code)
  )) return 'delivery_unknown';
  return row.status;
}

function PayomReview({ rowId, onSaved }) {
  const [outcome, setOutcome] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!window.confirm(`Подтверждаете результат сверки в Payom: «${payomReviewLabels[outcome]}»?`)) return;
    setSaving(true);
    setError('');
    try {
      const result = await api.post(`/sms/history/${rowId}/payom-review`, { outcome });
      if (!result.success) throw new Error(result.message || 'Не удалось сохранить результат сверки');
      await onSaved(result.data?.eventReconciled !== false);
    } catch (err) {
      setError(err.message || 'Не удалось сохранить результат сверки');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <select
        aria-label="Результат сверки с Payom"
        value={outcome}
        onChange={event => setOutcome(event.target.value)}
        disabled={saving}
        className="rounded border border-slate-700 bg-slate-950 p-1 text-slate-200"
      >
        <option value="">Результат сверки с Payom</option>
        {Object.entries(payomReviewLabels).map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
      <button type="button" onClick={save} disabled={!outcome || saving}
        className="rounded border border-slate-700 px-2 py-1 hover:bg-slate-800 disabled:opacity-50">
        Сохранить
      </button>
      {error && <span role="alert" className="text-rose-400">{error}</span>}
    </div>
  );
}

export function SmsHistoryTable({ clientId = null, refreshTrigger = 0, onCountChange, onOpenSendModal, defaultTab = null }) {
  const [activeTab, setActiveTab] = useState(defaultTab || (clientId ? 'HISTORY' : 'OUTBOX'));
  const [outboxPendingCount, setOutboxPendingCount] = useState(0);

  const [history, setHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reviewNotice, setReviewNotice] = useState('');

  const fetchHistory = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const endpoint = clientId ? `/sms/history?clientId=${clientId}` : '/sms/history';
      const res = await api.get(endpoint);
      if (res.success && Array.isArray(res.data)) {
        setHistory(res.data);
        if (onCountChange) onCountChange(res.data.length);
      } else {
        setHistory([]);
        if (onCountChange) onCountChange(0);
      }
    } catch (err) {
      console.error('Error fetching SMS history:', err);
      setError('Не удалось загрузить историю SMS');
      if (onCountChange) onCountChange(0);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshAfterReview = async (eventReconciled) => {
    setReviewNotice(eventReconciled ? '' : 'Сверка сохранена. Обновите статус связанного события в очереди SMS.');
    await fetchHistory();
  };

  useEffect(() => {
    if (activeTab === 'HISTORY') {
      fetchHistory();
    }
  }, [clientId, refreshTrigger, activeTab]);

  const getStatusBadge = (status, errorMessage) => {
    switch (status) {
      case 'sent':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Отправлено
          </span>
        );
      case 'delivered':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Доставлено
          </span>
        );
      case 'delivery_unknown':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-400">
            <Clock className="w-3.5 h-3.5" />
            Статус доставки неизвестен
          </span>
        );
      case 'not_accepted':
        return <span className="text-xs text-slate-400">{payomReviewLabels.not_accepted}</span>;
      case 'sending':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Clock className="w-3.5 h-3.5 animate-pulse" />
            Отправляется
          </span>
        );
      case 'queued':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Clock className="w-3.5 h-3.5" />
            В очереди
          </span>
        );
      case 'failed':
        return (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20"
            title={errorMessage ? `Причина: ${errorMessage}` : 'Ошибка отправки'}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Ошибка
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-xs bg-slate-800 text-slate-400">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Section Navigation Tabs */}
      <div className="flex items-center gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('OUTBOX')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'OUTBOX'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <Inbox className="w-4 h-4" />
          <span>Ожидают отправки</span>
          {outboxPendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/30 text-amber-200 text-[10px] font-mono font-extrabold border border-amber-500/40">
              {outboxPendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('HISTORY')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'HISTORY'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <History className="w-4 h-4" />
          <span>История SMS</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'OUTBOX' ? (
        <SmsOutboxQueueTable onCountChange={setOutboxPendingCount} />
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/40">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-white">История SMS сообщений</h3>
                <p className="text-xs text-slate-400">Провайдер Payom.tj • Имя отправителя: TOZON-PLAZA</p>
              </div>
            </div>
            <button
              onClick={fetchHistory}
              disabled={isLoading}
              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Обновить
            </button>
          </div>

          {reviewNotice && <p role="status" className="px-6 py-3 text-sm text-amber-400">{reviewNotice}</p>}
          {/* Body */}
          {isLoading ? (
            <div className="p-8 text-center text-slate-500 text-sm">Загрузка истории...</div>
          ) : error ? (
            <div className="p-6 text-center text-rose-400 text-sm flex items-center justify-center gap-2">
              <ShieldAlert className="w-4 h-4" />
              {error}
            </div>
          ) : history.length === 0 ? (
            <div className="p-8 text-center bg-slate-900/50 space-y-3">
              <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center mx-auto">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-200">SMS сообщений пока нет</h4>
                <p className="text-xs text-slate-400 mt-1">Отправьте клиенту первое сообщение</p>
              </div>
              {onOpenSendModal && (
                <button
                  type="button"
                  onClick={onOpenSendModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 transition shadow-md cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Отправить SMS</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-950/60 text-xs uppercase text-slate-500 border-b border-slate-800">
                  <tr>
                    <th className="px-6 py-3 font-medium">Дата / Время</th>
                    {!clientId && <th className="px-6 py-3 font-medium">Клиент</th>}
                    <th className="px-6 py-3 font-medium">Телефон</th>
                    <th className="px-6 py-3 font-medium">Текст сообщения</th>
                    <th className="px-6 py-3 font-medium">Статус</th>
                    <th className="px-6 py-3 font-medium">Отправитель</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {history.map((row) => {
                    const status = getDisplayStatus(row);
                    return (
                      <tr key={row.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="px-6 py-3.5 text-xs font-mono text-slate-400 whitespace-nowrap">
                          {new Date(row.created_at).toLocaleString('ru-RU')}
                        </td>
                        {!clientId && (
                          <td className="px-6 py-3.5 font-medium text-slate-200 whitespace-nowrap">
                            {row.client_name || '—'}
                          </td>
                        )}
                        <td className="px-6 py-3.5 font-mono text-emerald-400 text-xs whitespace-nowrap" title={row.phone}>
                          {maskPhone(row.phone)}
                        </td>
                        <td className="px-6 py-3.5 text-slate-300 max-w-sm break-words">
                          <p className="line-clamp-3 hover:line-clamp-none transition-all">{row.message}</p>
                          {status === 'delivery_unknown' && (
                            <span className="text-[11px] text-amber-400 block mt-1">
                              Проверьте попытку в Payom перед повторной отправкой.
                            </span>
                          )}
                          {status === 'failed' && row.error_message && (
                            <span className="text-[11px] text-rose-400 block mt-1">
                              Причина: {row.error_message}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-3.5 whitespace-nowrap">
                          {getStatusBadge(status, row.error_message)}
                          {row.payom_checked_status && <span className="mt-1 block text-xs text-slate-400">Сверено в Payom</span>}
                          {row.can_review_payom && <PayomReview rowId={row.id} onSaved={refreshAfterReview} />}
                        </td>
                        <td className="px-6 py-3.5 text-xs text-slate-400 whitespace-nowrap">
                          {row.created_by_name || 'Система'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

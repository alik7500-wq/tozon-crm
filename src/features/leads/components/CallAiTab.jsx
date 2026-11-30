import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../../../api/client';
import { buildTaskDuePayload, formatTaskDueDisplay, getDushanbeToday } from '../../../utils/taskDueTime';
import {
  Sparkles,
  PhoneCall,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Flag,
  CheckSquare,
  ShieldAlert,
  FileText
} from 'lucide-react';

const TASK_TYPES = [
  { value: 'CALL', label: 'Звонок' },
  { value: 'MEETING', label: 'Встреча' },
  { value: 'SHOWING', label: 'Показ' },
  { value: 'FOLLOW_UP', label: 'Повторный контакт' },
  { value: 'OTHER', label: 'Другое' }
];

const STATUS_META = {
  NOT_CONFIGURED: {
    label: 'Не настроено',
    tone: 'bg-slate-100 text-slate-700 border-slate-200',
    description: 'ИИ-анализ звонков не настроен на сервере.'
  },
  NO_RECORDING: {
    label: 'Нет записи',
    tone: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'У выбранного звонка отсутствует аудиозапись у провайдера.'
  },
  QUEUED: {
    label: 'В очереди',
    tone: 'bg-sky-50 text-sky-800 border-sky-200',
    description: 'Задание поставлено в очередь на расшифровку и анализ.'
  },
  PROCESSING: {
    label: 'Обрабатывается',
    tone: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    description: 'Выполняется загрузка аудио, расшифровка и структурированный анализ.'
  },
  READY: {
    label: 'Готово (требует проверки)',
    tone: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    description: 'Результат сформирован ИИ и требует проверки человеком.'
  },
  FAILED: {
    label: 'Ошибка анализа',
    tone: 'bg-rose-50 text-rose-800 border-rose-200',
    description: 'Не удалось завершить анализ звонка.'
  }
};

function formatDushanbeTimestamp(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Asia/Dushanbe',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d) + ' (Asia/Dushanbe)';
}

function formatSegmentTime(seg) {
  if (typeof seg?.start_sec === 'number' && typeof seg?.end_sec === 'number') {
    return `${seg.start_sec.toFixed(1)}с – ${seg.end_sec.toFixed(1)}с`;
  }
  return 'Время не определено';
}

function isUncertainError(err) {
  if (!err?.response) return true;
  const st = err.response.status;
  return st >= 500 || st === 408 || st === 429;
}

function isAuthError(err) {
  const st = err?.response?.status;
  return st === 401 || st === 403;
}

export const CallAiTab = ({ leadId, user, canFlag, isActiveTab, onTaskConfirmed, onShowToast }) => {
  const [calls, setCalls] = useState([]);
  const [callsError, setCallsError] = useState('');
  const [analyses, setAnalyses] = useState([]);
  const [aiConfigured, setAiConfigured] = useState(null);
  const [workerEnabled, setWorkerEnabled] = useState(undefined);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);

  const [enqueuingCallId, setEnqueuingCallId] = useState(null);
  const [retryableCallKeys, setRetryableCallKeys] = useState({});
  const [activeSegmentRef, setActiveSegmentRef] = useState(null);

  const [confirmDraft, setConfirmDraft] = useState(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [confirmedTasksByAnalysis, setConfirmedTasksByAnalysis] = useState({});

  const [flagDraftId, setFlagDraftId] = useState(null);
  const [flagReason, setFlagReason] = useState('');
  const [isFlagging, setIsFlagging] = useState(false);

  const mountedRef = useRef(true);
  const contextEpochRef = useRef(0);
  const accessDeniedRef = useRef(false);

  // Unified refresh coordinator refs
  const latestLoadSeqRef = useRef(0);
  const minValidLoadSeqRef = useRef(0);
  const loadInFlightRef = useRef(false);
  const pendingRefreshRef = useRef(null);
  const activeLoadAbortRef = useRef(null);

  // Per-operation generation IDs so old finally/catch never clears or blocks new context
  const enqueueOpIdRef = useRef(0);
  const confirmOpIdRef = useRef(0);
  const flagOpIdRef = useRef(0);

  // Polling refs
  const pollTimerRef = useRef(null);
  const pollDelayRef = useRef(3000);
  const segmentRefs = useRef({});

  const isContextValid = (epoch) => mountedRef.current && contextEpochRef.current === epoch;

  const clearPollTimer = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const abortActiveLoad = useCallback(() => {
    if (activeLoadAbortRef.current) {
      activeLoadAbortRef.current.abort();
      activeLoadAbortRef.current = null;
    }
  }, []);

  const invalidateAccessForContext = useCallback((epoch, err) => {
    if (!isContextValid(epoch)) return false;
    accessDeniedRef.current = true;
    minValidLoadSeqRef.current = latestLoadSeqRef.current + 1;
    pendingRefreshRef.current = null;
    clearPollTimer();
    abortActiveLoad();

    setAccessDenied(true);
    setAnalyses([]);
    setCalls([]);
    setCallsError('');
    setAiConfigured(null);
    setWorkerEnabled(undefined);
    setConfirmDraft(null);
    setConfirmError('');
    setConfirmedTasksByAnalysis({});
    setFlagDraftId(null);
    setFlagReason('');
    setRetryableCallKeys({});
    setActiveSegmentRef(null);
    setLoading(false);
    setEnqueuingCallId(null);
    setIsConfirming(false);
    setIsFlagging(false);
    setApiError(err?.response?.data?.message || 'Нет доступа к анализам звонков этого лида');
    return true;
  }, [clearPollTimer, abortActiveLoad]);

  const executeLoad = useCallback(async ({ silent = false, explicitRetry = false, epoch = contextEpochRef.current } = {}) => {
    if (!leadId || !isContextValid(epoch)) return;
    if (accessDeniedRef.current && !explicitRetry) return;

    if (explicitRetry) {
      accessDeniedRef.current = false;
      setAccessDenied(false);
    }

    const seq = ++latestLoadSeqRef.current;
    loadInFlightRef.current = true;
    abortActiveLoad();
    const controller = new AbortController();
    activeLoadAbortRef.current = controller;

    if (!silent) {
      setLoading(true);
      setApiError('');
      setCallsError('');
    }

    try {
      const watchAuth = (promise) => promise.catch((err) => {
        if (isAuthError(err)) {
          invalidateAccessForContext(epoch, err);
        }
        throw err;
      });
      const [analysesSettled, callsSettled] = await Promise.allSettled([
        watchAuth(api.get(`/calls/leads/${leadId}/ai-analyses`, { signal: controller.signal })),
        watchAuth(api.get(`/calls/leads/${leadId}`, { signal: controller.signal }))
      ]);

      if (!isContextValid(epoch)) return;

      // Check auth failure FIRST across both responses before applying any data
      const authErr =
        (analysesSettled.status === 'rejected' && isAuthError(analysesSettled.reason) && analysesSettled.reason) ||
        (callsSettled.status === 'rejected' && isAuthError(callsSettled.reason) && callsSettled.reason);
      if (authErr) {
        invalidateAccessForContext(epoch, authErr);
        return;
      }

      if (accessDeniedRef.current || seq < minValidLoadSeqRef.current) {
        return;
      }

      if (analysesSettled.status === 'fulfilled') {
        const payload = analysesSettled.value?.data || analysesSettled.value || {};
        setAiConfigured(Boolean(payload.aiConfigured));
        if (payload.workerEnabled !== undefined) {
          setWorkerEnabled(Boolean(payload.workerEnabled));
        }
        setAnalyses(Array.isArray(payload.analyses) ? payload.analyses : []);
        setAccessDenied(false);
      } else {
        const err = analysesSettled.reason;
        setApiError(err?.response?.data?.message || 'Не удалось загрузить анализы звонков. Повторите попытку.');
      }

      if (callsSettled.status === 'fulfilled') {
        const callsPayload = callsSettled.value?.data || callsSettled.value || {};
        setCalls(Array.isArray(callsPayload.calls) ? callsPayload.calls : []);
        setCallsError('');
      } else {
        const err = callsSettled.reason;
        setCalls([]);
        setCallsError(err?.response?.data?.message || 'Список звонков временно недоступен');
      }
    } finally {
      if (activeLoadAbortRef.current === controller) {
        activeLoadAbortRef.current = null;
      }
      if (isContextValid(epoch)) {
        loadInFlightRef.current = false;
        if (!silent) {
          setLoading(false);
        }
        const queued = pendingRefreshRef.current;
        if (queued && (!accessDeniedRef.current || queued.explicitRetry)) {
          pendingRefreshRef.current = null;
          await executeLoad({ ...queued, epoch });
        }
      }
    }
  }, [leadId, abortActiveLoad, invalidateAccessForContext]);

  const requestRefresh = useCallback(async ({ silent = false, explicitRetry = false } = {}) => {
    const epoch = contextEpochRef.current;
    if (!leadId || !isContextValid(epoch)) return;
    if (accessDeniedRef.current && !explicitRetry) return;

    if (loadInFlightRef.current) {
      if (!silent) {
        // Mark any older in-flight load (like background poll) as stale so it cannot overwrite manual refresh
        minValidLoadSeqRef.current = latestLoadSeqRef.current + 1;
      }
      const prev = pendingRefreshRef.current;
      pendingRefreshRef.current = {
        silent: prev ? (prev.silent && silent) : silent,
        explicitRetry: Boolean(prev?.explicitRetry || explicitRetry)
      };
      return;
    }

    await executeLoad({ silent, explicitRetry, epoch });
  }, [leadId, executeLoad]);

  // Reset all context & operation state on lead/user/tab change and unmount
  useEffect(() => {
    mountedRef.current = true;
    const nextEpoch = contextEpochRef.current + 1;
    contextEpochRef.current = nextEpoch;
    accessDeniedRef.current = false;
    loadInFlightRef.current = false;
    pendingRefreshRef.current = null;
    minValidLoadSeqRef.current = latestLoadSeqRef.current + 1;
    enqueueOpIdRef.current += 1;
    confirmOpIdRef.current += 1;
    flagOpIdRef.current += 1;

    clearPollTimer();
    abortActiveLoad();
    pollDelayRef.current = 3000;

    setCalls([]);
    setCallsError('');
    setAnalyses([]);
    setAiConfigured(null);
    setWorkerEnabled(undefined);
    setLoading(false);
    setApiError('');
    setAccessDenied(false);
    setEnqueuingCallId(null);
    setConfirmDraft(null);
    setIsConfirming(false);
    setConfirmError('');
    setConfirmedTasksByAnalysis({});
    setRetryableCallKeys({});
    setActiveSegmentRef(null);
    setFlagDraftId(null);
    setFlagReason('');
    setIsFlagging(false);

    if (leadId && isActiveTab) {
      executeLoad({ silent: false, explicitRetry: true, epoch: nextEpoch });
    }

    return () => {
      mountedRef.current = false;
      contextEpochRef.current += 1;
      clearPollTimer();
      abortActiveLoad();
    };
  }, [leadId, user?.id, isActiveTab, executeLoad, clearPollTimer, abortActiveLoad]);

  // Safe non-overlapping backoff polling while QUEUED/PROCESSING analyses exist on active tab
  const hasPendingQueue = !accessDenied && analyses.some((a) => a.status === 'QUEUED' || a.status === 'PROCESSING');

  useEffect(() => {
    clearPollTimer();
    if (!isActiveTab || !leadId || !hasPendingQueue) {
      return undefined;
    }

    const epoch = contextEpochRef.current;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled || !isContextValid(epoch)) return;
      pollTimerRef.current = setTimeout(async () => {
        if (cancelled || !isContextValid(epoch)) return;
        await requestRefresh({ silent: true });
        if (cancelled || !isContextValid(epoch)) return;
        pollDelayRef.current = Math.min(15000, Math.round(pollDelayRef.current * 1.5));
        scheduleNext();
      }, pollDelayRef.current);
    };

    scheduleNext();
    return () => {
      cancelled = true;
      clearPollTimer();
    };
  }, [isActiveTab, leadId, user?.id, hasPendingQueue, requestRefresh, clearPollTimer]);

  const handleEnqueueCall = async (call) => {
    if (!call?.id || enqueuingCallId) return;
    const epoch = contextEpochRef.current;
    const opId = ++enqueueOpIdRef.current;
    const stableKey = retryableCallKeys[call.id] || `ai_ui_${leadId}_${call.id}_${Date.now()}`;
    setRetryableCallKeys((prev) => ({ ...prev, [call.id]: stableKey }));
    setEnqueuingCallId(call.id);
    setApiError('');

    try {
      const res = await api.post(`/calls/leads/${leadId}/ai-analyses`, {
        external_call_id: String(call.id),
        idempotency_key: stableKey
      });
      if (!isContextValid(epoch) || opId !== enqueueOpIdRef.current) return;

      const created = res?.data?.analysis || res?.analysis;
      setRetryableCallKeys((prev) => {
        const next = { ...prev };
        delete next[call.id];
        return next;
      });
      if (created) {
        await requestRefresh({ silent: true });
        if (!isContextValid(epoch)) return;
        onShowToast?.(
          created.status === 'QUEUED'
            ? 'Звонок поставлен в очередь ИИ-анализа'
            : `Статус анализа: ${STATUS_META[created.status]?.label || created.status}`
        );
      }
    } catch (err) {
      if (!isContextValid(epoch) || opId !== enqueueOpIdRef.current) return;
      if (isAuthError(err)) {
        invalidateAccessForContext(epoch, err);
        return;
      }

      if (isUncertainError(err)) {
        await requestRefresh({ silent: true });
        if (!isContextValid(epoch)) return;
        setApiError('Ответ сервера не подтверждён. Состояние обновлено; при необходимости повторите с тем же ключом.');
      } else {
        setRetryableCallKeys((prev) => {
          const next = { ...prev };
          delete next[call.id];
          return next;
        });
        setApiError(err?.response?.data?.message || 'Не удалось поставить звонок на анализ');
      }
    } finally {
      if (isContextValid(epoch) && opId === enqueueOpIdRef.current) {
        setEnqueuingCallId(null);
      }
    }
  };

  const openConfirmForm = (analysis) => {
    const step = analysis.suggested_next_step_json || {};
    setConfirmError('');
    setConfirmDraft({
      analysisId: analysis.id,
      type: step.type || 'CALL',
      title: step.title || `Следующий шаг по звонку #${analysis.external_call_id || analysis.id}`,
      dueMode: 'DATETIME',
      date: getDushanbeToday(),
      time: '10:00'
    });
  };

  const handleConfirmSubmit = async (e) => {
    e.preventDefault();
    if (!confirmDraft || isConfirming) return;
    const epoch = contextEpochRef.current;
    const opId = ++confirmOpIdRef.current;
    const targetAnalysisId = confirmDraft.analysisId;
    setIsConfirming(true);
    setConfirmError('');

    try {
      const duePayload = buildTaskDuePayload({
        mode: confirmDraft.dueMode,
        date: confirmDraft.date,
        time: confirmDraft.time
      });
      const res = await api.post(`/calls/ai-analyses/${targetAnalysisId}/confirm-task`, {
        type: confirmDraft.type,
        title: confirmDraft.title.trim(),
        ...duePayload
      });
      if (!isContextValid(epoch) || opId !== confirmOpIdRef.current) return;

      const payload = res?.data || res || {};
      if (payload.task) {
        setConfirmedTasksByAnalysis((prev) => ({
          ...prev,
          [targetAnalysisId]: payload.task
        }));
      }
      setConfirmDraft(null);
      await requestRefresh({ silent: true });
      if (!isContextValid(epoch)) return;
      onTaskConfirmed?.(payload.task);
      onShowToast?.(
        payload.alreadyConfirmed
          ? 'Задача по этому анализу уже была подтверждена ранее'
          : 'Задача подтверждена и создана'
      );
    } catch (err) {
      if (!isContextValid(epoch) || opId !== confirmOpIdRef.current) return;
      if (isAuthError(err)) {
        invalidateAccessForContext(epoch, err);
        return;
      }

      if (isUncertainError(err)) {
        try {
          const checkRes = await api.get(`/calls/ai-analyses/${targetAnalysisId}`);
          if (!isContextValid(epoch) || opId !== confirmOpIdRef.current) return;
          const latest = checkRes?.data?.analysis || checkRes?.analysis;
          if (latest?.confirmed_task_id) {
            setConfirmDraft(null);
            await requestRefresh({ silent: true });
            if (!isContextValid(epoch)) return;
            onShowToast?.(`Задача #${latest.confirmed_task_id} уже подтверждена на сервере`);
            return;
          }
        } catch (readErr) {
          if (!isContextValid(epoch) || opId !== confirmOpIdRef.current) return;
          if (isAuthError(readErr)) {
            invalidateAccessForContext(epoch, readErr);
            return;
          }
        }
        if (!isContextValid(epoch) || opId !== confirmOpIdRef.current) return;
        setConfirmError('Ответ подтверждения не получен. Повторный запрос безопасен и не создаст дубль задачи.');
      } else {
        setConfirmError(err?.response?.data?.message || 'Ошибка подтверждения задачи');
      }
    } finally {
      if (isContextValid(epoch) && opId === confirmOpIdRef.current) {
        setIsConfirming(false);
      }
    }
  };

  const handleFlagSubmit = async (analysisId) => {
    if (!flagReason.trim() || isFlagging) return;
    const epoch = contextEpochRef.current;
    const opId = ++flagOpIdRef.current;
    setIsFlagging(true);
    try {
      await api.post(`/calls/ai-analyses/${analysisId}/flag`, { reason: flagReason.trim() });
      if (!isContextValid(epoch) || opId !== flagOpIdRef.current) return;
      setFlagDraftId(null);
      setFlagReason('');
      await requestRefresh({ silent: true });
      if (!isContextValid(epoch)) return;
      onShowToast?.('Отметка об ошибке ИИ сохранена');
    } catch (err) {
      if (!isContextValid(epoch) || opId !== flagOpIdRef.current) return;
      if (isAuthError(err)) {
        invalidateAccessForContext(epoch, err);
        return;
      }
      setApiError(err?.response?.data?.message || 'Не удалось сохранить отметку ошибки ИИ');
    } finally {
      if (isContextValid(epoch) && opId === flagOpIdRef.current) {
        setIsFlagging(false);
      }
    }
  };

  const focusFragment = (analysisId, refId) => {
    if (!refId) return;
    const key = `${analysisId}:${refId}`;
    setActiveSegmentRef(key);
    segmentRefs.current[key]?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  };

  const renderFragmentLink = (analysisId, refId) => {
    if (!refId) return null;
    return (
      <button
        type="button"
        onClick={() => focusFragment(analysisId, refId)}
        className="ml-1.5 inline-flex items-center rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
      >
        [{refId}]
      </button>
    );
  };

  const analysisByCallId = new Map();
  for (const a of analyses) {
    if (a.external_call_id && !analysisByCallId.has(String(a.external_call_id))) {
      analysisByCallId.set(String(a.external_call_id), a);
    }
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Provider status header (no keys or technical settings exposed) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-purple-600" />
            <span>Анализ звонков ИИ (F-20)</span>
          </div>
          <div className="text-slate-600">
            {aiConfigured === null ? (
              <span>Проверка статуса сервиса...</span>
            ) : !aiConfigured ? (
              <span>ИИ-анализ: <strong>Не настроен на сервере</strong> (ключ или разрешение отключены)</span>
            ) : workerEnabled === false ? (
              <span>ИИ-анализ: <strong>Настроен</strong>, но <strong>обработчик очереди сейчас выключен</strong></span>
            ) : (
              <span>ИИ-анализ: <strong>Настроен</strong></span>
            )}
          </div>
          <div className="text-[11px] text-slate-500">
            Вывод ИИ носит рекомендательный характер и требует проверки человеком. ИИ не изменяет этап, ответственного, договоры и финансы.
          </div>
        </div>
        <button
          type="button"
          onClick={() => requestRefresh({ silent: false, explicitRetry: true })}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Обновить</span>
        </button>
      </div>

      {apiError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 font-semibold text-rose-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{apiError}</span>
        </div>
      )}

      {accessDenied ? null : (
        <>
          {/* Verified Calls List */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 font-bold text-slate-800 flex items-center gap-1.5">
              <PhoneCall className="h-3.5 w-3.5 text-slate-500" />
              <span>Звонки клиента ({calls.length})</span>
            </div>
            {callsError ? (
              <div className="p-4 text-amber-800 bg-amber-50">{callsError}</div>
            ) : calls.length === 0 ? (
              <div className="p-4 text-slate-500">Нет доступных записей звонков за последние 30 дней.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {calls.map((call) => {
                  const linked = analysisByCallId.get(String(call.id));
                  const isBusy = enqueuingCallId === call.id;
                  const hasRetryKey = Boolean(retryableCallKeys[call.id]);
                  const canEnqueue = !linked || linked.status === 'FAILED';
                  return (
                    <div key={call.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-900">
                          {call.direction === 'INCOMING' ? 'Входящий' : 'Исходящий'} · {call.phone || '—'} · {call.duration || 0} сек
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2">
                          <span>{call.start_time ? formatDushanbeTimestamp(call.start_time * 1000) : '—'}</span>
                          <span className={call.recording ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>
                            {call.recording ? 'Запись есть' : 'Нет записи'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {linked && (
                          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${STATUS_META[linked.status]?.tone || 'bg-slate-100'}`}>
                            {STATUS_META[linked.status]?.label || linked.status}
                          </span>
                        )}
                        {canEnqueue && (
                          <button
                            type="button"
                            disabled={Boolean(enqueuingCallId)}
                            onClick={() => handleEnqueueCall(call)}
                            className="rounded-lg bg-purple-600 px-3 py-1.5 font-bold text-white hover:bg-purple-700 disabled:opacity-50"
                          >
                            {isBusy ? 'Отправка...' : hasRetryKey ? 'Повторить постановку' : 'Анализировать звонок'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Analyses List */}
          {loading && analyses.length === 0 ? (
            <div className="text-slate-500">Загрузка анализов...</div>
          ) : analyses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-slate-500">
              Нет сохранённых ИИ-анализов звонков для этого лида.
            </div>
          ) : (
            <div className="space-y-3">
              {analyses.map((item) => {
                const meta = STATUS_META[item.status] || { label: item.status, tone: 'bg-slate-100 text-slate-700', description: '' };
                const isRetryWait = item.status === 'QUEUED' && (item.attempt_count > 0 || item.error_code);
                const segments = Array.isArray(item.transcript_segments_json) ? item.transcript_segments_json : [];
                const fragments = Array.isArray(item.fragments_json) ? item.fragments_json : [];
                const needs = Array.isArray(item.needs_json) ? item.needs_json : [];
                const agreements = Array.isArray(item.agreements_json) ? item.agreements_json : [];
                const objections = Array.isArray(item.objections_json) ? item.objections_json : [];
                const checklist = Array.isArray(item.checklist_json) ? item.checklist_json : [];
                const uncertainties = Array.isArray(item.uncertainties_json) ? item.uncertainties_json : [];
                const limitations = item.limitations_json || item.result_payload_json?.structured?.limitations || null;
                const linkedTask = confirmedTasksByAnalysis[item.id] || null;

                return (
                  <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`rounded-md border px-2 py-0.5 font-bold ${meta.tone}`}>
                          {isRetryWait ? 'Ожидает повтора' : meta.label}
                        </span>
                        {item.external_call_id && (
                          <span className="text-slate-500">Звонок #{item.external_call_id}</span>
                        )}
                      </div>
                      <span className="text-slate-400">Чек-лист: {item.checklist_version || 'v1.0'}</span>
                    </div>

                    {item.status !== 'READY' && (
                      <div className="text-slate-600 space-y-1">
                        <p>{meta.description}</p>
                        {isRetryWait && item.next_retry_at && (
                          <p className="text-sky-800 font-semibold flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            <span>Следующая попытка: {formatDushanbeTimestamp(item.next_retry_at)}</span>
                          </p>
                        )}
                        {(item.error_code || item.last_error) && (
                          <p className="text-rose-700">
                            Причина: {item.error_code ? `[${item.error_code}] ` : ''}{item.last_error || ''}
                          </p>
                        )}
                      </div>
                    )}

                    {item.status === 'READY' && (
                      <div className="space-y-3">
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900 flex items-start gap-2">
                          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                          <span>Требуется проверка человеком. Рекомендации ИИ не меняют этап сделки, ответственного, договоры и финансы.</span>
                        </div>

                        {item.summary && (
                          <div>
                            <div className="font-bold text-slate-900 mb-1">Резюме</div>
                            <p className="text-slate-700">{item.summary}</p>
                          </div>
                        )}

                        {needs.length > 0 && (
                          <div>
                            <div className="font-bold text-slate-900 mb-1">Потребности</div>
                            <ul className="list-disc pl-4 space-y-1 text-slate-700">
                              {needs.map((n, idx) => (
                                <li key={idx}>
                                  {n.text}
                                  {renderFragmentLink(item.id, n.fragment_ref)}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {agreements.length > 0 && (
                          <div>
                            <div className="font-bold text-slate-900 mb-1">Договорённости</div>
                            <ul className="list-disc pl-4 space-y-1 text-slate-700">
                              {agreements.map((a, idx) => (
                                <li key={idx}>
                                  {a.text} ({a.confirmed ? 'подтверждено' : 'требует уточнения'})
                                  {renderFragmentLink(item.id, a.fragment_ref)}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {objections.length > 0 && (
                          <div>
                            <div className="font-bold text-slate-900 mb-1">Возражения</div>
                            <ul className="list-disc pl-4 space-y-1 text-slate-700">
                              {objections.map((o, idx) => (
                                <li key={idx}>
                                  {o.text}
                                  {renderFragmentLink(item.id, o.fragment_ref)}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {item.suggested_next_step_json && (
                          <div className="rounded-lg border border-purple-200 bg-purple-50/60 p-3 space-y-1">
                            <div className="font-bold text-purple-950">Рекомендованный следующий шаг</div>
                            <div className="text-purple-900 font-semibold">
                              {item.suggested_next_step_json.title} ({item.suggested_next_step_json.type})
                              {renderFragmentLink(item.id, item.suggested_next_step_json.fragment_ref)}
                            </div>
                            {item.suggested_next_step_json.rationale && (
                              <div className="text-purple-800">{item.suggested_next_step_json.rationale}</div>
                            )}
                          </div>
                        )}

                        {checklist.length > 0 && (
                          <div>
                            <div className="font-bold text-slate-900 mb-1 flex items-center gap-1">
                              <CheckSquare className="h-3.5 w-3.5 text-slate-500" />
                              <span>Чек-лист</span>
                            </div>
                            <div className="space-y-1">
                              {checklist.map((c, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-2 rounded border border-slate-100 px-2.5 py-1.5">
                                  <span>
                                    {c.item}
                                    {renderFragmentLink(item.id, c.fragment_ref)}
                                  </span>
                                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    c.status === 'DONE'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : c.status === 'MISSED'
                                        ? 'bg-rose-100 text-rose-800'
                                        : 'bg-amber-100 text-amber-800'
                                  }`}>
                                    {c.status}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {(uncertainties.length > 0 || limitations) && (
                          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                            <div className="font-bold text-slate-900">Ограничения и неясности</div>
                            {limitations && (
                              <div className="text-slate-700 space-y-0.5">
                                <div>
                                  Разделение говорящих:{' '}
                                  <strong>{limitations.speaker_diarization_available ? 'Доступно' : 'Не подтверждено'}</strong>
                                </div>
                                <div>{limitations.language_notes}</div>
                              </div>
                            )}
                            {uncertainties.length > 0 && (
                              <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                                {uncertainties.map((u, idx) => (
                                  <li key={idx}>
                                    <strong>{u.area}:</strong> {u.reason}
                                    {renderFragmentLink(item.id, u.fragment_ref)}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}

                        {(segments.length > 0 || fragments.length > 0 || item.transcript_text) && (
                          <div className="space-y-1.5">
                            <div className="font-bold text-slate-900 flex items-center gap-1">
                              <FileText className="h-3.5 w-3.5 text-slate-500" />
                              <span>Расшифровка и фрагменты</span>
                            </div>
                            {segments.length > 0 ? (
                              <div className="max-h-56 overflow-y-auto space-y-1.5 rounded-lg border border-slate-200 p-2.5 bg-slate-50">
                                {segments.map((seg) => {
                                  const key = `${item.id}:${seg.ref_id}`;
                                  const isActive = activeSegmentRef === key;
                                  return (
                                    <div
                                      key={seg.ref_id}
                                      ref={(el) => { segmentRefs.current[key] = el; }}
                                      data-segment-ref={seg.ref_id}
                                      className={`rounded p-2 transition ${isActive ? 'bg-indigo-100 ring-1 ring-indigo-400' : 'bg-white'}`}
                                    >
                                      <div className="text-[10px] font-bold text-slate-500">
                                        {seg.ref_id} · {formatSegmentTime(seg)}
                                      </div>
                                      <div className="text-slate-800">{seg.text}</div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="rounded-lg border border-slate-200 p-2.5 bg-slate-50 text-slate-700">
                                <div className="text-[10px] text-slate-500 mb-1">Время не определено</div>
                                <div>{item.transcript_text}</div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Human Task Confirmation & Flag Actions */}
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      {item.status === 'READY' && item.confirmed_task_id && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-900 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>
                            Подтверждена задача <strong>#{item.confirmed_task_id}</strong>
                            {linkedTask ? `: ${linkedTask.title} · ${formatTaskDueDisplay(linkedTask)}` : ''}
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {item.status === 'READY' && !item.confirmed_task_id && (
                          <button
                            type="button"
                            onClick={() => openConfirmForm(item)}
                            className="rounded-lg bg-purple-600 px-3 py-1.5 text-white font-bold hover:bg-purple-700"
                          >
                            Подтвердить следующий шаг
                          </button>
                        )}

                        {canFlag && !item.flagged_incorrect && (
                          <button
                            type="button"
                            onClick={() => {
                              setFlagDraftId(item.id);
                              setFlagReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-rose-700 font-bold hover:bg-rose-50"
                          >
                            <Flag className="h-3.5 w-3.5" />
                            <span>Отметить ошибку ИИ</span>
                          </button>
                        )}

                        {item.flagged_incorrect && (
                          <span className="text-rose-700 font-semibold">
                            Отмечено как неточное: {item.flagged_reason || 'Без комментария'}
                          </span>
                        )}
                      </div>

                      {/* Editable Confirmation Form */}
                      {confirmDraft?.analysisId === item.id && (
                        <form onSubmit={handleConfirmSubmit} className="rounded-xl border border-purple-200 bg-purple-50/40 p-3 space-y-2.5">
                          <div className="font-bold text-slate-900">Подтверждение создания задачи (Asia/Dushanbe)</div>
                          {confirmError && (
                            <div className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 font-semibold">
                              {confirmError}
                            </div>
                          )}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <select
                              aria-label="Тип задачи"
                              value={confirmDraft.type}
                              onChange={(e) => setConfirmDraft({ ...confirmDraft, type: e.target.value })}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                            >
                              {TASK_TYPES.map((t) => (
                                <option key={t.value} value={t.value}>{t.label}</option>
                              ))}
                            </select>
                            <select
                              aria-label="Режим срока"
                              value={confirmDraft.dueMode}
                              onChange={(e) => setConfirmDraft({ ...confirmDraft, dueMode: e.target.value })}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                            >
                              <option value="DATETIME">Точная дата и время</option>
                              <option value="DATE_ONLY">Только дата (до 18:00)</option>
                            </select>
                          </div>
                          <input
                            type="text"
                            required
                            aria-label="Заголовок задачи"
                            value={confirmDraft.title}
                            onChange={(e) => setConfirmDraft({ ...confirmDraft, title: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <input
                              type="date"
                              required
                              aria-label="Дата срока"
                              value={confirmDraft.date}
                              onChange={(e) => setConfirmDraft({ ...confirmDraft, date: e.target.value })}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                            />
                            {confirmDraft.dueMode === 'DATETIME' && (
                              <input
                                type="time"
                                required
                                aria-label="Время срока"
                                value={confirmDraft.time}
                                onChange={(e) => setConfirmDraft({ ...confirmDraft, time: e.target.value })}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                              />
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="submit"
                              disabled={isConfirming}
                              className="rounded-lg bg-purple-600 px-3 py-1.5 font-bold text-white hover:bg-purple-700 disabled:opacity-50"
                            >
                              {isConfirming ? 'Создание...' : 'Создать задачу'}
                            </button>
                            <button
                              type="button"
                              disabled={isConfirming}
                              onClick={() => setConfirmDraft(null)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700"
                            >
                              Отмена
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Flag Reason Form */}
                      {flagDraftId === item.id && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-2">
                          <input
                            type="text"
                            placeholder="Укажите причину неточности ИИ"
                            value={flagReason}
                            onChange={(e) => setFlagReason(e.target.value)}
                            className="w-full rounded-lg border border-rose-200 bg-white px-2.5 py-1.5"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isFlagging || !flagReason.trim()}
                              onClick={() => handleFlagSubmit(item.id)}
                              className="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white disabled:opacity-50"
                            >
                              {isFlagging ? 'Сохранение...' : 'Сохранить отметку'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setFlagDraftId(null)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700"
                            >
                              Отмена
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};

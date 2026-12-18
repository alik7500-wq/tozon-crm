import React, { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { ShieldCheck, Play, Power, Edit2, Plus, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';

const EMPTY_FORM = {
  id: null,
  version: 1,
  name: '',
  project_id: '',
  source_code: '',
  event_type: 'LEAD_CREATED',
  action_type: 'CREATE_TASK',
  stage: '',
  min_budget_minor: '',
  channel: '',
  outcome: '',
  comm_event_type: '',
  sla_minutes: '60',
  title: '',
  message: ''
};

export const CrmRulesPanel = () => {
  const [rules, setRules] = useState([]);
  const [executions, setExecutions] = useState([]);
  const [projects, setProjects] = useState([]);
  const [allowedEvents, setAllowedEvents] = useState(['LEAD_CREATED', 'LEAD_IMPORTED', 'LEAD_ASSIGNED', 'LEAD_STAGE_CHANGED', 'LEAD_LOST', 'COMMUNICATION_LOGGED']);
  const [allowedActions, setAllowedActions] = useState(['CREATE_TASK', 'IN_APP_NOTIFICATION']);
  const [form, setForm] = useState(EMPTY_FORM);
  const [previewResult, setPreviewResult] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = async ({ preserveError = false } = {}) => {
    setIsLoading(true);
    if (!preserveError) setError('');
    try {
      const [rulesRes, projRes] = await Promise.all([
        api.get('/automation/crm-rules'),
        api.get('/projects').catch(() => ({ data: { data: [] } }))
      ]);
      const payload = rulesRes.data?.data || rulesRes.data || {};
      setRules(payload.rules || []);
      setExecutions(payload.executions || []);
      if (Array.isArray(payload.allowedEvents)) setAllowedEvents(payload.allowedEvents);
      if (Array.isArray(payload.allowedActions)) setAllowedActions(payload.allowedActions);
      const projList = projRes.data?.data?.projects || projRes.data?.data || projRes.data?.projects || [];
      setProjects(Array.isArray(projList) ? projList : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Не удалось загрузить правила автоматизации CRM');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const buildPayload = () => {
    const conditions_json = {};
    if (form.stage) conditions_json.stage = form.stage;
    if (form.min_budget_minor !== '') conditions_json.min_budget_minor = Number(form.min_budget_minor);
    if (form.channel) conditions_json.channel = form.channel;
    if (form.outcome) conditions_json.outcome = form.outcome;
    if (form.comm_event_type) conditions_json.comm_event_type = form.comm_event_type;

    const action_params_json = {};
    if (form.action_type === 'CREATE_TASK') {
      if (form.sla_minutes) action_params_json.sla_minutes = Number(form.sla_minutes);
      if (form.title) action_params_json.title = form.title;
    } else if (form.action_type === 'IN_APP_NOTIFICATION') {
      if (form.title) action_params_json.title = form.title;
      if (form.message) action_params_json.message = form.message;
    }

    return {
      name: form.name,
      project_id: form.project_id ? Number(form.project_id) : null,
      source_code: form.source_code || null,
      event_type: form.event_type,
      conditions_json,
      action_type: form.action_type,
      action_params_json,
      expected_version: form.id ? form.version : undefined
    };
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = buildPayload();
      if (form.id) {
        const res = await api.put(`/automation/crm-rules/${form.id}`, payload);
        const updated = res.data?.data?.rule;
        setNotice(
          res.data?.data?.requiresReEnable
            ? `Правило #${updated?.id} обновлено (v${updated?.version}) и переведено в выключенное состояние до повторного включения.`
            : `Правило #${updated?.id} обновлено (v${updated?.version}).`
        );
      } else {
        const res = await api.post('/automation/crm-rules', payload);
        const created = res.data?.data?.rule;
        setNotice(`Правило #${created?.id} сохранено выключенным. Выполните предпросмотр и включите его явно.`);
      }
      setForm(EMPTY_FORM);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Ошибка сохранения правила');
      if (err.response?.status === 409) {
        await loadData({ preserveError: true });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreview = async (rule) => {
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/automation/crm-rules/${rule.id}/preview`, { simulatedEvent: {} });
      setPreviewResult({ ruleName: rule.name, ...(res.data?.data || res.data) });
    } catch (err) {
      setError(err.response?.data?.message || 'Ошибка предпросмотра правила');
    }
  };

  const handleToggle = async (rule) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/automation/crm-rules/${rule.id}/toggle`, {
        is_enabled: !rule.is_enabled,
        expected_version: rule.version
      });
      setNotice(`Правило #${rule.id} ${!rule.is_enabled ? 'включено' : 'выключено'}.`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Ошибка переключения статуса правила');
      if (err.response?.status === 409) {
        await loadData({ preserveError: true });
      }
    }
  };

  const handleEdit = (rule) => {
    const cond = rule.conditions_json || {};
    const params = rule.action_params_json || {};
    setForm({
      id: rule.id,
      version: rule.version || 1,
      name: rule.name || '',
      project_id: rule.project_id ? String(rule.project_id) : '',
      source_code: rule.source_code || '',
      event_type: rule.event_type || 'LEAD_CREATED',
      action_type: rule.action_type || 'CREATE_TASK',
      stage: cond.stage || '',
      min_budget_minor: cond.min_budget_minor ?? '',
      channel: cond.channel || '',
      outcome: cond.outcome || '',
      comm_event_type: cond.comm_event_type || '',
      sla_minutes: params.sla_minutes ? String(params.sla_minutes) : '60',
      title: params.title || '',
      message: params.message || ''
    });
  };

  const projectNameById = (pid) => {
    if (!pid) return 'Все проекты';
    const found = projects.find((p) => Number(p.id) === Number(pid));
    return found ? found.name : `Проект #${pid}`;
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-indigo-600 mt-0.5 shrink-0" />
        <div className="text-xs text-indigo-950 space-y-1">
          <p className="font-bold">Правила автоматизации CRM (`crm_automation_rules`)</p>
          <p>Новые правила создаются выключенными. Сохранение и предпросмотр не включают правило и не создают задач, уведомлений или записей в журнале.</p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Create / Edit Rule Form */}
      <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            {form.id ? `Редактирование правила #${form.id} (v${form.version})` : 'Новое правило автоматизации'}
          </h3>
          {form.id && (
            <button type="button" onClick={() => setForm(EMPTY_FORM)} className="text-xs font-semibold text-slate-500 hover:underline">
              Отменить редактирование
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="Название правила"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <select
            aria-label="Событие"
            value={form.event_type}
            onChange={(e) => setForm({ ...form, event_type: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          >
            {allowedEvents.map((ev) => <option key={ev} value={ev}>{ev}</option>)}
          </select>
          <select
            aria-label="Действие"
            value={form.action_type}
            onChange={(e) => setForm({ ...form, action_type: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          >
            {allowedActions.map((act) => <option key={act} value={act}>{act}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            aria-label="Проект"
            value={form.project_id}
            onChange={(e) => setForm({ ...form, project_id: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">Все проекты</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input
            type="text"
            placeholder="Источник (например INSTAGRAM)"
            value={form.source_code}
            onChange={(e) => setForm({ ...form, source_code: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            placeholder="Этап (например QUALIFIED)"
            value={form.stage}
            onChange={(e) => setForm({ ...form, stage: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="number"
            min="0"
            placeholder="Мин. бюджет (minor)"
            value={form.min_budget_minor}
            onChange={(e) => setForm({ ...form, min_budget_minor: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="Заголовок задачи / уведомления"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
          {form.action_type === 'CREATE_TASK' ? (
            <input
              type="number"
              min="1"
              placeholder="SLA (минут)"
              value={form.sla_minutes}
              onChange={(e) => setForm({ ...form, sla_minutes: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          ) : (
            <input
              type="text"
              placeholder="Текст уведомления"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isSaving ? 'Сохранение...' : (form.id ? 'Сохранить изменения (выкл.)' : 'Создать (выключенным)')}</span>
          </button>
        </div>
      </form>

      {/* Preview Result */}
      {previewResult && (
        <div className={`rounded-2xl border p-4 space-y-1.5 text-xs ${previewResult.truncated ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-sky-200 bg-sky-50 text-sky-950'}`}>
          <p className="font-bold">
            Предпросмотр «{previewResult.ruleName}» (v{previewResult.version}) — без побочных эффектов ({previewResult.sideEffects})
          </p>
          {previewResult.truncated ? (
            <p className="font-semibold text-amber-900">
              {previewResult.warning || `Режим выборки (SAMPLE): проверено ${previewResult.evaluated ?? previewResult.totalEvaluated} из ${previewResult.total} лидов. Совпадений в выборке: ${previewResult.matchedInSample ?? 0} (это не полный итог).`}
            </p>
          ) : (
            <p>
              Оценка текущих лидов и моделируемого события ({previewResult.previewScope}): проверено {previewResult.evaluated ?? previewResult.totalEvaluated}{typeof previewResult.total === 'number' ? ` из ${previewResult.total}` : ''}, сработает на <strong>{previewResult.estimatedAffectedCount ?? previewResult.matchedInSample ?? 0}</strong>, пропущено {previewResult.wouldSkipCount}.
            </p>
          )}
          {previewResult.skipReasons && Object.keys(previewResult.skipReasons).length > 0 && (
            <p className="text-[11px] opacity-80">
              Причины пропуска: {Object.entries(previewResult.skipReasons).map(([k, v]) => `${k}: ${v}`).join(', ')}
            </p>
          )}
          {previewResult.missingEventFields?.length > 0 && (
            <p className="text-amber-800 font-semibold">
              Недостающие данные события (не подменяются догадками): {previewResult.missingEventFields.join(', ')}
            </p>
          )}
        </div>
      )}

      {/* Rules List */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Список правил ({rules.length})</h3>
          {isLoading && <span className="text-xs text-slate-400">Загрузка...</span>}
        </div>
        <div className="divide-y divide-slate-100">
          {rules.length === 0 && !isLoading && (
            <p className="p-5 text-xs text-slate-500">Правила автоматизации не созданы.</p>
          )}
          {rules.map((r) => (
            <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">#{r.id} · {r.name}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${r.is_enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                    {r.is_enabled ? 'Включено' : 'Выключено'}
                  </span>
                  <span className="text-[11px] text-slate-400">v{r.version}</span>
                </div>
                <p className="text-xs text-slate-600">
                  {projectNameById(r.project_id)} · Событие: {r.event_type} · Действие: {r.action_type}
                  {r.source_code ? ` · Источник: ${r.source_code}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePreview(r)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                >
                  <Play className="h-3 w-3" /> Предпросмотр
                </button>
                <button
                  type="button"
                  onClick={() => handleEdit(r)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit2 className="h-3 w-3" /> Изменить
                </button>
                <button
                  type="button"
                  onClick={() => handleToggle(r)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    r.is_enabled
                      ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  <Power className="h-3 w-3" /> {r.is_enabled ? 'Выключить' : 'Включить'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Execution Log */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center gap-2">
          <Clock className="h-4 w-4 text-slate-400" />
          <h3 className="text-sm font-bold text-slate-900">Журнал выполнения ({executions.length})</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {executions.length === 0 && (
            <p className="p-5 text-xs text-slate-500">Записей выполнения пока нет.</p>
          )}
          {executions.map((ex) => (
            <div key={ex.id} className="px-5 py-2.5 flex items-center justify-between text-xs">
              <div>
                <span className="font-bold text-slate-800">Правило #{ex.rule_id}</span>
                {ex.lead_id && <span className="ml-2 text-slate-500">Лид #{ex.lead_id}</span>}
                <span className="ml-2 text-slate-400">{ex.event_key}</span>
                {(ex.reason || ex.error_message) && (
                  <span className="ml-2 text-slate-600">({ex.reason || ex.error_message})</span>
                )}
              </div>
              <span className={`rounded-full px-2 py-0.5 font-bold ${
                ex.status === 'EXECUTED'
                  ? 'bg-emerald-100 text-emerald-800'
                  : ex.status === 'SKIPPED'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800'
              }`}>
                {ex.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

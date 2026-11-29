import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../api/client';
import { X, Search, Users, ArrowLeftRight, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';

export const ContactMergeModal = ({ isOpen, onClose, initialContactId = null, onMerged }) => {
  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState([]);
  const [selectedContactId, setSelectedContactId] = useState(initialContactId);
  const [duplicatesData, setDuplicatesData] = useState(null);
  const [preview, setPreview] = useState(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const idempotencyKeyRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setSearch('');
      setContacts([]);
      setSelectedContactId(initialContactId);
      setDuplicatesData(null);
      setPreview(null);
      setConfirmChecked(false);
      setError('');
      setSuccessMessage('');
      idempotencyKeyRef.current = null;
      return;
    }
    setSelectedContactId(initialContactId);
    if (initialContactId) {
      loadDuplicates(initialContactId);
    } else {
      loadContacts('');
    }
  }, [isOpen, initialContactId]);

  const loadContacts = async (query) => {
    setIsLoading(true);
    setError('');
    try {
      const res = await api.get('/contacts', { params: { search: query, limit: 30 } });
      setContacts(res.data?.data?.contacts || res.data?.contacts || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Не удалось загрузить список контактов');
    } finally {
      setIsLoading(false);
    }
  };

  const loadDuplicates = async (contactId) => {
    setIsLoading(true);
    setError('');
    setPreview(null);
    setConfirmChecked(false);
    idempotencyKeyRef.current = null;
    try {
      const res = await api.get(`/contacts/${contactId}/duplicates`);
      const data = res.data?.data || res.data;
      setSelectedContactId(contactId);
      setDuplicatesData(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Не удалось найти возможные дубли контакта');
    } finally {
      setIsLoading(false);
    }
  };

  const loadPreview = async (primaryId, sourceId) => {
    setIsLoading(true);
    setError('');
    setConfirmChecked(false);
    idempotencyKeyRef.current = `merge_${primaryId}_${sourceId}_${Date.now()}`;
    try {
      const res = await api.post('/contacts/merge-preview', {
        primary_contact_id: primaryId,
        source_contact_id: sourceId
      });
      setPreview(res.data?.data || res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Не удалось построить предпросмотр объединения');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmMerge = async () => {
    if (!preview || !confirmChecked || isMerging) return;
    setIsMerging(true);
    setError('');
    try {
      const key = idempotencyKeyRef.current || `merge_${preview.primary_contact.id}_${preview.source_contact.id}_${Date.now()}`;
      idempotencyKeyRef.current = key;
      await api.post('/contacts/merge', {
        primary_contact_id: preview.primary_contact.id,
        source_contact_id: preview.source_contact.id,
        expected_primary_version: preview.expected_primary_version,
        expected_source_version: preview.expected_source_version,
        expected_preview_hash: preview.preview_hash || null,
        idempotency_key: key,
        confirm: true
      });
      setSuccessMessage(`Контакты #${preview.primary_contact.id} и #${preview.source_contact.id} успешно объединены.`);
      setPreview(null);
      setConfirmChecked(false);
      if (onMerged) onMerged();
    } catch (err) {
      const msg = err.response?.data?.message || 'Ошибка объединения контактов';
      setError(msg);
      if (err.response?.status === 409) {
        setConfirmChecked(false);
      }
    } finally {
      setIsMerging(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-slate-900">Поиск и объединение дублей контактов</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <div className="flex-1">
                <p>{error}</p>
                {preview && (
                  <button
                    type="button"
                    onClick={() => loadPreview(preview.primary_contact.id, preview.source_contact.id)}
                    className="mt-1 text-xs font-bold underline"
                  >
                    Обновить предпросмотр
                  </button>
                )}
              </div>
            </div>
          )}

          {successMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {!selectedContactId && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Поиск контакта по имени, телефону или ID..."
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => loadContacts(search)}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Найти
                </button>
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 max-h-72 overflow-y-auto">
                {contacts.length === 0 && !isLoading && (
                  <p className="p-4 text-sm text-slate-500">Контакты не найдены.</p>
                )}
                {contacts.map((c) => (
                  <div key={c.id} className="flex items-center justify-between p-3 hover:bg-slate-50">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">#{c.id} · {c.full_name}</p>
                      <p className="text-xs text-slate-500">{c.phone || 'Без телефона'} · Лидов: {c.leads_count ?? 0}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadDuplicates(c.id)}
                      className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Найти дубли
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedContactId && duplicatesData && !preview && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">Выбранный контакт</p>
                  <p className="text-sm font-bold text-slate-900">
                    #{duplicatesData.target_contact.id} · {duplicatesData.target_contact.full_name}
                  </p>
                  <p className="text-xs text-slate-600">
                    {duplicatesData.target_contact.phone || 'Без телефона'}
                    {duplicatesData.target_contact.external_contact_id ? ` · IG: ${duplicatesData.target_contact.external_contact_id}` : ''}
                  </p>
                </div>
                {!initialContactId && (
                  <button
                    type="button"
                    onClick={() => { setSelectedContactId(null); setDuplicatesData(null); }}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    Выбрать другой контакт
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-800">Возможные дубли ({duplicatesData.candidates.length})</h3>
                {duplicatesData.candidates.length === 0 && (
                  <p className="rounded-xl border border-slate-200 p-4 text-sm text-slate-500">Возможных дублей не найдено.</p>
                )}
                {duplicatesData.candidates.map((cand) => (
                  <div key={cand.contact.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900">#{cand.contact.id} · {cand.contact.full_name}</span>
                        {cand.hint_only ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Подсказка: совпадение имени
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            Совпадение: {cand.reasons.join(', ')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        {cand.contact.phone || 'Без телефона'} · Лидов: {cand.leads_count}
                        {cand.projects?.length > 0 ? ` · Проекты: ${cand.projects.join(', ')}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadPreview(duplicatesData.target_contact.id, cand.contact.id)}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      Предпросмотр
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {preview && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="text-xs font-semibold text-slate-600 hover:underline"
                >
                  ← Назад к списку дублей
                </button>
                <button
                  type="button"
                  onClick={() => loadPreview(preview.source_contact.id, preview.primary_contact.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Поменять основной / присоединяемый
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                  <p className="text-xs font-bold uppercase text-emerald-700">Основной контакт (остаётся ACTIVE)</p>
                  <p className="text-sm font-bold text-slate-900 mt-1">#{preview.primary_contact.id} · {preview.primary_contact.full_name}</p>
                  <p className="text-xs text-slate-600">{preview.primary_contact.phone || 'Без телефона'} · v{preview.expected_primary_version}</p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                  <p className="text-xs font-bold uppercase text-amber-800">Присоединяемый (станет MERGED alias)</p>
                  <p className="text-sm font-bold text-slate-900 mt-1">#{preview.source_contact.id} · {preview.source_contact.full_name}</p>
                  <p className="text-xs text-slate-600">{preview.source_contact.phone || 'Без телефона'} · v{preview.expected_source_version}</p>
                </div>
              </div>

              {preview.conflicting_fields?.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
                  <p className="text-xs font-bold text-amber-900 flex items-center gap-1">
                    <ShieldAlert className="h-4 w-4" /> Конфликтующие поля (не перезаписываются)
                  </p>
                  {preview.conflicting_fields.map((cf) => (
                    <p key={cf.field} className="text-xs text-amber-800">
                      {cf.field}: {cf.primary_value || '—'} vs {cf.source_value || '—'} ({cf.resolution})
                    </p>
                  ))}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                <p className="text-xs font-bold uppercase text-slate-500">Точный перечень изменений</p>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                  {preview.changes.map((ch, idx) => (
                    <li key={idx}>{ch}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                <p className="text-xs font-bold uppercase text-slate-500">Связанные лиды ({preview.linked_leads.length})</p>
                {preview.linked_leads.map((l) => (
                  <div key={l.id} className="flex items-center justify-between text-xs text-slate-700 border-t border-slate-100 pt-1">
                    <span>Лид #{l.id} · {l.project_name || 'Без проекта'} · {l.stage || l.status}</span>
                    {l.has_signed_deal && (
                      <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-semibold text-indigo-800">SIGNED договор сохранён</span>
                    )}
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                />
                Я проверил предпросмотр и подтверждаю ручное объединение контактов
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  disabled={!confirmChecked || isMerging}
                  onClick={handleConfirmMerge}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {isMerging ? 'Объединение...' : 'Объединить контакты'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

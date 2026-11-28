import React, { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { useModalDismiss } from '../../hooks/useModalDismiss';
import { formatContractNumber } from '../../utils/formatters';
import { SendSmsModal } from '../../components/sms/SendSmsModal';
import { SmsHistoryTable } from '../../components/sms/SmsHistoryTable';
import { useAuth } from '../auth/AuthContext';
import { AssignLeadModal } from './AssignLeadModal';
import { FirstContactModal } from './FirstContactModal';
import { ContactMergeModal } from '../contacts/ContactMergeModal';
import { ApartmentDetailModal } from '../apartments/ApartmentDetailModal';
import { CommercialOfferModal } from '../apartments/components/CommercialOfferModal';
import { ReserveApartmentModal } from '../apartments/ReserveApartmentModal';
import {
  X,
  User,
  Phone,
  Building2,
  Calendar,
  DollarSign,
  FileText,
  MessageSquare,
  Send,
  Edit2,
  Clock,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  FileCheck,
  ChevronRight,
  Sparkles,
  Layers,
  Check,
  Trash2,
  PhoneCall,
  UserCheck,
  History,
  Heart,
  Home,
  ArrowRight
} from 'lucide-react';

export const LeadDrawer = ({ isOpen, onClose, leadId, onLeadUpdated, onEditLead }) => {
  const [lead, setLead] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useAuth();
  const canAssign = user && ['ADMIN', 'DIRECTOR'].includes(user.role);

  const [activeTab, setActiveTab] = useState('notes'); // 'notes', 'interests', 'history', 'info', 'deals', 'sms'
  const [newNote, setNewNote] = useState('');
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [isSmsModalOpen, setIsSmsModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isContactMergeOpen, setIsContactMergeOpen] = useState(false);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [smsRefreshTrigger, setSmsRefreshTrigger] = useState(0);
  const [smsCount, setSmsCount] = useState(0);
  const [aiAnalyses, setAiAnalyses] = useState([]);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  // Unit interests states & modals
  const [selectedDetailUnitId, setSelectedDetailUnitId] = useState(null);
  const [offerModalUnit, setOfferModalUnit] = useState(null);
  const [reserveModalUnit, setReserveModalUnit] = useState(null);
  const [isDeletingInterestUnitId, setIsDeletingInterestUnitId] = useState(null);
  const [unitAlternatives, setUnitAlternatives] = useState({});
  const [loadingAlternativesUnitId, setLoadingAlternativesUnitId] = useState(null);

  const fetchAlternatives = async (unitId) => {
    try {
      setLoadingAlternativesUnitId(unitId);
      const res = await api.get(`/inventory/units/${unitId}/alternatives`);
      const list = res.data?.alternatives || res.alternatives || [];
      setUnitAlternatives(prev => ({ ...prev, [unitId]: list }));
    } catch (err) {
      console.warn('Failed to load alternatives:', err);
    } finally {
      setLoadingAlternativesUnitId(null);
    }
  };

  const { requestClose } = useModalDismiss({
    isOpen: Boolean(isOpen && leadId),
    onClose,
    isDirty: Boolean(newNote.trim()),
    confirmMessage: 'У вас есть введенная, но не отправленная заметка. Вы действительно хотите закрыть окно?'
  });

  const fetchLeadDetails = async () => {
    if (!leadId) return;
    setIsLoading(true);
    try {
      const res = await api.get(`/leads/${leadId}`);
      const data = res.data?.lead || res.lead || res;
      setLead(data);
    } catch (err) {
      console.error('Ошибка загрузки лида:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchAiAnalyses = async () => {
    if (!leadId) return;
    setAiLoading(true);
    try {
      const res = await api.get(`/calls/leads/${leadId}/ai-analyses`);
      setAiConfigured(Boolean(res.data?.aiConfigured));
      setAiAnalyses(res.data?.analyses || []);
    } catch {
      setAiConfigured(false);
      setAiAnalyses([]);
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && leadId) {
      fetchLeadDetails();
      fetchAiAnalyses();
      setToastMessage('');
    }
  }, [isOpen, leadId]);

  if (!isOpen || !leadId) return null;

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const getStatusName = (status) => {
    switch (status) {
      case 'NEW': return 'Новый';
      case 'IN_PROGRESS': return 'В работе';
      case 'NEGOTIATION': return 'Переговоры';
      case 'WON': return 'Сделка (WON)';
      case 'LOST': return 'Отказ (LOST)';
      default: return status;
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!lead || (lead.stage || lead.status) === newStatus) return;

    let lostReason = null;
    let comment = null;
    if (newStatus === 'LOST') {
      const code = window.prompt('Укажите код причины отказа (PRICE, LOCATION, PAYMENT_TERMS, NO_RESPONSE, CHOSE_COMPETITOR, NOT_READY, OTHER):', 'PRICE');
      if (!code) return;
      lostReason = code.trim().toUpperCase();
      if (lostReason === 'OTHER') {
        comment = window.prompt('Обязательный комментарий для причины «Другое»:', '');
        if (!comment || !comment.trim()) return;
      }
    }

    const prevStatus = lead.status;
    const prevStage = lead.stage;
    // Optimistic UI update
    setLead((prev) => ({ ...prev, status: newStatus, stage: newStatus }));
    setIsUpdatingStatus(true);

    try {
      const res = await api.patch(`/leads/${leadId}/status`, {
        status: newStatus,
        stage: newStatus,
        lost_reason: lostReason,
        comment,
        version: lead.version
      });
      const updatedLead = res.data?.lead || res.lead || res;
      if (updatedLead && updatedLead.id) {
        setLead((prev) => ({ ...prev, ...updatedLead }));
      }
      showToast(`✓ Стадия воронки изменена на «${getStatusName(newStatus)}»`);
      if (onLeadUpdated) onLeadUpdated();
    } catch (err) {
      if (err?.status === 409 && err?.response?.data?.data?.current) {
        setLead(err.response.data.data.current);
        showToast('Карточка была изменена другим пользователем — данные обновлены');
      } else {
        setLead((prev) => ({ ...prev, status: prevStatus, stage: prevStage }));
        alert(err.message || 'Ошибка обновления стадии воронки');
      }
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleAddNote = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!newNote || !newNote.trim()) return;

    const noteBody = newNote.trim();
    setIsAddingNote(true);

    try {
      const res = await api.post(`/leads/${leadId}/notes`, { body: noteBody });
      const savedNote = res.data?.note || res.note || res;

      const fullNote = savedNote && savedNote.id ? savedNote : {
        id: Date.now(),
        lead_id: leadId,
        body: noteBody,
        author_name: 'Менеджер',
        created_at: new Date().toISOString(),
      };

      setLead((prev) => ({
        ...prev,
        notes_list: [fullNote, ...(prev?.notes_list || [])],
      }));
      setNewNote('');
      showToast('✓ Заметка успешно добавлена в историю!');
      if (onLeadUpdated) onLeadUpdated();
    } catch (err) {
      alert(err.message || 'Ошибка добавления заметки');
    } finally {
      setIsAddingNote(false);
    }
  };

  const handleQuickChip = (text) => {
    setNewNote((prev) => (prev ? `${prev} • ${text}` : text));
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'NEW':
        return { label: 'Новый', bg: 'bg-blue-50 text-blue-700 border-blue-200' };
      case 'IN_PROGRESS':
        return { label: 'В работе', bg: 'bg-amber-50 text-amber-700 border-amber-200' };
      case 'NEGOTIATION':
        return { label: 'Переговоры', bg: 'bg-purple-50 text-purple-700 border-purple-200' };
      case 'WON':
        return { label: 'Сделка (WON)', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 'LOST':
        return { label: 'Отказ (LOST)', bg: 'bg-rose-50 text-rose-700 border-rose-200' };
      default:
        return { label: status, bg: 'bg-slate-50 text-slate-700 border-slate-200' };
    }
  };

  const stages = [
    {
      key: 'NEW',
      label: 'Новый',
      normalClass: 'bg-blue-50/70 border-blue-200 text-blue-800 hover:bg-blue-100 hover:border-blue-400',
      activeClass: 'bg-blue-600 border-blue-600 text-white shadow-md ring-2 ring-blue-300',
    },
    {
      key: 'IN_PROGRESS',
      label: 'В работе',
      normalClass: 'bg-amber-50/70 border-amber-200 text-amber-800 hover:bg-amber-100 hover:border-amber-400',
      activeClass: 'bg-amber-500 border-amber-500 text-white shadow-md ring-2 ring-amber-300',
    },
    {
      key: 'NEGOTIATION',
      label: 'Переговоры',
      normalClass: 'bg-purple-50/70 border-purple-200 text-purple-800 hover:bg-purple-100 hover:border-purple-400',
      activeClass: 'bg-purple-600 border-purple-600 text-white shadow-md ring-2 ring-purple-300',
    },
    {
      key: 'WON',
      label: 'Сделка',
      normalClass: 'bg-emerald-50/70 border-emerald-200 text-emerald-800 hover:bg-emerald-100 hover:border-emerald-400',
      activeClass: 'bg-emerald-600 border-emerald-600 text-white shadow-md ring-2 ring-emerald-300',
    },
    {
      key: 'LOST',
      label: 'Отказ',
      normalClass: 'bg-rose-50/70 border-rose-200 text-rose-800 hover:bg-rose-100 hover:border-rose-400',
      activeClass: 'bg-rose-600 border-rose-600 text-white shadow-md ring-2 ring-rose-300',
    },
  ];

  const notesCount = lead?.notes_list?.length || 0;
  const dealsCount = lead?.deals_list?.length || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
      <div className="relative h-full w-full max-w-xl bg-white shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 p-5 bg-slate-50/70">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900">{lead?.full_name || 'Загрузка...'}</h3>
              {lead && (
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${getStatusBadge(lead.status).bg}`}>
                  {getStatusBadge(lead.status).label}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Тел: <strong className="text-slate-700">{lead?.phone}</strong> {lead?.secondary_phone && `• Доп: ${lead.secondary_phone}`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {lead && (
              <>
                <button
                  type="button"
                  onClick={() => setIsSmsModalOpen(true)}
                  className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 shadow-2xs transition cursor-pointer"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                  <span>Отправить SMS</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditLead(lead)}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs transition cursor-pointer"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  <span>Редактировать</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={requestClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Toast Alert */}
        {toastMessage && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-5 py-2.5 text-xs font-bold text-emerald-800 flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {isLoading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-purple-600 border-t-transparent" />
              <span className="text-xs text-slate-500">Загрузка данных лида...</span>
            </div>
          </div>
        ) : lead ? (
          <div className="flex-1 overflow-y-auto flex flex-col">
            {/* Responsible & SLA Control Strip */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-500 font-medium">Ответственный:</span>
                <span className={`inline-flex items-center gap-1 font-bold px-2.5 py-1 rounded-lg border ${
                  !lead.responsible_user_id ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-purple-50 text-purple-700 border-purple-200'
                }`}>
                  <User className="h-3.5 w-3.5" />
                  <span>{lead.responsible_user_name || (!lead.responsible_user_id ? 'Общий пул' : 'Менеджер')}</span>
                </span>
                {canAssign && (
                  <button
                    type="button"
                    onClick={() => setIsAssignModalOpen(true)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                  >
                    <UserCheck className="h-3.5 w-3.5 text-purple-600" />
                    <span>{!lead.responsible_user_id ? 'Назначить' : 'Сменить'}</span>
                  </button>
                )}
                {canAssign && lead.contact_id && (
                  <button
                    type="button"
                    onClick={() => setIsContactMergeOpen(true)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 font-bold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
                  >
                    Дубли контакта
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {lead.sla_info?.manager_sla?.contact_made ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Контакт состоялся</span>
                  </span>
                ) : (
                  <>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold ${
                      lead.sla_info?.manager_sla?.is_overdue || (!lead.responsible_user_id && lead.sla_info?.pool_sla?.is_overdue)
                        ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}>
                      <Clock className="h-3.5 w-3.5" />
                      <span>{lead.sla_info?.badge?.label || '15 мин SLA'}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => setIsContactModalOpen(true)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 font-bold text-white shadow-xs transition cursor-pointer"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      <span>Зафиксировать контакт</span>
                    </button>

                    <a
                      href={`/deals?action=create&leadId=${lead.id}`}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 font-bold text-white shadow-xs transition cursor-pointer"
                    >
                      <FileCheck className="h-3.5 w-3.5" />
                      <span>Оформить сделку</span>
                    </a>
                  </>
                )}
              </div>
            </div>

            {/* Quick Status Bar */}
            <div className="p-5 border-b border-slate-200 bg-white space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <span className="flex items-center gap-1.5 text-purple-700">
                  <Sparkles className="h-4 w-4" />
                  <span>Стадия воронки продаж:</span>
                </span>
                <span className="text-[11px] text-slate-400 font-normal">Нажмите кнопку для переключения</span>
              </div>

              {/* 5 Stage Buttons */}
              <div className="grid grid-cols-5 gap-2">
                {stages.map((st) => {
                  const isActive = lead.status === st.key;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => handleStatusChange(st.key)}
                      disabled={isUpdatingStatus}
                      className={`py-2 px-1 rounded-xl text-xs font-bold transition-all text-center flex flex-col items-center justify-center gap-0.5 border cursor-pointer select-none active:scale-95 ${
                        isActive
                          ? st.activeClass
                          : st.normalClass
                      }`}
                    >
                      <span className="leading-tight">{st.label}</span>
                      {isActive && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-slate-200 px-5 bg-slate-50/50 gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('notes')}
                className={`py-3 px-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'notes'
                    ? 'border-purple-600 text-purple-700 bg-white shadow-2xs'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 text-purple-600" />
                <span>Заметки менеджера</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${activeTab === 'notes' ? 'bg-purple-100 text-purple-800' : 'bg-slate-200 text-slate-600'}`}>
                  {notesCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('interests')}
                className={`py-3 px-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'interests'
                    ? 'border-purple-600 text-purple-700 bg-white shadow-2xs'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Heart className="h-3.5 w-3.5 text-purple-600 fill-purple-100" />
                <span>Интересы</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${activeTab === 'interests' ? 'bg-purple-100 text-purple-800' : 'bg-slate-200 text-slate-600'}`}>
                  {lead?.interested_units_count ?? (lead?.interested_units || []).length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`py-3 px-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'history'
                    ? 'border-purple-600 text-purple-700 bg-white shadow-2xs'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <History className="h-3.5 w-3.5 text-purple-600" />
                <span>История</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('info')}
                className={`py-3 px-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'info'
                    ? 'border-purple-600 text-purple-700 bg-white shadow-2xs'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                <span>Паспорт и данные</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('deals')}
                className={`py-3 px-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'deals'
                    ? 'border-purple-600 text-purple-700 bg-white shadow-2xs'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <FileCheck className="h-3.5 w-3.5" />
                <span>Сделки</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${activeTab === 'deals' ? 'bg-purple-100 text-purple-800' : 'bg-slate-200 text-slate-600'}`}>
                  {dealsCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('sms')}
                className={`py-3 px-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'sms'
                    ? 'border-purple-600 text-purple-700 bg-white shadow-2xs'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                <span>SMS</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${activeTab === 'sms' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-600'}`}>
                  {smsCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('ai')}
                className={`py-3 px-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'ai'
                    ? 'border-purple-600 text-purple-700 bg-white shadow-2xs'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                <span>ИИ-звонки</span>
              </button>
            </div>

            {/* Tab Body */}
            <div className="p-6 space-y-6 flex-1">
              {activeTab === 'ai' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                    <div className="font-bold text-slate-900 mb-1">Анализ звонков ИИ (F-20)</div>
                    <div>
                      Статус провайдера: <strong>{aiConfigured ? 'Настроен' : 'Не настроено'}</strong>
                    </div>
                  </div>
                  {aiLoading ? (
                    <div className="text-xs text-slate-500">Загрузка анализов...</div>
                  ) : aiAnalyses.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                      Нет записей анализа звонков. Провайдер или аудиозапись не доступны — выдуманный анализ не формируется.
                    </div>
                  ) : (
                    aiAnalyses.map((item) => (
                      <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold">Статус: {item.status}</span>
                          <span className="text-slate-400">Чек-лист: {item.checklist_version}</span>
                        </div>
                        {item.summary && <p className="text-slate-700">{item.summary}</p>}
                        {item.status === 'READY' && !item.confirmed_task_id && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.post(`/calls/ai-analyses/${item.id}/confirm-task`, {});
                              fetchAiAnalyses();
                              showToast('Задача из ИИ-анализа подтверждена и создана');
                            }}
                            className="rounded-lg bg-purple-600 px-3 py-1.5 text-white font-bold"
                          >
                            Подтвердить следующий шаг
                          </button>
                        )}
                        {canAssign && !item.flagged_incorrect && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.post(`/calls/ai-analyses/${item.id}/flag`, { reason: 'Отмечено руководителем' });
                              fetchAiAnalyses();
                            }}
                            className="ml-2 rounded-lg border border-rose-200 px-3 py-1.5 text-rose-700 font-bold"
                          >
                            Отметить ошибку ИИ
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
              {/* TAB 1: NOTES & TIMELINE */}
              {activeTab === 'notes' && (
                <div className="space-y-4">
                  {/* Quick templates chips */}
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                      Быстрые шаблоны заметок (кликните для вставки):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        '📞 Успешный созвон',
                        '🤝 Встреча в офисе',
                        '⏳ Перезвонить через 3 дня',
                        '📍 Смотрит планировку 2к',
                        '💰 Ждет одобрения бюджета',
                        '❌ Отказ: дорого',
                      ].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => handleQuickChip(chip)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-purple-50 hover:border-purple-300 hover:text-purple-700 transition cursor-pointer shadow-2xs"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Add Note Form */}
                  <form onSubmit={handleAddNote} className="space-y-2.5">
                    <div className="relative">
                      <textarea
                        rows={3}
                        placeholder="Напишите комментарий, результат звонка или договоренность (Enter для быстрой отправки)..."
                        value={newNote}
                        onChange={(e) => setNewNote(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleAddNote();
                          }
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-200 shadow-2xs resize-none"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400">Нажмите Enter для быстрой отправки</span>
                      <button
                        type="submit"
                        disabled={isAddingNote || !newNote.trim()}
                        className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-blue-700 transition disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{isAddingNote ? 'Сохранение...' : 'Добавить заметку'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Timeline History */}
                  <div className="space-y-3 pt-2">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Хронология общения ({notesCount})
                    </h4>

                    {lead.notes_list && lead.notes_list.length > 0 ? (
                      <div className="space-y-2.5">
                        {lead.notes_list.map((note) => (
                          <div
                            key={note.id}
                            className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-1.5 hover:border-purple-200 transition"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold text-slate-900 flex items-center gap-1.5">
                                <div className="h-5 w-5 rounded-full bg-purple-100 text-purple-700 font-bold flex items-center justify-center text-[10px]">
                                  {(note.author_name || 'М')[0]}
                                </div>
                                {note.author_name || 'Менеджер'}
                              </span>
                              <span className="text-slate-400 flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {new Date(note.created_at).toLocaleString('ru-RU', {
                                  day: 'numeric',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap pl-6">
                              {note.body}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-2">
                        <MessageSquare className="h-8 w-8 text-slate-300 mx-auto" />
                        <p className="text-xs font-medium text-slate-500">Заметок пока нет</p>
                        <p className="text-[11px] text-slate-400">Напишите результат первого звонка выше</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB: HISTORY (ASSIGNMENT & STAGES) */}
              {activeTab === 'history' && (
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    История назначения и движения лида
                  </h4>

                  {/* Assignment History */}
                  <div className="space-y-3">
                    <span className="text-[11px] font-bold text-slate-600 block">История распределения и ответственных:</span>
                    {lead.assignment_history && lead.assignment_history.length > 0 ? (
                      <div className="space-y-2">
                        {lead.assignment_history.map((h) => (
                          <div key={h.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-1">
                            <div className="flex items-center justify-between text-slate-500">
                              <span className="font-bold text-purple-700">
                                {h.from_user_name} ➔ {h.to_user_name}
                              </span>
                              <span className="text-[10px]">
                                {new Date(h.created_at).toLocaleString('ru-RU')}
                              </span>
                            </div>
                            <div className="text-slate-600">
                              Назначил: <strong>{h.assigned_by_name}</strong> ({h.assignment_type})
                            </div>
                            {h.reason && (
                              <div className="text-slate-500 italic text-[11px]">
                                Причина: «{h.reason}»
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 text-center">
                        История переназначений отсутствует (первичное распределение)
                      </div>
                    )}
                  </div>

                  {/* Stage Transition History */}
                  <div className="space-y-3 pt-2">
                    <span className="text-[11px] font-bold text-slate-600 block">История смены стадий воронки:</span>
                    {lead.status_history && lead.status_history.length > 0 ? (
                      <div className="space-y-2">
                        {lead.status_history.map((sh) => (
                          <div key={sh.id} className="p-3 rounded-xl border border-slate-200 bg-white text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900">
                                {getStatusName(sh.from_status)} ➔ {getStatusName(sh.to_status)}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {new Date(sh.created_at).toLocaleString('ru-RU')}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Изменил: <strong>{sh.changed_by_user_name}</strong>
                              {sh.lost_reason && <span className="text-rose-600 ml-1">• Причина: {sh.lost_reason}</span>}
                            </div>
                            {sh.comment && (
                              <div className="text-slate-600 italic text-[11px]">
                                Комментарий: {sh.comment}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 text-center">
                        Переходов по стадиям воронки пока не зафиксировано
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: PASSPORT & PREFERENCES */}
              {activeTab === 'info' && (
                <div className="space-y-4">
                  {/* Preferences */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Потребности клиента</h4>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400 block">Интересующий ЖК:</span>
                        <strong className="text-slate-900">{lead.interested_project_name || 'Не выбран'}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Комнатность:</span>
                        <strong className="text-slate-900">
                          {lead.desired_rooms === 0 ? 'Студия' : lead.desired_rooms ? `${lead.desired_rooms}-комнатная` : 'Любая'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Бюджет:</span>
                        <strong className="text-slate-900">
                          {lead.budget_max_minor ? `${(lead.budget_max_minor / 100).toLocaleString()} USD` : 'Не указан'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Источник:</span>
                        <strong className="text-slate-900">{lead.source}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Passport Data Block */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Паспортные данные</h4>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400 block">Серия и номер:</span>
                        <strong className="text-slate-900">
                          {lead.passport_series || ''} {lead.passport_number || 'Не заполнен'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Дата рождения:</span>
                        <strong className="text-slate-900">
                          {lead.birth_date ? new Date(lead.birth_date).toLocaleDateString('ru-RU') : '—'}
                        </strong>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-400 block">Кем и когда выдан:</span>
                        <strong className="text-slate-900">
                          {lead.passport_issued_by || '—'} {lead.passport_issue_date && `от ${new Date(lead.passport_issue_date).toLocaleDateString('ru-RU')}`}
                        </strong>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-400 block">Адрес регистрации (прописка):</span>
                        <strong className="text-slate-900">{lead.registration_address || '—'}</strong>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-400 block">ИНН (РМА):</span>
                        <strong className="text-slate-900 font-mono">{lead.inn || 'Не указан'}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: DEALS */}
              {activeTab === 'deals' && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Связанные сделки и договоры ({dealsCount})
                  </h4>

                  {lead.deals_list && lead.deals_list.length > 0 ? (
                    <div className="space-y-2">
                      {lead.deals_list.map((d) => (
                        <div key={d.id} className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900 font-mono">
                              Договор №{formatContractNumber(d.contract_number)}
                            </span>
                            <span className="text-xs font-bold text-emerald-700 bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                              {d.status}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600">
                            Объект: <strong>{d.project_name}</strong> • Квартира №{d.unit_number}
                          </div>
                          <div className="text-xs font-extrabold text-blue-700">
                            Сумма: {(d.final_price_minor / 100).toLocaleString()} {d.currency}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-2">
                      <FileCheck className="h-8 w-8 text-slate-300 mx-auto" />
                      <p className="text-xs font-medium text-slate-500">Сделок пока не оформлено</p>
                      <p className="text-[11px] text-slate-400">Сделку можно оформить прямо из шахматки квартир</p>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: SMS MESSAGES */}
              {activeTab === 'sms' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between bg-blue-50 border border-blue-200 p-4 rounded-xl">
                    <div>
                      <h4 className="text-xs font-bold text-blue-900">SMS сообщения</h4>
                      <p className="text-[11px] text-blue-700">История отправленных сообщений клиенту</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSmsModalOpen(true)}
                      className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 transition shadow-sm cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Отправить SMS</span>
                    </button>
                  </div>

                  <SmsHistoryTable
                    clientId={leadId}
                    refreshTrigger={smsRefreshTrigger}
                    onCountChange={setSmsCount}
                    onOpenSendModal={() => setIsSmsModalOpen(true)}
                  />
                </div>
              )}

              {/* TAB 5: BUYER INTERESTS (КВАРТИРЫ) */}
              {activeTab === 'interests' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between bg-purple-50/70 border border-purple-200 p-4 rounded-2xl">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600 text-white shadow-xs">
                        <Heart className="h-5 w-5 fill-white" />
                      </div>
                      <div>
                        <h4 className="text-xs font-extrabold text-purple-900">
                          Подобранные квартиры ({lead?.interested_units?.length || 0})
                        </h4>
                        <p className="text-[11px] text-purple-700">
                          Квартиры, заинтересовавшие клиента при подборе, с приоритетами и контактами
                        </p>
                      </div>
                    </div>
                  </div>

                  {(!lead?.interested_units || lead.interested_units.length === 0) ? (
                    <div className="text-center py-10 bg-slate-50 border border-dashed border-slate-200 rounded-2xl space-y-2">
                      <Heart className="h-9 w-9 text-purple-300 mx-auto" />
                      <p className="text-xs font-bold text-slate-700">У клиента пока нет зафиксированных квартир</p>
                      <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                        Вы можете подобрать подходящие планировки в каталоге квартир и нажать «Интерес лида».
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {lead.interested_units.map((item) => {
                        const u = item.unit;
                        if (!u) return null;

                        const priorityBadge =
                          item.priority === 'HIGH'
                            ? { label: 'Высокий интерес', bg: 'bg-rose-50 text-rose-700 border-rose-200' }
                            : item.priority === 'LOW'
                            ? { label: 'Низкий интерес', bg: 'bg-blue-50 text-blue-700 border-blue-200' }
                            : { label: 'Средний интерес', bg: 'bg-amber-50 text-amber-700 border-amber-200' };

                        const statusBadge =
                          u.status === 'AVAILABLE'
                            ? { label: 'Свободна', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                            : u.status === 'RESERVED'
                            ? { label: 'В брони', bg: 'bg-amber-50 text-amber-700 border-amber-200' }
                            : { label: u.status, bg: 'bg-slate-100 text-slate-600 border-slate-200' };

                        const isDeleting = isDeletingInterestUnitId === u.id;

                        const handleDeleteInterest = async () => {
                          if (!window.confirm(`Удалить квартиру №${u.unit_number} из интересов клиента?`)) return;
                          try {
                            setIsDeletingInterestUnitId(u.id);
                            await api.delete(`/leads/${leadId}/interested-units/${u.id}`);
                            await fetchLeadDetails();
                            showToast(`✓ Квартира №${u.unit_number} удалена из интересов`);
                            if (onLeadUpdated) onLeadUpdated();
                          } catch (err) {
                            console.error('Error deleting interest:', err);
                            alert(err.message || 'Ошибка удаления интереса');
                          } finally {
                            setIsDeletingInterestUnitId(null);
                          }
                        };

                        return (
                          <div
                            key={item.id || u.id}
                            className="rounded-2xl border border-slate-200 bg-white hover:border-purple-300 transition shadow-2xs overflow-hidden p-4 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                              <div className="flex items-center gap-3">
                                <div className="h-16 w-16 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                                  {u.plan_image_url ? (
                                    <img
                                      src={u.plan_image_url}
                                      alt={`Кв. ${u.unit_number}`}
                                      className="h-full w-full object-contain p-1"
                                    />
                                  ) : (
                                    <Home className="h-6 w-6 text-slate-300" />
                                  )}
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h5 className="text-sm font-black text-slate-900">
                                      Кв. №{u.unit_number}
                                    </h5>
                                    <span className={`px-2 py-0.5 rounded-full font-bold border text-[10px] ${statusBadge.bg}`}>
                                      {statusBadge.label}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    {u.building_name || 'Блок Б'}, {u.floor_number} этаж • {u.rooms}-комн. • {u.areaM2} м²
                                  </p>
                                </div>
                              </div>

                              <div className="text-right sm:self-center">
                                <span className={`inline-flex items-center px-2.5 py-1 rounded-lg font-bold border text-xs ${priorityBadge.bg}`}>
                                  {priorityBadge.label}
                                </span>
                                <div className="text-sm font-black text-blue-900 mt-1">
                                  {u.totalPrice > 0 ? `${u.totalPrice.toLocaleString()} USD` : '—'}
                                </div>
                              </div>
                            </div>

                            {/* Comment & Next Contact */}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl">
                              <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                                <MessageSquare className="h-3.5 w-3.5 text-purple-600 shrink-0" />
                                <span className="italic">{item.comment ? `«${item.comment}»` : 'Комментарий не указан'}</span>
                              </div>
                              {item.next_contact_date && (
                                <div className="flex items-center gap-1 font-bold text-slate-700 shrink-0">
                                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                                  <span>Контакт: {item.next_contact_date}</span>
                                </div>
                              )}
                            </div>

                            {/* Alternative Units Advisory for Sold/Reserved Unit */}
                            {u.status !== 'AVAILABLE' && (
                              <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3 space-y-2">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                                    <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
                                    <span>
                                      {u.status === 'SOLD' ? 'Квартира продана' : 'Квартира в брони'} — Рекомендуемые альтернативы
                                    </span>
                                  </div>
                                  {!unitAlternatives[u.id] && (
                                    <button
                                      type="button"
                                      onClick={() => fetchAlternatives(u.id)}
                                      disabled={loadingAlternativesUnitId === u.id}
                                      className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] transition cursor-pointer"
                                    >
                                      {loadingAlternativesUnitId === u.id ? 'Поиск...' : 'Подобрать похожие'}
                                    </button>
                                  )}
                                </div>

                                {unitAlternatives[u.id] && (
                                  unitAlternatives[u.id].length === 0 ? (
                                    <p className="text-[11px] text-amber-700 italic">Свободных квартир с близкими параметрами (комнатность, площадь ±20%) не найдено.</p>
                                  ) : (
                                    <div className="space-y-1.5 pt-1">
                                      {unitAlternatives[u.id].map(alt => (
                                        <div key={alt.id} className="flex items-center justify-between bg-white p-2 rounded-lg border border-amber-100 text-xs">
                                          <div>
                                            <span className="font-bold text-slate-900">Кв. №{alt.unit_number}</span>
                                            <span className="text-slate-500 text-[11px] ml-1.5">
                                              {alt.rooms} комн. • {alt.areaM2} м² • ${alt.totalPrice.toLocaleString()} ({alt.building_name}, {alt.floor_number} эт.)
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-1.5">
                                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[9px]">
                                              {alt.matchScore}%
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => setSelectedDetailUnitId(alt.id)}
                                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] transition cursor-pointer"
                                            >
                                              Карточка
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )
                                )}
                              </div>
                            )}

                            {/* Actions Bar */}
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={handleDeleteInterest}
                                disabled={isDeleting}
                                className="flex items-center gap-1 text-slate-400 hover:text-rose-600 text-xs font-semibold px-2 py-1.5 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{isDeleting ? 'Удаление...' : 'Удалить'}</span>
                              </button>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedDetailUnitId(u.id)}
                                  className="flex items-center gap-1 text-slate-700 hover:bg-slate-100 text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-200 transition cursor-pointer"
                                >
                                  <span>Карточка</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setOfferModalUnit(u)}
                                  className="flex items-center gap-1 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold px-3 py-1.5 rounded-xl border border-blue-200 transition shadow-2xs cursor-pointer"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  <span>КП (PDF)</span>
                                </button>

                                {u.status === 'AVAILABLE' && (
                                  <button
                                    type="button"
                                    onClick={() => setReserveModalUnit(u)}
                                    className="flex items-center gap-1 bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold px-3.5 py-1.5 rounded-xl shadow-xs transition cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>В сделку / Бронь</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* Send SMS Modal */}
        {lead && (
          <SendSmsModal
            isOpen={isSmsModalOpen}
            onClose={() => setIsSmsModalOpen(false)}
            client={lead}
            context="lead"
            onSuccess={() => {
              setSmsRefreshTrigger((prev) => prev + 1);
              showToast('✓ SMS отправлено');
            }}
          />
        )}

        {/* Assign Lead Modal */}
        {lead && (
          <AssignLeadModal
            isOpen={isAssignModalOpen}
            onClose={() => setIsAssignModalOpen(false)}
            lead={lead}
            onAssigned={() => {
              fetchLeadDetails();
              showToast('✓ Менеджер успешно назначен');
              if (onLeadUpdated) onLeadUpdated();
            }}
          />
        )}
        {lead?.contact_id && canAssign && (
          <ContactMergeModal
            isOpen={isContactMergeOpen}
            onClose={() => setIsContactMergeOpen(false)}
            initialContactId={lead.contact_id}
            onMerged={() => {
              fetchLeadDetails();
              showToast('✓ Контакты объединены');
              if (onLeadUpdated) onLeadUpdated();
            }}
          />
        )}

        {/* First Contact Modal */}
        {lead && (
          <FirstContactModal
            isOpen={isContactModalOpen}
            onClose={() => setIsContactModalOpen(false)}
            lead={lead}
            onRecorded={() => {
              fetchLeadDetails();
              showToast('✓ Первый контакт зафиксирован');
              if (onLeadUpdated) onLeadUpdated();
            }}
          />
        )}

        {/* Apartment Detail Modal */}
        {selectedDetailUnitId && (
          <ApartmentDetailModal
            unitId={selectedDetailUnitId}
            isOpen={Boolean(selectedDetailUnitId)}
            onClose={() => setSelectedDetailUnitId(null)}
            onUnitUpdated={fetchLeadDetails}
          />
        )}

        {/* Commercial Offer Modal */}
        {offerModalUnit && (
          <CommercialOfferModal
            unit={offerModalUnit}
            onClose={() => setOfferModalUnit(null)}
          />
        )}

        {/* Reserve Apartment Modal */}
        {reserveModalUnit && (
          <ReserveApartmentModal
            isOpen={Boolean(reserveModalUnit)}
            onClose={() => setReserveModalUnit(null)}
            unit={reserveModalUnit}
            preselectedLead={lead}
            onReserved={() => {
              fetchLeadDetails();
              setReserveModalUnit(null);
              showToast(`✓ Квартира №${reserveModalUnit.unit_number} успешно забронирована`);
              if (onLeadUpdated) onLeadUpdated();
            }}
          />
        )}
      </div>
    </div>
  );
};

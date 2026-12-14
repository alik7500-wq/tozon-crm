import { formatFinanceNumber, formatFinanceText } from '../../utils/financeDisplay';
import { ConversionPurpose, hasConversionPurpose } from './ConversionPurpose';
import { canWriteSection } from '../../utils/permissions';
import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { financeApi } from '../../api/finance.api';
import { dictionariesApi } from '../../api/dictionaries.api';
import { useModalDismiss } from '../../hooks/useModalDismiss';
import { PaymentReceiptPrintModal } from './PaymentReceiptPrintModal';
import { HistoricalPkoReconcileModal } from './HistoricalPkoReconcileModal';
import { BulkPkoReconcileModal } from './BulkPkoReconcileModal';
import { FinanceTabs } from '../../components/FinanceTabs';
import { useAuth } from '../auth/AuthContext';
import { 
  DEFAULT_CASH_DESKS, 
  buildCashDesksList,
  extractCashDeskFromComment, 
  updateCommentWithCashDesk,
  resolveManagerDeskId,
  resolveCashDesk
} from '../../utils/cashDesks';
import { getPkoJournalDisplay, requiresTjsReconciliation } from '../../utils/pkoJournalFormatter';
import { 
  TrendingUp, Plus, Search, Calendar, DollarSign, Coins, CreditCard, 
  User, FileText, CheckCircle2, RefreshCw, Filter, ArrowUpRight, Building2, X,
  Edit, Ban, Save, Printer, Wallet, Tag, Layers
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';

const INCOME_COLORS = ['#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#14b8a6', '#6366f1'];
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


export const IncomePage = () => {
  const { user } = useAuth();
  const canWrite = canWriteSection(user, 'finance.payments');
  const { data: cashAccess } = useQuery({
    queryKey: ['finance-access', user?.id, JSON.stringify(user?.permissions)],
    queryFn: async () => (await api.get('/finance/access'))?.data?.cashAccess,
    enabled: Boolean(user),
  });
  const canCreate = canWrite && Boolean(cashAccess?.canCreateIncome);
  const isAdmin = user?.role === 'ADMIN';
  const isManager = user?.role === 'SALES_MANAGER';

  const [year, setYear] = useState(new Date().getFullYear());
  const [currency, setCurrency] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [tjsFilter, setTjsFilter] = useState('ALL'); // 'ALL' | 'DEFINED' | 'REQUIRES_RECONCILIATION'
  const [search, setSearch] = useState('');
  
  const queryClient = useQueryClient();

  const { data: cashDesksDict = [] } = useQuery({
    queryKey: ['dictionaries', 'CASH_DESK'],
    queryFn: () => dictionariesApi.getItems('CASH_DESK')
  });

  const allCashDesks = useMemo(() => buildCashDesksList(cashDesksDict), [cashDesksDict]);
  const writableCashDesks = useMemo(() => allCashDesks.filter(d => cashAccess?.allWritableDesks || (cashAccess?.incomeDeskIds || []).includes(d.id)), [allCashDesks, cashAccess]);
  const editableCashDesks = useMemo(() => allCashDesks.filter(d => cashAccess?.allWritableDesks || (cashAccess?.editableIncomeDeskIds || []).includes(d.id)), [allCashDesks, cashAccess]);

  const managerDeskId = useMemo(() => {
    if (!isManager) return null;
    return resolveManagerDeskId(user, allCashDesks);
  }, [isManager, user, allCashDesks]);

  const managerDesk = useMemo(() => {
    if (!managerDeskId) return null;
    return allCashDesks.find(d => String(d.id) === String(managerDeskId)) || null;
  }, [managerDeskId, allCashDesks]);

  const [selectedDeskId, setSelectedDeskId] = useState(() => isManager ? resolveManagerDeskId(user, allCashDesks) : 'ALL');

  useEffect(() => {
    if (isManager && managerDeskId) {
      setSelectedDeskId(managerDeskId);
    }
  }, [isManager, managerDeskId]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [reconcilingItem, setReconcilingItem] = useState(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [printableIncome, setPrintableIncome] = useState(null);
  const [dealsList, setDealsList] = useState([]);

  const handleDeskFilter = (deskId) => {
    if (isManager) return; // Менеджер видит только свою кассу
    if (selectedDeskId === deskId) {
      setSelectedDeskId('ALL');
    } else {
      setSelectedDeskId(deskId);
    }
  };

  const { data: paymentMethods = [] } = useQuery({
    queryKey: ['dictionaries', 'PAYMENT_METHOD'],
    queryFn: () => dictionariesApi.getItems('PAYMENT_METHOD')
  });

  const { data: incomeCategories = [] } = useQuery({
    queryKey: ['dictionaries', 'INCOME_CATEGORY'],
    queryFn: () => dictionariesApi.getItems('INCOME_CATEGORY')
  });

  const [formData, setFormData] = useState({
    deal_id: '',
    payer_name: '',
    amount: '',
    currency: 'TJS',
    date: dayjs().format('YYYY-MM-DD'),
    method: 'CASH',
    reference: '',
    cash_desk: isManager && managerDesk ? managerDesk.name : '',
    cash_desk_id: isManager ? (managerDeskId || '') : '',
    comment: ''
  });

  useEffect(() => {
    if (isManager && managerDeskId) {
      const deskName = managerDesk?.name || 'Касса менеджера';
      setFormData(prev => ({
        ...prev,
        cash_desk: deskName,
        cash_desk_id: managerDeskId
      }));
      setSelectedDeskId(prev => prev === managerDeskId ? prev : managerDeskId);
    }
  }, [isManager, managerDeskId, managerDesk]);

  const { data: response, isLoading, error: loadError, refetch } = useQuery({
    queryKey: ['finance-income', year, currency, categoryFilter, selectedDeskId, search],
    queryFn: () => financeApi.getIncome({
      year,
      currency,
      category: categoryFilter !== 'ALL' ? categoryFilter : undefined,
      cash_desk_id: selectedDeskId !== 'ALL' ? selectedDeskId : undefined,
      search,
      include_voided: 1
    })
  });


  useEffect(() => {
    financeApi.getDealsForSelect().then(data => setDealsList(data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!writableCashDesks.length) return;
    setFormData(prev => {
      if (writableCashDesks.some(d => d.id === prev.cash_desk_id)) return prev;
      const desk = writableCashDesks[0];
      return { ...prev, cash_desk_id: desk.id, cash_desk: desk.name };
    });
  }, [writableCashDesks]);

  const isAddDirty = Boolean(formData.amount && parseFloat(formData.amount) > 0 || formData.payer_name.trim() || formData.comment.trim());
  const { requestClose: requestCloseAdd } = useModalDismiss({
    isOpen: showAddModal,
    onClose: () => setShowAddModal(false),
    isDirty: isAddDirty,
    confirmMessage: 'Введенный приход не сохранен. Закрыть окно?'
  });

  const { requestClose: requestCloseEdit } = useModalDismiss({
    isOpen: Boolean(editingItem),
    onClose: () => setEditingItem(null),
    isDirty: Boolean(editingItem?.amount && parseFloat(editingItem.amount) > 0),
    confirmMessage: 'Изменения прихода не сохранены. Закрыть окно?'
  });

  const addMutation = useMutation({
    mutationFn: financeApi.addIncome,
    onSuccess: (data) => {
      queryClient.invalidateQueries(['finance-income']);
      queryClient.invalidateQueries(['finance-cashflow']);
      setShowAddModal(false);
      const createdPayment = data?.data || data || {
        id: `ПКО-${Date.now().toString().slice(-4)}`,
        amount: formData.amount,
        amount_minor: Math.round(Number(formData.amount) * 100),
        currency: formData.currency,
        payment_date: formData.date,
        payer_name: formData.payer_name,
        reference: formData.reference,
        comment: formData.comment,
        method: formData.method,
      };
      setPrintableIncome(createdPayment);
      setFormData({
        deal_id: '',
        payer_name: '',
        amount: '',
        currency: 'TJS',
        date: dayjs().format('YYYY-MM-DD'),
        method: 'CASH',
        reference: '',
        comment: ''
      });
    }
  });

  const updateMutation = useMutation({
    mutationFn: financeApi.updateIncome,
    onSuccess: () => {
      queryClient.invalidateQueries(['finance-income']);
      queryClient.invalidateQueries(['finance-cashflow']);
      setEditingItem(null);
    },
    onError: (err) => {
      alert(`Ошибка при сохранении ПКО: ${err.message}`);
    }
  });

  const voidMutation = useMutation({
    mutationFn: financeApi.deleteIncome,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance-income'] });
      queryClient.invalidateQueries({ queryKey: ['finance-cashflow'] });
    },
    onError: (err) => {
      alert(`Ошибка при аннулировании ПКО: ${err.message}`);
    }
  });

  const incomeData = response || { list: [], totalsByCurrency: {}, availableCurrencies: ['USD', 'TJS'], chartData: [], categoriesChart: [] };
  const totals = incomeData.totalsByCurrency || incomeData.totals || {};
  const rawList = incomeData.list || [];

  const { data: allYearsResponse } = useQuery({
    queryKey: ['finance-income-all-unreconciled'],
    queryFn: () => financeApi.getIncome({ year: 'ALL', currency: 'USD' })
  });

  const totalUnreconciledCount = useMemo(() => {
    const allList = allYearsResponse?.list || [];
    return allList.filter(requiresTjsReconciliation).length;
  }, [allYearsResponse]);

  const yearUnreconciledCount = useMemo(() => {
    return rawList.filter(requiresTjsReconciliation).length;
  }, [rawList]);

  const list = useMemo(() => {
    if (tjsFilter === 'DEFINED') {
      return rawList.filter(item => !requiresTjsReconciliation(item));
    }
    if (tjsFilter === 'REQUIRES_RECONCILIATION') {
      return rawList.filter(requiresTjsReconciliation);
    }
    return rawList;
  }, [rawList, tjsFilter]);
  const availableYears = incomeData.availableYears && incomeData.availableYears.length > 0
    ? incomeData.availableYears
    : [year - 1, year, year + 1, year + 2];

  const totalChartAmount = useMemo(() => {
    if (!incomeData.categoriesChart || !Array.isArray(incomeData.categoriesChart)) return 0;
    return incomeData.categoriesChart.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [incomeData.categoriesChart]);

  const handleDealSelect = (e) => {
    const dId = e.target.value;
    const selected = dealsList.find(d => String(d.id) === String(dId));
    if (selected) {
      setFormData(prev => ({
        ...prev,
        deal_id: dId,
        payer_name: selected.lead_name || '',
        currency: selected.currency || 'USD',
        reference: prev.reference || `ПКО к дог. ${selected.contract_number || selected.id}`
      }));
    } else {
      setFormData(prev => ({ ...prev, deal_id: '' }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanAmount = String(formData.amount || '').replace(',', '.').trim();
    if (!cleanAmount || Number(cleanAmount) <= 0) return;
    const finalDeskName = isManager ? (managerDesk?.name || 'Касса менеджера (Дадочон)') : formData.cash_desk;
    const finalDeskId = isManager ? (managerDeskId || formData.cash_desk_id) : formData.cash_desk_id;
    const finalComment = updateCommentWithCashDesk(formData.comment, finalDeskName);
    addMutation.mutate({
      ...formData,
      amount: cleanAmount,
      cash_desk: finalDeskName,
      cash_desk_id: finalDeskId,
      comment: finalComment
    });
  };

  if (loadError) return (
    <div className="p-6 rounded-2xl border border-red-200 bg-red-50 text-red-800" role="alert">
      <h2 className="font-bold mb-2">Не удалось загрузить финансовые данные</h2>
      <p>{loadError.message}</p>
      <button type="button" onClick={() => refetch()} className="mt-4 px-4 py-2 rounded-lg bg-white border border-red-200">Повторить загрузку</button>
    </div>
  );

  return (
    <div className="space-y-6 w-full min-w-0 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <TrendingUp className="h-7 w-7 text-emerald-600" />
            <span>Доходы и приходные ордера (ПКО)</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Учет всех оприходованных денежных средств по кассам, договорам и валютам
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => refetch()}
            title="Обновить"
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-blue-600 transition shadow-2xs cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          
          {canCreate && (<button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:from-emerald-700 hover:to-teal-700 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Оформить приход (ПКО)</span>
          </button>)}
        </div>
      </div>

      {/* Finance Navigation Tabs */}
      <FinanceTabs />

      {/* Currency KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/40 p-5 shadow-2xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Приход в USD ($)</span>
            <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600">💵</span>
          </div>
          <div className="text-2xl font-black text-emerald-950 mt-2">
            ${(totals.USD || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-emerald-600/90 mt-1 font-medium">Все оприходованные ордера ПКО ({year === 'ALL' ? 'все года' : `${year} г.`})</p>
        </div>

        <div className="rounded-3xl border border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50/40 p-5 shadow-2xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">Приход в TJS (Сомони)</span>
            <span className="p-2 rounded-xl bg-blue-500/10 text-blue-600">🇹🇯</span>
          </div>
          <div className="text-2xl font-black text-blue-950 mt-2">
            {(totals.TJS || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-sm font-semibold">TJS</span>
          </div>
          <p className="text-[11px] text-blue-600/90 mt-1 font-medium">Поступления в кассу TJS ({year === 'ALL' ? 'все года' : `${year} г.`})</p>
        </div>

        <div className="rounded-3xl border border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50/40 p-5 shadow-2xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-teal-700 uppercase tracking-wider">Внешние поступления (без перекачек)</span>
            <span className="p-2 rounded-xl bg-teal-500/10 text-teal-600">📈</span>
          </div>
          <div className="text-2xl font-black text-teal-950 mt-2">
            ${(incomeData.netCompanyIncome?.USD || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-teal-600/90 mt-1 font-medium">Внешние поступления без внутренних переводов касс</p>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Всего операций</span>
            <span className="p-2 rounded-xl bg-slate-100 text-slate-600">📑</span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {list.length} <span className="text-xs font-normal text-slate-400">ордеров</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Действующие ПКО в кассах системы</p>
        </div>
      </div>

      {/* Cash Desk Filter Buttons */}
      {allCashDesks.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs p-4">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 mr-1">
              <Wallet className="h-3.5 w-3.5 text-emerald-600" />
              <span>Касса:</span>
            </div>
            {isManager ? (
              <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white shadow-xs">
                <span>💼</span>
                <span>Касса менеджера (Дадочон)</span>
                <span className="px-1.5 py-0.5 rounded bg-white/20 text-[10px] ml-1">Персональная</span>
              </div>
            ) : (
              <>
                <button
                  onClick={() => handleDeskFilter('ALL')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    selectedDeskId === 'ALL'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Все кассы
                </button>
                {allCashDesks.map((desk) => (
                  <button
                    key={desk.id}
                    onClick={() => handleDeskFilter(desk.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      selectedDeskId === desk.id
                        ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/30'
                        : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 border border-transparent'
                    }`}
                  >
                    <span className="text-sm">{desk.icon}</span>
                    <span>{desk.name.replace(/^Касса\s+/i, '').replace(/\s*\(.*?\)\s*$/, '').trim()}</span>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {/* Filter and Currency Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-3xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-slate-500 mr-1">Валюта:</span>
          {['ALL', 'USD', 'TJS', 'RUB'].map((cur) => (
            <button
              key={cur}
              onClick={() => setCurrency(cur)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                currency === cur
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cur === 'ALL' ? 'Все валюты' : cur}
            </button>
          ))}

          <div className="h-4 w-px bg-slate-200 mx-1 hidden sm:block" />

          <span className="text-xs font-bold text-slate-500 mr-1">TJS данные:</span>
          <button
            onClick={() => setTjsFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              tjsFilter === 'ALL'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Все
          </button>
          <button
            onClick={() => setTjsFilter('DEFINED')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              tjsFilter === 'DEFINED'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Определены
          </button>
          <button
            onClick={() => setTjsFilter('REQUIRES_RECONCILIATION')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              tjsFilter === 'REQUIRES_RECONCILIATION'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
            }`}
          >
            <span>Требуют сверки</span>
            {totalUnreconciledCount > 0 && (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                tjsFilter === 'REQUIRES_RECONCILIATION' ? 'bg-white text-amber-600' : 'bg-amber-500 text-white'
              }`}>
                {totalUnreconciledCount}
                {year !== 'ALL' && (
                  <span className="font-normal opacity-90 ml-1">
                    (в {year} г.: {yearUnreconciledCount})
                  </span>
                )}
              </span>
            )}
          </button>

          {isAdmin && totalUnreconciledCount > 0 && (
            <button
              onClick={() => setShowBulkModal(true)}
              title="Открыть окно массовой сверки исторических ПКО"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-extrabold text-xs shadow-xs transition cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Массовая сверка ({totalUnreconciledCount})</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 outline-none cursor-pointer"
          >
            <option value="ALL">Все категории</option>
            <option value="Оплата по договорам">Оплата по договорам</option>
            <option value="Инвестиции партнёров">Инвестиции партнёров</option>
            <option value="Внутренние перемещения между кассами">Внутренние перемещения между кассами</option>
            <option value="Прочие приходы">Прочие приходы</option>
            {incomeCategories.map(cat => (
              <option key={cat.id || cat.name} value={cat.name}>{cat.name}</option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-bold text-slate-500 px-2">Год:</span>
            {['ALL', ...availableYears].map(y => (
              <button
                key={y}
                onClick={() => setYear(y)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                  year === y
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {y === 'ALL' ? 'Все' : y}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Поиск по клиенту, договору..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); if (!e.target.value) setDeskFilter(''); }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-500 focus:bg-white transition"
            />
          </div>
        </div>
      </div>

      {/* Category Breakdown & Structure Card */}
      <div className="w-full rounded-3xl bg-white p-6 shadow-2xs border border-slate-200 flex flex-col justify-between overflow-hidden">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Tag className="h-4 w-4 text-emerald-600" />
              <span>Структура доходов по категориям ({incomeData.chartCurrency || 'USD'})</span>
            </h3>
            {totalChartAmount > 0 && (
              <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-100 whitespace-nowrap self-start sm:self-auto">
                Итого: {totalChartAmount.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {incomeData.chartCurrency || 'USD'}
              </span>
            )}
          </div>

          {incomeData.categoriesChart && incomeData.categoriesChart.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              {/* Left: Pie Chart */}
              <div className="md:col-span-5 h-60 flex items-center justify-center relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={incomeData.categoriesChart}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={85}
                      paddingAngle={3}
                      dataKey="amount"
                    >
                      {incomeData.categoriesChart.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={INCOME_COLORS[index % INCOME_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => [`${Number(value).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${incomeData.chartCurrency || 'USD'}`, 'Приход']}
                      contentStyle={{ borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.05)' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Right: Legend & Categories List */}
              <div className="md:col-span-7 max-h-60 overflow-y-auto pr-1 space-y-2">
                {incomeData.categoriesChart.map((cat, idx) => {
                  const catColor = INCOME_COLORS[idx % INCOME_COLORS.length];
                  const pct = totalChartAmount > 0 ? ((cat.amount / totalChartAmount) * 100).toFixed(1) : '0';
                  return (
                    <div
                      key={cat.name}
                      className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 transition gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="h-3 w-3 rounded-full shrink-0 shadow-2xs" style={{ backgroundColor: catColor }} />
                        <span className="font-bold text-slate-800 break-words text-xs leading-snug" title={cat.name}>
                          {cat.name}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-black text-slate-900 block leading-tight">
                          {cat.amount.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {incomeData.chartCurrency || 'USD'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-semibold">
                          {pct}% от всего
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-60 text-slate-400 text-xs">
              <Wallet className="h-8 w-8 mb-2 opacity-30" />
              <span>Нет данных о приходах по выбранным фильтрам ({incomeData.chartCurrency || 'USD'})</span>
            </div>
          )}
        </div>
      </div>

      {/* Monthly Chart */}
      <div className="rounded-3xl bg-white p-6 shadow-2xs border border-slate-200">
        <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-emerald-600" />
            Динамика поступлений ({incomeData.chartCurrency || 'USD'}) по месяцам {year}
          </span>
          <span className="text-xs text-slate-400 font-medium">Сумма в выбранной валюте</span>
        </h3>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={incomeData.chartData || []}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dy={8} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(val) => val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val} />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{ borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.05)' }}
                formatter={(val) => [`${val.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${incomeData.chartCurrency || 'USD'}`, 'Поступления']}
              />
              <Bar dataKey="amount" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Payments Table */}
      <Link to="/finance/customer-pko-book" className="inline-flex rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 font-bold text-blue-700">Книга ПКО покупателей</Link>
      <div className="rounded-3xl bg-white shadow-2xs border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-600" />
              <span>Журнал приходных кассовых ордеров (ПКО)</span>
            </h3>
            <span className="text-xs font-semibold text-slate-400">
              Записей: {list.length}
            </span>
          </div>

          {canCreate && (<button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 text-emerald-700 text-xs font-bold transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Оформить приход в журнал</span>
          </button>)}
        </div>

        <div className="overflow-x-auto w-full">
          <table className="w-full min-w-[1100px] table-fixed text-xs text-left">
            <colgroup>
              <col className="w-[8%]" />
              <col className="w-[15%]" />
              <col className="w-[17%]" />
              <col className="w-[10%]" />
              <col className="w-[9%]" />
              <col className="w-[17%]" />
              <col className="w-[15%]" />
              <col className="w-[108px]" />
            </colgroup>
            <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider">
              <tr>
                <th className="py-2.5 pl-4 pr-2 whitespace-nowrap">Дата</th>
                <th className="py-2.5 px-2 whitespace-nowrap">ПКО</th>
                <th className="py-2.5 px-2.5">Клиент</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Договор</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Оплата</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">Сумма прихода</th>
                <th className="py-2.5 px-2.5">Ответственный</th>
                <th className="sticky right-0 z-10 bg-slate-50 py-2.5 px-2 text-right whitespace-nowrap">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {list.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-2.5 pl-4 pr-2 whitespace-nowrap text-slate-600 font-semibold text-[11px]">
                    {(() => {
                      if (!item.date) return '—';
                      const parts = String(item.date).split('T')[0].split('-');
                      return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : dayjs(item.date).format('DD.MM.YYYY');
                    })()}
                  </td>
                  <td className="py-2.5 px-2 font-bold text-slate-900 font-mono text-[11px] truncate" title={item.document_number || item.reference}>
                    {(() => {
                      if (item.document_number) return item.document_number;
                      const ref = item.reference;
                      if (!ref) return `ПКО-${item.id}`;
                      const clean = String(ref).replace(/\s*\(.*?\)\s*/g, '').trim();
                      if (/^\d+$/.test(clean)) return `ПКО-${clean}`;
                      if (clean.toUpperCase().startsWith('ПКО')) return clean;
                      if (clean === 'ПВ при подписании' || clean.includes('Первоначальный') || clean.includes('ПВ')) return `ПКО-ПВ`;
                      if (clean.startsWith('Касса:')) return `ПКО-${item.id}`;
                      return clean.startsWith('ПКО') ? clean : `ПКО-${clean}`;
                    })()}
                    {(item.voidedAt || ['VOIDED', 'CANCELLED', 'REVERSED'].includes(item.status)) && (
                      <span className="block text-rose-700" title={item.voidReason || undefined}>Аннулирован</span>
                    )}
                  </td>
                  <td className="py-2.5 px-2.5">
                    <div className="font-bold text-slate-900 text-xs leading-tight line-clamp-1" title={item.clientName}>
                      {item.clientName}
                    </div>
                    {item.clientPhone && <div className="text-[10px] text-slate-400 mt-0.5">{item.clientPhone}</div>}
                  </td>
                  <td className="py-2.5 px-2 text-center whitespace-nowrap">
                    {item.operationType === 'INVESTMENT' || item.category === 'Инвестиции партнёров' ? (
                      <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 font-bold border border-purple-200 text-[11px] inline-flex items-center gap-1">
                        💼 Инвестиция партнёра
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold border border-blue-100 text-[11px]">
                        {item.contract}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-center whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                      <CreditCard className="h-3 w-3 text-slate-500" />
                      {item.method === 'CASH' ? 'Наличные' : item.method === 'BANK_TRANSFER' ? 'Банк' : item.method === 'CARD' ? 'Карта' : item.method}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">
                    {(() => {
                      const display = getPkoJournalDisplay(item);
                      if (!display.isDefined) {
                        const canReconcile = isAdmin && requiresTjsReconciliation(item);
                        return (
                          <div className="flex items-center gap-2">
                            <div>
                              <div className="font-bold text-xs text-amber-600">
                                {display.primary}
                              </div>
                              {display.secondary && (
                                <div className="text-[10px] text-slate-400 font-normal mt-0.5">
                                  {display.secondary}
                                </div>
                              )}
                            </div>
                            {canReconcile && (
                              <button
                                onClick={() => setReconcilingItem(item)}
                                title="Вручную указать фактическую сумму в TJS"
                                className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] shadow-xs transition cursor-pointer shrink-0"
                              >
                                Указать сумму
                              </button>
                            )}
                          </div>
                        );
                      }
                      return (
                        <div>
                          <div className="font-black text-xs sm:text-sm text-emerald-600">
                            {display.primary}
                          </div>
                          {display.secondary && (
                            <div className="text-[10px] text-slate-400 font-normal mt-0.5">
                              {display.secondary}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="py-2.5 px-2.5">
                    <div className="text-[11px] font-semibold text-slate-700 leading-tight line-clamp-1">{item.createdByName}</div>
                    {hasConversionPurpose(item) ? (
                      <ConversionPurpose item={item} original={item.comment} className="text-[10px] text-slate-500 max-w-[180px] mt-0.5" />
                    ) : item.comment && (
                      <div className="text-[10px] text-slate-400 truncate max-w-[180px] mt-0.5" title={formatFinanceText(item.comment)}>
                        {formatFinanceText(item.comment).replace(/\[Касса:\s*[^\]]+\]\s*/gi, '').trim()}
                      </div>
                    )}
                  </td>
                  <td className="sticky right-0 z-10 bg-white py-2.5 px-2 text-right whitespace-nowrap shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.15)]">
                    <div className="flex items-center justify-end gap-1 [&>button]:shrink-0">
                      <button
                        onClick={() => {
                          const ref = item.reference;
                          let cleanDoc = `ПКО-${item.id}`;
                          if (ref) {
                            const clean = String(ref).replace(/\s*\(.*?\)\s*/g, '').trim();
                            if (/^\d+$/.test(clean)) cleanDoc = `ПКО-${clean}`;
                            else if (clean.toUpperCase().startsWith('ПКО')) cleanDoc = clean;
                            else if (clean === 'ПВ при подписании' || clean.includes('Первоначальный') || clean.includes('ПВ')) cleanDoc = `ПКО-ПВ`;
                            else if (!clean.startsWith('Касса:')) cleanDoc = `ПКО-${clean}`;
                          }
                          setPrintableIncome({
                            status: item.voidedAt ? 'VOIDED' : item.status,
                            voidReason: item.voidReason,
                            document_number: item.document_number,
                            id: item.id,
                            deal_id: item.dealId,
                            dealId: item.dealId,
                            deal: item.deal,
                            dealDate: item.dealDate,
                            amount: item.amount,
                            amount_minor: Math.round(item.amount * 100),
                            currency: item.currency,
                            amount_tjs: item.amount_tjs ?? item.amountTjs ?? null,
                            amount_usd: item.amount_usd ?? item.amountUsd ?? null,
                            exchange_rate: item.exchange_rate ?? item.exchangeRate ?? null,
                            payment_date: item.date,
                            payer_name: item.clientName,
                            contract: item.contract,
                            contract_number: item.contract,
                            reference: cleanDoc,
                            comment: item.comment,
                            method: item.method,
                            created_by_name: item.createdByName
                          });
                        }}
                        title="Печать ПКО (Квитанция)"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition cursor-pointer"
                      >
                        <Printer className="h-4 w-4" />
                      </button>
                      {!item.voidedAt && !['VOIDED', 'CANCELLED', 'REVERSED'].includes(item.status) && canWrite && cashAccess?.canEditIncome && (cashAccess.allWritableDesks || (cashAccess.editableIncomeDeskIds || []).includes(item.cashDeskId || item.cash_desk_id)) && (
                        <>
                          <button
                            onClick={() => {
                              let cleanRef = item.reference || `ПКО-${item.id}`;
                              if (cleanRef === 'ПВ при подписании' || cleanRef.includes('ПВ')) {
                                cleanRef = `ПКО-${item.contract || item.id}`;
                              }
                              const commentDesk = extractCashDeskFromComment(item.comment);
                              const resolvedDesk = resolveCashDesk(item.cash_desk_id || item.cashDeskId || commentDesk || item.cash_desk, allCashDesks);
                              const deskName = resolvedDesk ? resolvedDesk.name : (commentDesk || item.cash_desk || '');
                              const deskId = resolvedDesk ? resolvedDesk.id : (item.cash_desk_id || item.cashDeskId || null);
                              setEditingItem({
                                id: item.id,
                                amount: item.amount,
                                currency: item.currency,
                                amount_tjs: item.amount_tjs ?? item.amountTjs ?? null,
                                amount_usd: item.amount_usd ?? item.amountUsd ?? null,
                                exchange_rate: item.exchange_rate ?? item.exchangeRate ?? null,
                                date: item.date,
                                method: item.method || 'CASH',
                                reference: cleanRef,
                                comment: item.comment || '',
                                cash_desk: deskName,
                                cash_desk_id: deskId,
                                payer_name: item.clientName || '',
                                contract: item.contract || ''
                              });
                            }}
                            title="Редактировать ПКО"
                            className="p-1.5 rounded-lg text-blue-600 hover:text-blue-700 hover:bg-blue-50 transition cursor-pointer"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          {isAdmin && item.canVoid && (<button
                            disabled={voidMutation.isPending}
                            onClick={() => {
                              if (window.confirm(`Аннулировать ПКО "${item.reference || item.id}" на сумму ${item.amount} ${item.currency}? Ордер останется в журнале, а сумма будет исключена из учёта.`)) {
                                voidMutation.mutate(item.id);
                              }
                            }}
                            title="Аннулировать ПКО"
                            aria-label="Аннулировать ПКО"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <Ban className="h-4 w-4" />
                          </button>)}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-400">
                    Нет зарегистрированных приходов по выбранным фильтрам
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Edit Modal */}
      {canWrite && editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-900 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <Edit className="h-5 w-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold">Редактирование прихода (ПКО)</h3>
                  <p className="text-[11px] text-slate-400">Только для администратора</p>
                </div>
              </div>
              <button
                onClick={requestCloseEdit}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate({
                id: editingItem.id,
                amount: editingItem.amount,
                currency: editingItem.currency,
                date: editingItem.date,
                method: editingItem.method,
                reference: editingItem.reference,
                comment: editingItem.comment,
                cash_desk_id: editingItem.cash_desk_id,
                payer_name: editingItem.payer_name
              });
            }} className="p-6 space-y-3.5 text-xs">
              {editingItem.currency === 'USD' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                  {editingItem.amount_tjs ? (
                    <div className="font-bold flex items-center justify-between text-emerald-900 border-b border-amber-200/80 pb-1.5">
                      <span>Фактически поступило в кассу (TJS):</span>
                      <span className="font-black text-sm">{Number(editingItem.amount_tjs).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TJS</span>
                    </div>
                  ) : null}
                  <div className="font-bold flex items-center justify-between">
                    <span>💵 Зачтено по договору (USD):</span>
                    <span className="font-black text-sm">${Number(editingItem.amount).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</span>
                  </div>
                  {editingItem.exchange_rate && (
                    <div className="text-[11px] text-amber-700 flex items-center justify-between">
                      <span>Курс обмена в ПКО:</span>
                      <span className="font-bold">{formatFinanceNumber(editingItem.exchange_rate)}</span>
                    </div>
                  )}
                  <p className="text-[10px] text-amber-700 pt-0.5">
                    Приходный кассовый ордер (ПКО) оформляется в сомони (TJS). Учёт сделки сохраняется в USD.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Сумма прихода *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={editingItem.amount}
                    onChange={e => setEditingItem({ ...editingItem, amount: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-black text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Валюта *</label>
                  <select
                    value={editingItem.currency}
                    onChange={e => setEditingItem({ ...editingItem, currency: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold outline-none"
                  >
                    <option value="USD">USD</option>
                    <option value="TJS">TJS</option>
                    <option value="RUB">RUB</option>
                  </select>
                </div>
              </div>

              {/* Выбор кассы */}
              <div>
                <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5 text-blue-600" />
                    <span>Касса зачисления средств *</span>
                  </span>
                  {(editingItem.cash_desk_id || editingItem.cash_desk) ? (
                    <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                      Выбрана касса
                    </span>
                  ) : (
                    <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                      ⚠️ Касса не определена
                    </span>
                  )}
                </label>
                <select
                  value={editingItem.cash_desk_id || editingItem.cash_desk || ''}
                  onChange={(e) => {
                    const selectedVal = e.target.value;
                    const selectedObj = allCashDesks.find(c => String(c.id) === String(selectedVal) || c.name === selectedVal);
                    const newDeskName = selectedObj?.name || selectedVal;
                    const newDeskId = selectedObj?.id || (UUID_REGEX.test(selectedVal) ? selectedVal : null);
                    const updatedComment = updateCommentWithCashDesk(editingItem.comment, newDeskName);
                    setEditingItem({
                      ...editingItem,
                      cash_desk: newDeskName,
                      cash_desk_id: newDeskId,
                      comment: updatedComment
                    });
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-blue-500 focus:bg-white transition cursor-pointer"
                >
                  {(!editingItem.cash_desk_id && !editingItem.cash_desk) && (
                    <option value="">-- Выберите кассу --</option>
                  )}
                  {editableCashDesks.map((c) => (
                    <option key={c.id || c.name} value={c.id || c.name}>
                      {c.icon} {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Дата *</label>
                  <input
                    type="date"
                    required
                    value={editingItem.date}
                    onChange={e => setEditingItem({ ...editingItem, date: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Способ оплаты</label>
                  <select
                    value={editingItem.method}
                    onChange={e => setEditingItem({ ...editingItem, method: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 outline-none"
                  >
                    <option value="CASH">Наличные</option>
                    <option value="BANK_TRANSFER">Банковский перевод</option>
                    <option value="CARD">Карта</option>
                  </select>
                </div>
              </div>

              {editingItem.contract && (
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 text-xs">
                  <span className="text-blue-900 font-semibold">Привязка к сделке:</span>
                  <span className="font-bold px-2.5 py-0.5 rounded-md bg-blue-600 text-white text-[11px]">
                    Договор № {editingItem.contract}
                  </span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Номер ПКО / Документ</label>
                <input
                  type="text"
                  value={editingItem.reference}
                  readOnly={editingItem.isCustomerPko}
                  onChange={e => setEditingItem({ ...editingItem, reference: e.target.value })}
                  placeholder="ПКО-0001..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 outline-none font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Плательщик / Клиент</label>
                <input
                  type="text"
                  value={editingItem.payer_name}
                  onChange={e => setEditingItem({ ...editingItem, payer_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Примечание</label>
                <textarea
                  rows="2"
                  value={editingItem.comment}
                  onChange={(e) => {
                    const val = e.target.value;
                    const parsedDesk = extractCashDeskFromComment(val);
                    setEditingItem({
                      ...editingItem,
                      comment: val,
                      cash_desk: parsedDesk || editingItem.cash_desk
                    });
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 outline-none resize-none font-medium text-slate-700"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={requestCloseEdit}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 font-bold text-white shadow-md hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                >
                  <Save className={`h-4 w-4 ${updateMutation.isPending ? 'animate-spin' : ''}`} />
                  <span>{updateMutation.isPending ? 'Сохранение...' : 'Сохранить'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New Income Order (ПКО) */}
      {canCreate && showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 px-5 py-3 text-white">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">Оформить приходный кассовый ордер (ПКО)</h3>
                  <p className="text-[11px] text-slate-300">Регистрация поступления денежных средств</p>
                </div>
              </div>
              <button
                onClick={requestCloseAdd}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-700 hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Optional deal link (Full width) */}
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Привязать к сделке / договору (необязательно):
                  </label>
                  <select
                    value={formData.deal_id}
                    onChange={handleDealSelect}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium outline-none focus:border-emerald-500 focus:bg-white"
                  >
                    <option value="">-- Прямое поступление (без привязки к сделке) --</option>
                    {dealsList.map(d => (
                      <option key={d.id} value={d.id}>
                        Договор {d.contract_number || `СД-${d.id}`} • {d.lead_name} ({d.project_name})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Payer Name */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    ФИО Плательщика / Клиент *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.payer_name}
                    onChange={e => setFormData({ ...formData, payer_name: e.target.value })}
                    placeholder="ФИО клиента или контрагента"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Method */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Способ оплаты *</label>
                  <select
                    value={formData.method}
                    onChange={e => setFormData({ ...formData, method: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    {paymentMethods.map(m => (
                      <option key={m.id || m.code || m.name} value={m.code || m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Amount and Currency */}
                <div>
                  <div className="grid grid-cols-5 gap-2">
                    <div className="col-span-3">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Сумма поступления *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={formData.amount}
                        onChange={e => setFormData({ ...formData, amount: e.target.value })}
                        placeholder="0.00"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-black text-slate-900 outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Валюта *
                      </label>
                      <select
                        value={formData.currency}
                        onChange={e => setFormData({ ...formData, currency: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                      >
                        <option value="USD">USD ($)</option>
                        <option value="TJS">TJS (Сомони)</option>
                        <option value="RUB">RUB (Рубль)</option>
                        <option value="EUR">EUR (€)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Date & Reference */}
                <div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Дата платежа *</label>
                      <input
                        type="date"
                        required
                        value={formData.date}
                        onChange={e => setFormData({ ...formData, date: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Номер чека / ПКО
                      </label>
                      <input
                        type="text"
                        value={formData.reference}
                        onChange={e => setFormData({ ...formData, reference: e.target.value })}
                        readOnly={Boolean(formData.deal_id)}
                        placeholder={formData.deal_id ? 'Номер будет присвоен автоматически' : 'Номер документа'}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Cash Desk Selection */}
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Wallet className="h-3 w-3 text-emerald-600" />
                      <span>Касса зачисления средств *</span>
                    </span>
                    {isManager && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-bold">
                        Персональная касса
                      </span>
                    )}
                  </label>
                  {isManager ? (
                    <div className="w-full rounded-xl border border-slate-200 bg-slate-100/90 px-3 py-1.5 text-xs font-bold text-slate-700 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span>💼</span>
                        <span>Касса менеджера (Дадочон)</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium">Фиксировано</span>
                    </div>
                  ) : (
                    <select
                      value={formData.cash_desk_id || formData.cash_desk}
                      onChange={e => {
                        const selectedObj = allCashDesks.find(c => c.id === e.target.value || c.name === e.target.value || c.code === e.target.value);
                        const isInv = selectedObj?.code === 'TOZON_PLAZA_INVESTMENT' || selectedObj?.name?.includes('Инвестиционная');
                        setFormData({
                          ...formData,
                          cash_desk_id: selectedObj?.id || e.target.value,
                          cash_desk: selectedObj?.name || e.target.value,
                          operation_type: isInv ? 'INVESTMENT' : 'STANDARD',
                          deal_id: isInv ? '' : formData.deal_id,
                          category: isInv ? 'Инвестиции партнёров' : formData.category
                        });
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500 cursor-pointer"
                    >
                      <option value="">-- Выберите кассу зачисления --</option>
                      {writableCashDesks.map(c => (
                        <option key={c.id || c.name} value={c.id || c.name}>
                          {c.icon} {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Investment Banner or Deal selection */}
                {(() => {
                  const selectedObj = allCashDesks.find(c => c.id === formData.cash_desk_id || c.name === formData.cash_desk);
                  const isInv = selectedObj?.code === 'TOZON_PLAZA_INVESTMENT' || selectedObj?.name?.includes('Инвестиционная') || formData.operation_type === 'INVESTMENT';
                  
                  if (isInv) {
                    return (
                      <div className="sm:col-span-2 p-2.5 bg-purple-50 border border-purple-200 rounded-xl text-xs flex items-center justify-between text-purple-900 font-medium">
                        <div className="flex items-center gap-2">
                          <span className="text-base">📈</span>
                          <div>
                            <div className="font-bold">Инвестиционная касса TOZON PLAZA</div>
                            <div className="text-[11px] text-purple-700">Взнос партнёра / инвестора не привязывается к сделке и не влияет на выручку от продаж квартир</div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-purple-600 text-white text-[10px] font-bold">Инвестиции</span>
                      </div>
                    );
                  }

                  return (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Привязать к сделке / договору (необязательно):
                      </label>
                      <select
                        value={formData.deal_id}
                        onChange={handleDealSelect}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium outline-none focus:border-emerald-500 focus:bg-white"
                      >
                        <option value="">-- Прямое поступление (без привязки к сделке) --</option>
                        {dealsList.map(d => (
                          <option key={d.id} value={d.id}>
                            Договор {d.contract_number || `СД-${d.id}`} • {d.lead_name} ({d.project_name})
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })()}

                {/* Partner / Investor Name */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    {(() => {
                      const selectedObj = allCashDesks.find(c => c.id === formData.cash_desk_id || c.name === formData.cash_desk);
                      return (selectedObj?.code === 'TOZON_PLAZA_INVESTMENT' || selectedObj?.name?.includes('Инвестиционная')) ? 'Партнёр / Инвестор *' : 'ФИО Плательщика / Клиент *';
                    })()}
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.payer_name}
                    onChange={e => setFormData({ ...formData, payer_name: e.target.value })}
                    placeholder={allCashDesks.find(c => c.id === formData.cash_desk_id || c.name === formData.cash_desk)?.code === 'TOZON_PLAZA_INVESTMENT' ? 'ФИО или наименование партнера/инвестора' : 'ФИО клиента или контрагента'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Method */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Способ оплаты *</label>
                  <select
                    value={formData.method}
                    onChange={e => setFormData({ ...formData, method: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    {paymentMethods.map(m => (
                      <option key={m.id || m.code || m.name} value={m.code || m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Project (for investment) */}
                {(() => {
                  const selectedObj = allCashDesks.find(c => c.id === formData.cash_desk_id || c.name === formData.cash_desk);
                  const isInv = selectedObj?.code === 'TOZON_PLAZA_INVESTMENT' || selectedObj?.name?.includes('Инвестиционная') || formData.operation_type === 'INVESTMENT';
                  if (!isInv) return null;
                  return (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Проект *</label>
                      <select
                        value={formData.project_id || '3'}
                        onChange={e => setFormData({ ...formData, project_id: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
                      >
                        <option value="3">ЖК TOZON PLAZA</option>
                      </select>
                    </div>
                  );
                })()}

                {/* Amount and Currency */}
                <div>
                  <div className="grid grid-cols-5 gap-2">
                    <div className="col-span-3">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Сумма поступления *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={formData.amount}
                        onChange={e => setFormData({ ...formData, amount: e.target.value })}
                        placeholder="0.00"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-black text-slate-900 outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Валюта *
                      </label>
                      <select
                        value={formData.currency}
                        onChange={e => setFormData({ ...formData, currency: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                      >
                        <option value="USD">USD ($)</option>
                        <option value="TJS">TJS (Сомони)</option>
                        <option value="RUB">RUB (Рубль)</option>
                        <option value="EUR">EUR (€)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Exchange Rate & USD Equivalent if TJS */}
                {formData.currency === 'TJS' && (
                  <div className="sm:col-span-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 grid grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Курс обмена TJS → USD *
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        min="0.0001"
                        required
                        value={formData.exchange_rate}
                        onChange={e => setFormData({ ...formData, exchange_rate: e.target.value })}
                        placeholder="10.90"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-slate-500 mb-1">Эквивалент USD (расчёт)</div>
                      <div className="text-sm font-black text-purple-700">
                        {formData.amount && formData.exchange_rate && parseFloat(formData.exchange_rate) > 0
                          ? `$ ${(parseFloat(formData.amount) / parseFloat(formData.exchange_rate)).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`
                          : '$ 0.00 USD'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Date & Reference */}
                <div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Дата платежа *</label>
                      <input
                        type="date"
                        required
                        value={formData.date}
                        onChange={e => setFormData({ ...formData, date: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Номер чека / ПКО
                      </label>
                      <input
                        type="text"
                        value={formData.reference}
                        onChange={e => setFormData({ ...formData, reference: e.target.value })}
                        readOnly={Boolean(formData.deal_id)}
                        placeholder={formData.deal_id ? 'Номер будет присвоен автоматически' : 'Номер документа'}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>

                {/* DDS Article, Purpose, Basis for Investment */}
                {(() => {
                  const selectedObj = allCashDesks.find(c => c.id === formData.cash_desk_id || c.name === formData.cash_desk);
                  const isInv = selectedObj?.code === 'TOZON_PLAZA_INVESTMENT' || selectedObj?.name?.includes('Инвестиционная') || formData.operation_type === 'INVESTMENT';
                  if (!isInv) return null;
                  return (
                    <>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Статья ДДС *</label>
                        <select
                          value={formData.category || 'Инвестиции партнёров'}
                          onChange={e => setFormData({ ...formData, category: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-purple-900 outline-none focus:border-purple-500"
                        >
                          <option value="Инвестиции партнёров">Финансовая деятельность • Инвестиции партнёров</option>
                          {incomeCategories.filter(c => c.name !== 'Инвестиции партнёров').map(c => (
                            <option key={c.id || c.name} value={c.name}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Основание</label>
                        <input
                          type="text"
                          value={formData.basis || ''}
                          onChange={e => setFormData({ ...formData, basis: e.target.value })}
                          placeholder="например, Инвестиционный договор №..."
                          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs outline-none focus:border-purple-500"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Назначение платежа</label>
                        <input
                          type="text"
                          value={formData.purpose || ''}
                          onChange={e => setFormData({ ...formData, purpose: e.target.value })}
                          placeholder="например, Взнос на строительство корпуса Б..."
                          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs outline-none focus:border-purple-500"
                        />
                      </div>
                    </>
                  );
                })()}

                {/* Comment (Full width) */}
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Примечание</label>
                  <input
                    type="text"
                    value={formData.comment}
                    onChange={e => setFormData({ ...formData, comment: e.target.value })}
                    placeholder="Дополнительные детали..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={requestCloseAdd}
                  className="rounded-xl border border-slate-300 px-4 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={addMutation.isPending || (!isManager && !formData.cash_desk_id && !formData.cash_desk)}
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-1.5 text-xs font-bold text-white shadow-md hover:from-emerald-700 hover:to-teal-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{addMutation.isPending ? 'Сохранение...' : 'Зафиксировать приход'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Printable Receipt Modal */}
      {printableIncome && (
        <PaymentReceiptPrintModal
          payment={printableIncome}
          deal={printableIncome.deal}
          onClose={() => setPrintableIncome(null)}
        />
      )}
      {/* Historical PKO TJS Reconciliation Modal */}
      {reconcilingItem && (
        <HistoricalPkoReconcileModal
          payment={reconcilingItem}
          onClose={() => setReconcilingItem(null)}
        />
      )}
      {/* Bulk Historical PKO Reconciliation Modal */}
      {showBulkModal && (
        <BulkPkoReconcileModal
          items={(allYearsResponse?.list || rawList).filter(requiresTjsReconciliation)}
          onClose={() => setShowBulkModal(false)}
        />
      )}
    </div>
  );
};



import { cashDesksForScope } from '../../utils/accountingScope';
import { formatFinanceText } from '../../utils/financeDisplay';
import { ConversionPurpose, hasConversionPurpose } from './ConversionPurpose';
import { InvestmentSummaryCard } from './InvestmentSummaryCard';
import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { financeApi } from '../../api/finance.api';
import { dictionariesApi } from '../../api/dictionaries.api';
import { useModalDismiss } from '../../hooks/useModalDismiss';
import { FinanceTabs } from '../../components/FinanceTabs';
import { useAuth } from '../auth/AuthContext';
import { 
  DEFAULT_CASH_DESKS, 
  buildCashDesksList,
  extractCashDeskFromComment, 
  updateCommentWithCashDesk,
  cleanCashDeskFromComment,
  resolveCashDesk
} from '../../utils/cashDesks';
import { 
  Wallet, TrendingUp, TrendingDown, RefreshCw, Calendar, ArrowUpRight, 
  ArrowDownRight, FileText, Search, CreditCard, Filter, ArrowRightLeft,
  DollarSign, CheckCircle2, Coins, X, Edit, Ban, AlertCircle, Save, Printer,
  Maximize2, Minimize2, FileSpreadsheet
} from 'lucide-react';
import { PaymentReceiptPrintModal } from './PaymentReceiptPrintModal';
import { ExpenseReceiptPrintModal } from './ExpenseReceiptPrintModal';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import dayjs from 'dayjs';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isValidUuid = (val) => Boolean(val && typeof val === 'string' && UUID_REGEX.test(val.trim()));

// Derive card status from the displayed currency balances, not the server activity flag.
const cashDeskBalanceState = (desk) => {
  const balances = ['balanceUsd', 'balanceTjs', 'balanceRub'].map(key => {
    const value = Number(desk?.[key] ?? 0);
    return Number.isFinite(value) ? Number(value.toFixed(2)) : 0;
  });
  return {
    hasBalance: balances.some(value => value !== 0),
    hasFunds: balances.some(value => value > 0)
  };
};

export const CATEGORY_DEFINITIONS = [
  { code: 'ALL', name: 'Все категории' },
  { code: 'PARTNER_INVESTMENT', name: 'Инвестиции партнёров' },
  { code: 'SALES_INCOME', name: 'Поступления по сделкам' },
  { code: 'BUILDING_MATERIALS', name: 'Строительные материалы' },
  { code: 'SALARY', name: 'Заработная плата' },
  { code: 'RENT', name: 'Аренда и коммунальные услуги' },
  { code: 'MARKETING', name: 'Маркетинг и реклама' },
  { code: 'TAXES', name: 'Налоги и сборы' },
  { code: 'UTILITIES', name: 'Хозяйственные расходы' },
  { code: 'INTERNAL_TRANSFER', name: 'Внутренние перемещения между кассами' },
  { code: 'CURRENCY_CONVERSION', name: 'Конвертация валюты' },
  { code: 'OTHER', name: 'Прочее' }
];

/**
 * Unified Cashflow Filter Normalizer for screen data, Excel exports, and React Query key
 */
export const buildCashflowFilters = ({
  year,
  startDate,
  endDate,
  selectedCashDeskId,
  currency,
  typeFilter,
  categoryFilter,
  search
}) => {
  if (startDate && endDate && startDate > endDate) {
    return { invalidDateRange: true };
  }

  const hasDateRange = Boolean(startDate || endDate);
  const filters = {};

  if (hasDateRange) {
    filters.year = 'ALL';
  } else if (year && year !== 'ALL') {
    filters.year = Number(year);
  } else {
    filters.year = 'ALL';
  }

  if (startDate) filters.date_from = startDate;
  if (endDate) filters.date_to = endDate;

  if (selectedCashDeskId && selectedCashDeskId !== 'ALL') {
    if (!isValidUuid(selectedCashDeskId)) {
      console.error('Attempted to send non-UUID cash_desk_id to API:', selectedCashDeskId);
      return { invalidCashDeskId: true };
    }
    filters.cash_desk_id = selectedCashDeskId;
  }

  if (currency && currency !== 'ALL') {
    filters.currency = currency;
  }

  if (typeFilter && typeFilter !== 'ALL') {
    filters.type = typeFilter;
  }

  if (categoryFilter && categoryFilter !== 'ALL') {
    filters.category = categoryFilter;
  }

  if (search && search.trim()) {
    filters.search = search.trim();
  }

  return filters;
};

export const CashflowPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isManager = user?.role === 'SALES_MANAGER';

  const [accountingScope, setAccountingScope] = useState('AB');
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('tozon_cashflow_view_mode') || 'compact');
  const [year, setYear] = useState(new Date().getFullYear());
  const [currency, setCurrency] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL'); // ALL, INCOME, EXPENSE
  const [search, setSearch] = useState('');
  const [selectedCashDeskId, setSelectedCashDeskId] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [globalRate, setGlobalRate] = useState('9.27');
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [showAllDesks, setShowAllDesks] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [printableIncome, setPrintableIncome] = useState(null);
  const [printableExpense, setPrintableExpense] = useState(null);
  const [isExporting, setIsExporting] = useState(false);

  const activeFilters = useMemo(() => ({ ...buildCashflowFilters({
    year,
    startDate,
    endDate,
    selectedCashDeskId,
    currency,
    typeFilter,
    categoryFilter,
    search
  }), accounting_scope: accountingScope }), [year, startDate, endDate, selectedCashDeskId, currency, typeFilter, categoryFilter, search, accountingScope]);

  const dateRangeError = activeFilters.invalidDateRange ? 'Дата "С" не может быть позже Даты "По"' : null;

  const handleExportExcel = async () => {
    if (activeFilters.invalidDateRange) {
      alert('Ошибка: Дата "С" не может быть позже Даты "По"');
      return;
    }
    try {
      setIsExporting(true);
      const blob = await financeApi.exportCashflowExcel(activeFilters);

      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      const todayStr = dayjs().format('YYYY-MM-DD');
      link.setAttribute('download', `DDS_TOZON_PLAZA_${accountingScope}_${todayStr}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export error:', err);
      alert(`Ошибка при выгрузке Excel: ${err.message || 'Не удалось сформировать отчёт'}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleResetFilters = () => {
    setSelectedCashDeskId('ALL');
    setStartDate('');
    setEndDate('');
    setCategoryFilter('ALL');
    setCurrency('ALL');
    setTypeFilter('ALL');
    setSearch('');
    setYear(new Date().getFullYear());
  };

  useEffect(() => {
    localStorage.setItem('tozon_cashflow_view_mode', viewMode);
  }, [viewMode]);

  const queryClient = useQueryClient();

  const { data: rawCashDesksDict = [] } = useQuery({
    queryKey: ['dictionaries', 'CASH_DESK'],
    queryFn: () => dictionariesApi.getItems('CASH_DESK')
  });

  const cashDesksDict = useMemo(() => cashDesksForScope(rawCashDesksDict, accountingScope), [rawCashDesksDict, accountingScope]);

  const { data: usersList = [] } = useQuery({
    queryKey: ['users-for-cashflow-desks'],
    queryFn: async () => {
      const res = await api.get('/users');
      return res.data?.users || res.users || [];
    }
  });

  const allCashDesks = useMemo(() => cashDesksForScope(buildCashDesksList(cashDesksDict, usersList), accountingScope), [cashDesksDict, usersList, accountingScope]);

  const { data: eskhataRateResponse } = useQuery({
    queryKey: ['eskhata-rate'],
    queryFn: financeApi.getEskhataRate,
    staleTime: 10 * 60 * 1000
  });

  const eskhataData = eskhataRateResponse?.data || eskhataRateResponse || {};
  const isEskhataAvailable = Boolean(eskhataData?.available !== false && eskhataData?.sellRate);
  const liveEskhataRate = isEskhataAvailable ? String(eskhataData.sellRate) : '';
  const isEskhataStale = Boolean(eskhataData?.isStale);

  useEffect(() => {
    if (isEskhataAvailable && liveEskhataRate) {
      setGlobalRate(prev => prev === liveEskhataRate ? prev : liveEskhataRate);
      setConvertForm(prev => {
        if (prev.exchange_rate === liveEskhataRate) return prev;
        return { ...prev, exchange_rate: liveEskhataRate };
      });
    }
  }, [isEskhataAvailable, liveEskhataRate]);

  const [convertForm, setConvertForm] = useState({
    from_currency: 'USD',
    to_currency: 'TJS',
    from_cash_desk_id: '',
    to_cash_desk_id: '',
    from_amount: '',
    exchange_rate: '',
    date: dayjs().format('YYYY-MM-DD'),
    method: 'CASH',
    reference: '',
    comment: ''
  });

  useEffect(() => {
    if (cashDesksDict && cashDesksDict.length >= 2) {
      setConvertForm(prev => {
        const akmal = cashDesksDict.find(d => d.code === 'SALES_MANAGER' || (d.name && d.name.includes('Акмалхон')));
        const ilhom = cashDesksDict.find(d => d.code === 'MAIN_CASHIER' || (d.name && d.name.includes('Илхомчон')));
        const nextFrom = prev.from_cash_desk_id || akmal?.id || cashDesksDict[0].id;
        const nextTo = prev.to_cash_desk_id || ilhom?.id || (cashDesksDict[1] ? cashDesksDict[1].id : cashDesksDict[0].id);
        if (prev.from_cash_desk_id === nextFrom && prev.to_cash_desk_id === nextTo) return prev;
        return {
          ...prev,
          from_cash_desk_id: nextFrom,
          to_cash_desk_id: nextTo
        };
      });
    }
  }, [cashDesksDict]);

  const isConvertDirty = Boolean(convertForm.from_amount && parseFloat(convertForm.from_amount) > 0 || convertForm.comment.trim());
  const { requestClose: requestCloseConvert } = useModalDismiss({
    isOpen: showConvertModal,
    onClose: () => setShowConvertModal(false),
    isDirty: isConvertDirty,
    confirmMessage: 'Введенная операция обмена валюты не сохранена. Закрыть окно?'
  });

  const { requestClose: requestCloseEdit } = useModalDismiss({
    isOpen: Boolean(editingItem),
    onClose: () => setEditingItem(null),
    isDirty: Boolean(editingItem?.amount && parseFloat(editingItem.amount) > 0),
    confirmMessage: 'Изменения проводки не сохранены. Закрыть окно?'
  });

  const { data: response, isLoading, error: loadError, refetch } = useQuery({
    queryKey: ['finance-cashflow', activeFilters],
    queryFn: () => financeApi.getCashflow(activeFilters),
    enabled: !activeFilters.invalidDateRange
  });

  const convertMutation = useMutation({
    mutationFn: financeApi.convertCurrency,
    onError: (error) => alert(`Не удалось выполнить конвертацию: ${error.message}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance-cashflow'] });
      queryClient.invalidateQueries({ queryKey: ['finance-income'] });
      queryClient.invalidateQueries({ queryKey: ['finance-expenses'] });
      setShowConvertModal(false);
      const akmal = cashDesksDict.find(d => d.code === 'SALES_MANAGER' || (d.name && d.name.includes('Акмалхон')));
      const ilhom = cashDesksDict.find(d => d.code === 'MAIN_CASHIER' || (d.name && d.name.includes('Илхомчон')));
      setConvertForm({
        from_currency: 'USD',
        to_currency: 'TJS',
        from_cash_desk_id: akmal?.id || (cashDesksDict[0] ? cashDesksDict[0].id : ''),
        to_cash_desk_id: ilhom?.id || (cashDesksDict[1] ? cashDesksDict[1].id : ''),
        from_amount: '',
        exchange_rate: liveEskhataRate,
        date: dayjs().format('YYYY-MM-DD'),
        method: 'CASH',
        reference: '',
        comment: ''
      });
    }
  });

  const updateIncomeMutation = useMutation({
    mutationFn: financeApi.updateIncome,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance-cashflow'] });
      queryClient.invalidateQueries({ queryKey: ['finance-income'] });
      setEditingItem(null);
    },
    onError: (err) => {
      alert(`Ошибка при сохранении ПКО: ${err.message}`);
    }
  });

  const updateExpenseMutation = useMutation({
    mutationFn: financeApi.updateExpense,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance-cashflow'] });
      queryClient.invalidateQueries({ queryKey: ['finance-expenses'] });
      setEditingItem(null);
    },
    onError: (err) => {
      alert(`Ошибка при сохранении РКО: ${err.message}`);
    }
  });

  const deleteIncomeMutation = useMutation({
    mutationFn: financeApi.deleteIncome,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance-cashflow'] });
      queryClient.invalidateQueries({ queryKey: ['finance-income'] });
    },
    onError: (err) => {
      alert(`Ошибка при аннулировании ПКО: ${err.message}`);
    }
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: financeApi.deleteExpense,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance-cashflow'] });
      queryClient.invalidateQueries({ queryKey: ['finance-expenses'] });
    },
    onError: (err) => {
      alert(`Ошибка при аннулировании РКО: ${err.message}`);
    }
  });

  const cashflowData = response || { 
    summaryByCurrency: {}, 
    availableCurrencies: ['USD', 'TJS'], 
    monthlyData: [], 
    chartCurrency: 'USD',
    transactions: [] 
  };

  const summary = cashflowData.summaryByCurrency || {};
  const transactions = cashflowData.transactions || [];
  const availableYears = cashflowData.availableYears && cashflowData.availableYears.length > 0
    ? cashflowData.availableYears
    : [year - 1, year, year + 1, year + 2];

  // Calculate Consolidated Equivalent Balance
  const usdNet = summary.USD?.netCashflow || 0;
  const tjsNet = summary.TJS?.netCashflow || 0;
  const rateNum = parseFloat(globalRate) || 10.90;
  const totalEquivalentInTjs = (usdNet * rateNum) + tjsNet;
  const totalEquivalentInUsd = usdNet + (rateNum > 0 ? (tjsNet / rateNum) : 0);

  const handleConvertSubmit = (e) => {
    e.preventDefault();
    const cleanAmount = String(convertForm.from_amount || '').replace(',', '.').trim();
    if (!cleanAmount || Number(cleanAmount) <= 0) return;
    const cleanRate = String(convertForm.exchange_rate || '').replace(',', '.').trim();
    convertMutation.mutate({
      ...convertForm,
      from_amount: cleanAmount,
      exchange_rate: cleanRate || convertForm.exchange_rate
    });
  };

  const handleEditClick = (t) => {
    const isIncome = t.type === 'INCOME';
    const isConv = Boolean(t.conversion_id) || 
                   (t.reference && (t.reference.includes('КОНВ') || t.reference.includes('ОБМЕН'))) ||
                   (t.category === 'Конвертация валюты');

    const targetDeskId = t.cash_desk_id || t.cashDeskId;
    const extractedCommentDesk = extractCashDeskFromComment(t.comment);
    const resolved = resolveCashDesk(targetDeskId || t.cash_desk_name || extractedCommentDesk, allCashDesks);
    const resolvedDeskId = resolved?.id || targetDeskId || null;
    const resolvedDeskName = resolved?.name || t.cash_desk_name || allCashDesks[0]?.name || '';
    const cleanComment = cleanCashDeskFromComment(t.comment);

    setEditingItem({
      id: t.rawId,
      type: t.type,
      amount: t.amount,
      originalAmount: t.amount,
      currency: t.currency,
      originalCurrency: t.currency,
      date: t.date,
      originalDate: t.date,
      method: t.method || 'CASH',
      originalMethod: t.method || 'CASH',
      reference: t.reference || '',
      originalReference: t.reference || '',
      comment: cleanComment,
      originalComment: cleanComment,
      cash_desk: resolvedDeskName,
      originalCashDesk: resolvedDeskName,
      cash_desk_id: resolvedDeskId,
      originalCashDeskId: resolvedDeskId,
      category: t.category || 'Прочее',
      originalCategory: t.category || 'Прочее',
      recipient: t.counterparty || '',
      originalRecipient: t.counterparty || '',
      payer_name: t.counterparty || '',
      originalPayerName: t.counterparty || '',
      isConversion: isConv
    });
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editingItem) return;

    // PATCH semantics: construct only modified fields
    const patchPayload = { id: editingItem.id };

    if (!editingItem.isConversion) {
      if (Number(editingItem.amount) !== Number(editingItem.originalAmount)) {
        patchPayload.amount = Number(editingItem.amount);
      }
      if (editingItem.currency !== editingItem.originalCurrency) {
        patchPayload.currency = editingItem.currency;
      }
    }

    if (editingItem.date !== editingItem.originalDate) {
      patchPayload.date = editingItem.date;
    }
    if (editingItem.method !== editingItem.originalMethod) {
      patchPayload.method = editingItem.method;
    }
    if (editingItem.reference !== editingItem.originalReference) {
      patchPayload.reference = editingItem.reference;
    }
    if (editingItem.comment !== editingItem.originalComment || editingItem.cash_desk !== editingItem.originalCashDesk) {
      const cleanComm = cleanCashDeskFromComment(editingItem.comment);
      const finalComment = updateCommentWithCashDesk(cleanComm, editingItem.cash_desk);
      patchPayload.comment = finalComment;
      patchPayload.description = finalComment;
    }
    if (editingItem.cash_desk !== editingItem.originalCashDesk || editingItem.cash_desk_id !== editingItem.originalCashDeskId) {
      if (editingItem.cash_desk_id) {
        patchPayload.cash_desk_id = editingItem.cash_desk_id;
      }
      if (editingItem.cash_desk) {
        patchPayload.cash_desk = editingItem.cash_desk;
      }
    }

    if (editingItem.type === 'INCOME') {
      if (editingItem.payer_name !== editingItem.originalPayerName) {
        patchPayload.payer_name = editingItem.payer_name;
      }
      if (Object.keys(patchPayload).length === 1) {
        setEditingItem(null);
        return;
      }
      updateIncomeMutation.mutate(patchPayload);
    } else {
      if (editingItem.recipient !== editingItem.originalRecipient) {
        patchPayload.recipient = editingItem.recipient;
      }
      if (editingItem.category !== editingItem.originalCategory) {
        patchPayload.category = editingItem.category;
      }
      if (Object.keys(patchPayload).length === 1) {
        setEditingItem(null);
        return;
      }
      updateExpenseMutation.mutate(patchPayload);
    }
  };

  const handleVoidClick = (t) => {
    const isIncome = t.type === 'INCOME';
    const typeLabel = isIncome ? 'приходный ордер (ПКО)' : 'расходный ордер (РКО)';
    if (window.confirm(`Аннулировать ${typeLabel} "${t.reference}" на сумму ${t.amount} ${t.currency}? Ордер останется в журнале ПКО или РКО.${t.voidIncludesAutoConversion ? ' Связанные ПКО и РКО автоконвертации тоже будут аннулированы.' : ''}`)) {
      if (isIncome) {
        deleteIncomeMutation.mutate(t.rawId);
      } else {
        deleteExpenseMutation.mutate(t.rawId);
      }
    }
  };

  const serverDesks = cashflowData.cashDesksSummary || [];
  
  // Объединяем со всеми кассами из allCashDesks
  const cashDesksListWithBalances = allCashDesks.map(desk => {
    const found = serverDesks.find(sd => sd.id === desk.id || (sd.name && desk.name && sd.name.toLowerCase() === desk.name.toLowerCase()));
    return {
      id: desk.id,
      code: desk.code,
      name: desk.name,
      displayName: desk.name.replace(/^Касса Менеджера:\s*/i, 'Менеджер '),
      icon: desk.icon || '🏢',
      isAnalytical: !!found?.isAnalytical,
      resultDetails: found?.resultDetails || [],
      balanceUsd: found ? found.balanceUsd : 0,
      balanceTjs: found ? found.balanceTjs : 0,
      balanceRub: found?.balanceRub || 0,
      totalIncomeUsd: found ? found.totalIncomeUsd : 0,
      totalExpenseUsd: found ? found.totalExpenseUsd : 0,
      totalIncomeTjs: found ? found.totalIncomeTjs : 0,
      totalExpenseTjs: found ? found.totalExpenseTjs : 0,
      ...cashDeskBalanceState(found)
    };
  });

  // Добавляем кассы из сервера, которых не было в allCashDesks
  serverDesks.forEach(sd => {
    if (sd.id && isValidUuid(sd.id) && !cashDesksListWithBalances.some(cd => cd.id === sd.id)) {
      cashDesksListWithBalances.push({
        id: sd.id,
        code: sd.code,
        name: sd.name,
        displayName: sd.name.replace(/^Касса Менеджера:\s*/i, 'Менеджер '),
        icon: '💼',
        isAnalytical: !!sd.isAnalytical,
        resultDetails: sd.resultDetails || [],
        balanceUsd: sd.balanceUsd,
        balanceTjs: sd.balanceTjs,
        balanceRub: sd.balanceRub || 0,
        totalIncomeUsd: sd.totalIncomeUsd || 0,
        totalExpenseUsd: sd.totalExpenseUsd || 0,
        totalIncomeTjs: sd.totalIncomeTjs || 0,
        totalExpenseTjs: sd.totalExpenseTjs || 0,
        ...cashDeskBalanceState(sd)
      });
    }
  });

  const availableCategories = useMemo(() => {
    const list = [...CATEGORY_DEFINITIONS];
    if (cashflowData?.transactions) {
      cashflowData.transactions.forEach(t => {
        if (t.category) {
          const catStr = String(t.category).trim();
          const exists = list.some(c => c.code === catStr || c.name === catStr);
          if (!exists) {
            list.push({ code: catStr, name: catStr });
          }
        }
      });
    }
    return list;
  }, [cashflowData]);

  // Calculate Consolidated Equivalent Balance
  const totalUsdEquivalent = (summary.USD?.netCashflow || 0) + ((summary.TJS?.netCashflow || 0) / rateNum);
  const totalTjsEquivalent = (summary.TJS?.netCashflow || 0) + ((summary.USD?.netCashflow || 0) * rateNum);

  const displayedDesks = (isManager 
    ? cashDesksListWithBalances.filter(d => d.name.includes('Дадочон')) 
    : cashDesksListWithBalances
  ).filter(d => isManager ? true : (showAllDesks ? true : d.hasBalance));

  const activeDesksCount = cashDesksListWithBalances.filter(d => d.hasBalance).length;

  const renderTransactionRows = (txList) => {
    if (!txList || txList.length === 0) {
      return (
        <tr>
          <td colSpan={10} className="p-8 text-center text-slate-400">
            Нет финансовых операций по заданным критериям
          </td>
        </tr>
      );
    }

    return txList.map((t) => {
      const isIncome = t.type === 'INCOME';
      const isConversion = t.category === 'Конвертация валюты' || t.title?.includes('Конвертация') || Boolean(t.conversion_id);
      return (
        <tr key={t.id} className={`transition ${isConversion ? 'bg-indigo-50/30 hover:bg-indigo-50/60' : 'hover:bg-slate-50'}`}>
          <td className="py-2 px-2.5 pl-4  text-slate-600">
            <div className="flex items-center gap-1 font-bold">
              <Calendar className="h-3 w-3 text-slate-400" />
              {dayjs(t.date).format('DD.MM.YYYY')}
            </div>
          </td>
          <td className="py-2 px-2 ">
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-extrabold ${
              isConversion
                ? 'bg-indigo-100 text-indigo-800'
                : isIncome
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-rose-100 text-rose-800'
            }`}>
              {isConversion ? (
                <ArrowRightLeft className="h-2.5 w-2.5" />
              ) : isIncome ? (
                <ArrowUpRight className="h-2.5 w-2.5" />
              ) : (
                <ArrowDownRight className="h-2.5 w-2.5" />
              )}
              {isConversion ? 'КОНВЕРТАЦИЯ' : isIncome ? 'ПРИХОД' : 'РАСХОД'}
            </span>
          </td>
          <td className="py-2 px-2 font-bold text-slate-900 font-mono ">
            {t.document_number || t.reference}
          </td>
          <td className="py-2 px-2 ">
            {t.account_name || t.method === 'BANK_TRANSFER' ? (
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-50 border border-cyan-200/80 text-cyan-900 font-bold text-[10px]">
                <span>🏛️</span>
                <span>Счёт: {t.account_name || t.cash_desk_name || 'Банковский счёт'}</span>
              </div>
            ) : isConversion ? (
              <div className="flex flex-col gap-0.5">
                <div className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded font-bold text-[10px] ${
                  isIncome ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/60' : 'bg-rose-50 text-rose-800 border border-rose-200/60'
                }`}>
                  <span>{isIncome ? 'В:' : 'Из:'}</span>
                  <span>{t.cash_desk_name || (isIncome ? 'Касса зачисления' : 'Касса списания')}</span>
                </div>
                {t.counterpart_cash_desk_name && (
                  <div className="text-[9px] text-indigo-600 font-bold pl-1 flex items-center gap-0.5">
                    <span>{isIncome ? '←' : '→'}</span>
                    <span>{t.counterpart_cash_desk_name}</span>
                  </div>
                )}
              </div>
            ) : t.operation_type === 'INTERNAL_CASH_TRANSFER' || t.transfer_id ? (
              <div className="flex flex-col gap-0.5">
                <div className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded font-bold text-[10px] ${
                  isIncome ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/60' : 'bg-rose-50 text-rose-800 border border-rose-200/60'
                }`}>
                  <span>{isIncome ? 'В:' : 'Из:'}</span>
                  <span>{t.cash_desk_name}</span>
                </div>
                {t.counterpart_cash_desk_name && (
                  <div className="text-[9px] text-slate-500 font-medium pl-1 flex items-center gap-0.5">
                    <span>{isIncome ? '←' : '→'}</span>
                    <span>{t.counterpart_cash_desk_name}</span>
                  </div>
                )}
              </div>
            ) : isIncome ? (
              <div className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/60 font-bold text-[10px]">
                <span>В:</span>
                <span>{t.cash_desk_name || 'Главная касса'}</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-rose-50 text-rose-800 border border-rose-200/60 font-bold text-[10px]">
                <span>Из:</span>
                <span>{t.cash_desk_name || 'Главная касса'}</span>
              </div>
            )}
          </td>
          <td className="py-2 px-2 ">
            <div className="font-bold text-slate-900" title={t.counterparty}>{t.counterparty}</div>
            <div className="text-[9px] text-slate-400">{t.conversion_main_title || t.title}</div>
          </td>
          <td className="py-2 px-2 ">
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
              isConversion ? 'bg-indigo-100 text-indigo-800 font-bold' : 'bg-slate-100 text-slate-700'
            }`}>
              {t.category}
            </span>
          </td>
          <td className="py-2 px-2 ">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600">
              <CreditCard className="h-2.5 w-2.5 text-slate-400" />
              {t.method === 'CASH' ? 'Наличные' : t.method === 'BANK_TRANSFER' ? 'Банк' : t.method}
            </span>
          </td>
          <td className={`py-2 px-2.5 text-right font-black text-xs font-mono  ${
            isIncome ? 'text-emerald-600' : 'text-rose-600'
          }`}>
            {isIncome ? '+' : '-'}{t.amount.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {t.currency}
          </td>
          {hasConversionPurpose(t) ? (
            <td className="py-2 px-2 text-slate-500 max-w-[260px]">
              <ConversionPurpose item={t} original={t.comment} />
            </td>
          ) : (
          <td className="py-2 px-2 text-slate-500 " title={formatFinanceText(t.comment)}>
            {t.comment ? formatFinanceText(t.comment).replace(/\[Касса:\s*[^\]]+\]\s*/gi, '').replace(/\[IDEMP:[^\]]+\]\s*/gi, '').trim() || '-' : '-'}
          </td>
          )}
          <td className="py-2 px-2.5 pr-4 text-right ">
            <div className="flex items-center justify-end gap-1">
              {!isConversion && (
                <button
                  onClick={() => {
                    if (t.type === 'INCOME') {
                      setPrintableIncome({
                        document_number: t.document_number,
                        id: t.rawId,
                        deal_id: t.dealId,
                        dealId: t.dealId,
                        deal: t.deal,
                        dealDate: t.dealDate,
                        amount: t.amount,
                        amount_minor: t.amount_minor || Math.round(t.amount * 100),
                        currency: t.currency,
                        payment_date: t.date,
                        payer_name: t.payer_name || t.counterparty,
                        contract: t.contract,
                        contract_number: t.contract,
                        reference: t.reference,
                        comment: (t.comment || '').replace(/\[IDEMP:[^\]]+\]\s*/gi, '').trim(),
                        method: t.method,
                        created_by_name: t.createdByName
                      });
                    } else {
                      setPrintableExpense({
                        document_number: t.document_number,
                        id: t.rawId,
                        amount: t.amount,
                        amount_minor: t.amount_minor || Math.round(t.amount * 100),
                        currency: t.currency,
                        expense_date: t.date,
                        recipient: t.recipient || t.counterparty,
                        category: t.category,
                        reference: t.reference,
                        description: (t.description || t.comment || '').replace(/\[IDEMP:[^\]]+\]\s*/gi, '').trim(),
                        method: t.method,
                        exchange_rate: t.exchange_rate || null,
                        amount_usd: t.amount_usd || null,
                        created_by_name: t.createdByName
                      });
                    }
                  }}
                  title={t.type === 'INCOME' ? 'Печать ПКО (Квитанция)' : 'Печать РКО (Ордер расхода)'}
                  className={`p-1 rounded-md text-slate-400 transition cursor-pointer ${
                    t.type === 'INCOME' ? 'hover:text-emerald-600 hover:bg-emerald-50' : 'hover:text-rose-600 hover:bg-rose-50'
                  }`}
                >
                  <Printer className="h-3.5 w-3.5" />
                </button>
              )}
              {isAdmin && (
                <>
                  <button
                    onClick={() => handleEditClick(t)}
                    title="Редактировать запись (Админ)"
                    className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                  >
                    <Edit className="h-3.5 w-3.5" />
                  </button>
                  {t.canVoid && (
                    <button
                      onClick={() => handleVoidClick(t)}
                      title="Аннулировать ордер"
                      aria-label="Аннулировать ордер"
                      disabled={deleteIncomeMutation.isPending || deleteExpenseMutation.isPending}
                      className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                  )}
                </>
              )}
            </div>
          </td>
        </tr>
      );
    });
  };

  if (loadError) return (
    <div role="alert" className="p-6 rounded-2xl border border-red-200 bg-red-50 text-red-800">
      <h2 className="font-bold mb-2">Не удалось загрузить финансовые данные</h2>
      <p>{loadError.message}</p>
      <button type="button" onClick={() => refetch()} className="mt-4 px-4 py-2 rounded-lg bg-white border border-red-200">Повторить загрузку</button>
    </div>
  );

  return (
    <>
      <style>{`
        .dds-journal th, .dds-journal td {
          padding: 8px 6px;
          vertical-align: top;
          white-space: normal;
          overflow-wrap: anywhere;
        }
        .dds-journal th { font-size: 10px; letter-spacing: 0; }
        .dds-journal td > div, .dds-journal td > span { max-width: 100%; }
        .dds-journal td:nth-child(4) span { min-width: 0; }
        .dds-journal td:nth-child(8) { font-size: 11px; }
        .dds-journal td:last-child > div { gap: 2px; flex-wrap: wrap; }
      `}</style>
      {viewMode === 'compact' ? (
        <div className="flex flex-col h-[calc(100vh-102px)] min-h-[560px] max-h-[calc(100vh-102px)] gap-2 overflow-hidden animate-in fade-in duration-150">
        {/* Tier 1: Header Row */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-xl bg-blue-600 text-white shadow-xs">
              <Wallet className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-black text-slate-900 tracking-tight">
                ДДС (Движение денежных средств)
                <select aria-label="Раздельный учёт ДДС" value={accountingScope} onChange={event => { setAccountingScope(event.target.value); setSelectedCashDeskId('ALL'); setConvertForm(current => ({ ...current, from_cash_desk_id: '', to_cash_desk_id: '' })); }} className="ml-3 rounded-lg border border-blue-200 bg-white px-2 py-1 text-xs">
                  <option value="AB">Блоки А и Б</option><option value="VG">Блоки В и Г — отдельно</option>
                </select>
              </h1>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                🖥️ Кокпит в 1 экран
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-xl bg-slate-200/80 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setViewMode('compact')}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer bg-white text-blue-700 shadow-2xs font-extrabold"
                title="Все данные на одном экране без прокрутки страницы"
              >
                <Minimize2 className="h-3 w-3" />
                <span>В 1 экран</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('expanded')}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer text-slate-600 hover:text-slate-900"
                title="Развернутый полностраничный вид с длинной прокруткой"
              >
                <Maximize2 className="h-3 w-3" />
                <span>Развернутый</span>
              </button>
            </div>

            <button
              onClick={() => refetch()}
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
              title="Обновить данные"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExporting}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-3 py-1 text-[11px] font-bold transition shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Выгрузить отчёт ДДС в Excel"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              <span>{isExporting ? 'Формирование отчёта…' : 'Выгрузить в Excel'}</span>
            </button>

            {isAdmin && (
              <button
                onClick={() => setShowConvertModal(true)}
                className="flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-1 text-[11px] font-bold text-white transition shadow-2xs cursor-pointer"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>Конвертация</span>
              </button>
            )}
          </div>
        </div>

        {/* Tier 2: Finance Navigation Tabs */}
        <FinanceTabs compact={true} className="shrink-0" />

        {/* Tier 3: Consolidated Capital & Cash Desks Ribbon */}
        <div className="shrink-0 rounded-2xl bg-linear-to-r from-slate-950 via-indigo-950 to-slate-900 text-white p-2.5 px-3.5 shadow-sm border border-indigo-900/50 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          {/* Left: Total Capital */}
          <div className="flex items-center gap-3">
            <div>
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-indigo-300 block leading-tight">
                {isManager ? 'Подотчетная касса:' : 'Сводный капитал:'}
              </span>
              <div className="flex items-baseline gap-1.5 font-mono">
                <span className="text-base sm:text-lg font-black text-white">
                  ${totalUsdEquivalent.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <span className="text-[10px] font-bold text-indigo-300">USD</span>
                <span className="text-[10px] font-semibold text-indigo-200/90 ml-0.5">
                  (≈ {totalTjsEquivalent.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} TJS)
                </span>
              </div>
            </div>

            <div className="hidden lg:flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 text-[10px] border border-white/10">
              <span>🏦 Курс Эсхата:</span>
              <strong className="text-amber-300 font-bold">{liveEskhataRate}</strong>
              <span>TJS</span>
            </div>
          </div>

          {/* Center: Cash Desks interactive badges */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold text-indigo-200 flex items-center gap-1">
              <Wallet className="h-3 w-3 text-amber-300" />
              <span>Кассы:</span>
            </span>
            {displayedDesks.map(desk => {
              const deskId = desk.id;
              const isFiltered = selectedCashDeskId === deskId;
              return (
                <button
                  key={desk.id || desk.name}
                  type="button"
                  onClick={() => {
                    if (!deskId || !isValidUuid(deskId)) {
                      alert(`Ошибка: Касса "${desk.name}" не имеет валидного UUID идентификатора`);
                      return;
                    }
                    setSelectedCashDeskId(isFiltered ? 'ALL' : deskId);
                  }}
                  className={`flex items-center gap-1.5 px-2 py-0.5 rounded-xl text-[10px] font-mono transition cursor-pointer border ${
                    isFiltered
                      ? 'bg-white text-slate-900 border-white font-black shadow-xs ring-2 ring-amber-400'
                      : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                  }`}
                  title={`Фильтр по кассе: ${desk.displayName}`}
                >
                  <span className="text-xs">{desk.icon}</span>
                  <span className="font-sans font-bold text-[10px]">
                    {desk.displayName.replace('Касса компании "Тозон" (Илхомчон)', 'Илхомчон').replace('Касса Отдела продаж (Акмалхон)', 'Акмалхон').replace('Касса Менеджера: ', '')}:
                  </span>
                  <span className={desk.balanceUsd >= 0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                    ${desk.balanceUsd.toLocaleString('ru-RU', { maximumFractionDigits: 0 })}
                  </span>
                  <span className="text-indigo-200/60">|</span>
                  <span className={desk.balanceTjs < 0 ? 'text-rose-300 font-bold' : 'text-indigo-100 font-semibold'}>
                    {(desk.balanceTjs || 0).toLocaleString('ru-RU', { maximumFractionDigits: 0 })} TJS
                  </span>
                </button>
              );
            })}
            {selectedCashDeskId !== 'ALL' && (
              <button
                onClick={() => setSelectedCashDeskId('ALL')}
                className="text-[10px] text-amber-300 hover:text-white px-1.5 py-0.5 rounded bg-amber-500/20 flex items-center gap-0.5 cursor-pointer font-bold"
                title="Сбросить выбор кассы"
              >
                <span>×</span>
                <span>Все кассы</span>
              </button>
            )}
          </div>

          {/* Right: Quick metric tags */}
          <div className="hidden xl:flex items-center gap-2 text-[10px] font-semibold text-indigo-200">
            <span className="px-2 py-0.5 rounded-md bg-white/10 border border-white/10">
              🔄 Обмен: <strong className="text-rose-300">-${(cashflowData.conversionsSummary?.totalConvertedFromUsd || 0).toLocaleString()}</strong> → <strong className="text-emerald-300">+{(cashflowData.conversionsSummary?.totalConvertedToTjs || 0).toLocaleString()} TJS</strong>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white/10 border border-white/10">
              ⏳ Рассрочка: <strong className="text-emerald-300">${(cashflowData.salesSummary?.totalReceivableSumUsd || 0).toLocaleString()}</strong>
            </span>
          </div>
        </div>

        {/* Tier 4: Middle Analytics Row (Chart + 4 Mini Cards, ~140px fixed) */}
        <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-2 h-36">
          {/* Left: Monthly Chart (7 cols) */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-2 shadow-2xs flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between pb-0.5 text-xs">
              <span className="font-extrabold text-slate-800 flex items-center gap-1.5 text-[11px]">
                <Calendar className="h-3 w-3 text-blue-600" />
                <span>Сравнение поступлений и выплат ({cashflowData.chartCurrency || 'USD'}) за {year} г.</span>
              </span>
              <div className="flex items-center gap-1">
                <div className="flex items-center gap-2 text-[10px] mr-2 text-slate-500 font-semibold">
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>Приход</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500 inline-block"></span>Расход</span>
                </div>
                {availableYears.map(y => (
                  <button
                    key={y}
                    onClick={() => setYear(y)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer ${
                      year === y ? 'bg-blue-600 text-white' : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 min-h-0 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashflowData.monthlyData || []} margin={{ top: 2, right: 6, left: -24, bottom: -6 }}>
                  <CartesianGrid strokeDasharray="2 2" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#64748b' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#64748b' }} tickFormatter={(v) => v >= 1000 ? `${(v/1000).toFixed(0)}k` : v} />
                  <Tooltip
                    cursor={{ fill: '#f8fafc' }}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '11px', padding: '4px 8px' }}
                    formatter={(val, name) => [`${val.toLocaleString()} ${cashflowData.chartCurrency || 'USD'}`, name === 'income' ? 'Поступления' : 'Выплаты']}
                  />
                  <Bar dataKey="income" name="income" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={16} />
                  <Bar dataKey="expense" name="expense" fill="#f43f5e" radius={[3, 3, 0, 0]} maxBarSize={16} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Right: 4 mini summary cards (5 cols) in a 2x2 grid */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-1.5">
            {/* 1. USD Saldo */}
            <div className="bg-white rounded-2xl border border-blue-200 p-2 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-[10px] font-bold text-blue-700">
                <span>💵 Сальдо USD</span>
                <span className="px-1.5 py-0.2 rounded bg-blue-50 text-[10px] border border-blue-100 font-mono font-black">
                  ${(summary.USD?.netCashflow || 0).toLocaleString('ru-RU', { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-center text-[10px] mt-1 font-mono">
                <div className="bg-emerald-50/80 rounded p-0.5">
                  <span className="text-[8px] text-emerald-600 block">Приход</span>
                  <span className="font-bold text-emerald-700 truncate block">+${(summary.USD?.totalIncome || 0).toLocaleString()}</span>
                </div>
                <div className="bg-rose-50/80 rounded p-0.5">
                  <span className="text-[8px] text-rose-600 block">Расход</span>
                  <span className="font-bold text-rose-700 truncate block">-${(summary.USD?.totalExpense || 0).toLocaleString()}</span>
                </div>
                <div className={`rounded p-0.5 font-bold ${(summary.USD?.netCashflow || 0) >= 0 ? 'bg-blue-50 text-blue-800' : 'bg-rose-50 text-rose-800'}`}>
                  <span className="text-[8px] text-slate-500 block">Сальдо</span>
                  <span className="truncate block font-black">${(summary.USD?.netCashflow || 0).toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* 2. TJS Saldo */}
            <div className="bg-white rounded-2xl border border-emerald-200 p-2 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-[10px] font-bold text-emerald-700">
                <span>🇹🇯 Сальдо TJS</span>
                <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-[10px] border border-emerald-100 font-mono font-black">
                  {(summary.TJS?.netCashflow || 0).toLocaleString('ru-RU', { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-center text-[10px] mt-1 font-mono">
                <div className="bg-emerald-50/80 rounded p-0.5">
                  <span className="text-[8px] text-emerald-600 block">Приход</span>
                  <span className="font-bold text-emerald-700 truncate block">+{(summary.TJS?.totalIncome || 0).toLocaleString()}</span>
                </div>
                <div className="bg-rose-50/80 rounded p-0.5">
                  <span className="text-[8px] text-rose-600 block">Расход</span>
                  <span className="font-bold text-rose-700 truncate block">-{(summary.TJS?.totalExpense || 0).toLocaleString()}</span>
                </div>
                <div className={`rounded p-0.5 font-bold ${(summary.TJS?.netCashflow || 0) >= 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
                  <span className="text-[8px] text-slate-500 block">Сальдо</span>
                  <span className="truncate block font-black">{(summary.TJS?.netCashflow || 0).toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* 3. FX Gain / Loss */}
            <div className="bg-white rounded-2xl border border-indigo-200 p-2 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-[10px] font-bold text-indigo-700">
                <span>📈 Курсовая разница</span>
                <span className={`px-1 py-0.2 rounded text-[8px] font-bold ${
                  (cashflowData.fxSummary?.isProfit ?? true) ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {(cashflowData.fxSummary?.isProfit ?? true) ? 'ВЫГОДА' : 'УБЫТОК'}
                </span>
              </div>
              <div className="mt-1 flex items-baseline justify-between font-mono">
                <span className={`text-xs font-black ${(cashflowData.fxSummary?.isProfit ?? true) ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {(cashflowData.fxSummary?.fxGainLossUsd || 0) >= 0 ? '+' : ''}${(cashflowData.fxSummary?.fxGainLossUsd || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <span className="text-[9px] text-slate-500">
                  Курс: {cashflowData.fxSummary?.avgIncomeRate || 10.80} / {cashflowData.fxSummary?.avgExpenseRate || 10.90}
                </span>
              </div>
            </div>

            {/* 4. Operations Count & Receivables */}
            <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                <span>📊 Всего операций</span>
                <span className="text-[9px] font-black text-blue-600">{transactions.length} ордеров</span>
              </div>
              <div className="mt-1 flex items-baseline justify-between text-[10px]">
                <span className="text-slate-500 font-semibold">⏳ Рассрочка:</span>
                <span className="font-mono font-bold text-emerald-700">
                  ${(cashflowData.salesSummary?.totalReceivableSumUsd || 0).toLocaleString('ru-RU', { maximumFractionDigits: 0 })}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Tier 5: Unified Journal Table (flex-1 min-h-0, scrollable internally) */}
        <div className="flex-1 min-h-0 flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xs overflow-hidden">
          {/* Integrated Toolbar Header */}
          <div className="px-3 py-1.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-600 shrink-0" />
              <span className="text-xs font-black text-slate-900">
                Единый журнал кассовых и банковских операций (ДДС)
              </span>
              <span className="px-2 py-0.2 rounded-full bg-slate-200/80 text-[10px] font-bold text-slate-600">
                {transactions.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Cash Desk Select */}
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-slate-500 font-semibold">Касса:</span>
                <select
                  value={selectedCashDeskId}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val !== 'ALL' && !isValidUuid(val)) {
                      alert('Ошибка: Выбранная касса не имеет валидного UUID');
                      return;
                    }
                    setSelectedCashDeskId(val);
                  }}
                  aria-label="Фильтр по кассе"
                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-800 outline-none focus:border-blue-500 transition cursor-pointer max-w-[160px] truncate"
                >
                  <option value="ALL">Все кассы</option>
                  {cashDesksListWithBalances.map(d => (
                    <option key={d.id} value={d.id}>{d.displayName}</option>
                  ))}
                </select>
              </div>

              {/* Date Range: Date From & Date To */}
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-slate-500 font-semibold">С:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  aria-label="Дата начала периода"
                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-800 outline-none focus:border-blue-500 transition"
                />
                <span className="text-[10px] text-slate-500 font-semibold">По:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  aria-label="Дата окончания периода"
                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-800 outline-none focus:border-blue-500 transition"
                />
              </div>

              {/* Category Select */}
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-slate-500 font-semibold">Категория:</span>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Фильтр по категории"
                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-800 outline-none focus:border-blue-500 transition cursor-pointer max-w-[160px] truncate"
                >
                  {availableCategories.map(c => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </select>
              </div>

              {/* Currency Filter */}
              <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[10px] font-bold">
                {['ALL', 'USD', 'TJS', 'RUB'].map(cur => (
                  <button
                    key={cur}
                    onClick={() => setCurrency(cur)}
                    className={`px-2 py-0.5 rounded transition cursor-pointer ${
                      currency === cur ? 'bg-white text-blue-700 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cur === 'ALL' ? 'Все валюты' : cur}
                  </button>
                ))}
              </div>

              {/* Type Filter */}
              <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[10px] font-bold">
                {[
                  { id: 'ALL', label: 'Все' },
                  { id: 'INCOME', label: 'Приход' },
                  { id: 'EXPENSE', label: 'Расход' }
                ].map(t => (
                  <button
                    key={t.id}
                    onClick={() => setTypeFilter(t.id)}
                    className={`px-2 py-0.5 rounded transition cursor-pointer ${
                      typeFilter === t.id ? 'bg-slate-900 text-white shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Search Box */}
              <div className="relative w-40">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Поиск..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Текстовый поиск ордеров"
                  className="w-full rounded-lg border border-slate-200 bg-white pl-6 pr-5 py-0.5 text-[11px] text-slate-900 outline-none focus:border-blue-500 transition"
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Reset Filters Button */}
              {(selectedCashDeskId !== 'ALL' || startDate || endDate || categoryFilter !== 'ALL' || currency !== 'ALL' || typeFilter !== 'ALL' || search) && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold transition cursor-pointer"
                  title="Сбросить все выбранные фильтры"
                >
                  <X className="h-3 w-3" />
                  <span>Сбросить</span>
                </button>
              )}
            </div>
          </div>

          {/* Table Body with Sticky Header */}
          <div className="flex-1 overflow-y-auto overflow-x-auto min-h-0">
            <table className="dds-journal w-full table-fixed text-left border-collapse text-[11px]">
              <colgroup>{[8, 8, 8, 14, 13, 10, 6, 11, 15, 7].map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
              <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px] z-10 shadow-2xs">
                <tr>
                  <th className="py-2 px-2.5 pl-4">Дата</th>
                  <th className="py-2 px-2">Тип</th>
                  <th className="py-2 px-2">Документ</th>
                  <th className="py-2 px-2">Касса / Счёт</th>
                  <th className="py-2 px-2">Контрагент / Клиент</th>
                  <th className="py-2 px-2">Категория</th>
                  <th className="py-2 px-2">Способ</th>
                  <th className="py-2 px-2.5 text-right">Сумма операции</th>
                  <th className="py-2 px-2">Примечание</th>
                  <th className="py-2 px-2.5 pr-4 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {renderTransactionRows(transactions)}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      ) : (
      /* Expanded Classic View */
      <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header and Quick Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-500/20">
              <Wallet className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
                <span>Движение денежных средств (ДДС)</span>
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Сводный баланс касс, чистый денежный поток, валютообмен и единый журнал кассовых операций
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-xl bg-slate-200/80 p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('compact')}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg transition cursor-pointer text-slate-600 hover:text-slate-900"
              title="Все данные на одном экране без прокрутки страницы"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>В 1 экран</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('expanded')}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg transition cursor-pointer bg-white text-blue-700 shadow-2xs font-extrabold"
              title="Развернутый полностраничный вид"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Развернутый</span>
            </button>
          </div>

          <button
            onClick={() => refetch()}
            className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
            title="Обновить данные"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting}
            className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-4 py-2 text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title="Выгрузить отчёт ДДС в Excel"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            <span>{isExporting ? 'Формирование отчёта…' : 'Выгрузить в Excel'}</span>
          </button>

          {isAdmin && (
            <button
              onClick={() => setShowConvertModal(true)}
              className="flex items-center gap-2 rounded-2xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-bold text-white transition shadow-sm cursor-pointer"
            >
              <ArrowRightLeft className="h-4 w-4" />
              <span>Конвертация / Обмен валют</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <FinanceTabs />

      {/* Main Consolidated KPI Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-linear-to-br from-slate-950 via-indigo-950 to-slate-900 text-white p-6 md:p-8 shadow-xl border border-indigo-900/50">
        <div className="relative z-10 flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-200 border border-indigo-500/30 backdrop-blur-md">
                {isManager ? 'ОСТАТОК В ВАШЕЙ ПОДОТЧЁТНОЙ КАССЕ' : 'СВОДНЫЙ КАПИТАЛ КОМПАНИИ (ФАКТИЧЕСКИЙ ОСТАТОК СРЕДСТВ)'}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/10 text-white border border-white/10 backdrop-blur-md">
                <span>🏦 Курс Эсхата (Продажа): 1 USD =</span>
                <strong className="text-amber-300 font-black">{liveEskhataRate}</strong>
                <span>TJS</span>
              </span>
            </div>

            <div className="pt-1">
              <div className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white flex items-baseline gap-2 flex-wrap">
                <span>${totalUsdEquivalent.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span className="text-xl font-bold text-indigo-300">USD</span>
                <span className="text-base sm:text-lg font-bold text-indigo-200/90 ml-1">
                  (≈ {totalTjsEquivalent.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} сомони (TJS))
                </span>
              </div>
              <p className="text-xs text-indigo-300/80 mt-1">
                {isManager ? 'Фактический остаток средств в вашей персональной кассе менеджера' : 'Фактический общий остаток денежных средств во всех кассах компании'}
              </p>
            </div>

            {/* Cash desks breakdown pills */}
            <div className="mt-4 space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-indigo-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5 text-amber-300" />
                  <span>{isManager ? 'Ваша персональная касса:' : 'Фактический остаток в кассах (у кого сколько средств):'}</span>
                </span>
                {search && !isManager && (
                  <button
                    onClick={() => setSearch('')}
                    className="text-[10px] text-amber-300 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Сбросить фильтр кассы ({search})</span>
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap text-xs">
                {displayedDesks.length === 0 ? (
                  <div className="text-xs text-indigo-300/80 bg-white/5 px-3 py-1.5 rounded-xl border border-white/10">
                    {isManager ? 'В вашей кассе остаток 0' : 'Во всех кассах остаток 0'}
                  </div>
                ) : (
                  displayedDesks.map((desk) => {
                    const deskId = desk.id;
                    const isFiltered = selectedCashDeskId === deskId;
                    const hasUsd = Math.abs(desk.balanceUsd) > 0.001;
                    const hasTjs = Math.abs(desk.balanceTjs) > 0.001;
                    const hasRub = Math.abs(desk.balanceRub) > 0.001;

                    return (
                      <button
                        key={desk.id || desk.name}
                        type="button"
                        onClick={() => {
                          if (!deskId || !isValidUuid(deskId)) {
                            alert(`Ошибка: Касса "${desk.name}" не имеет валидного UUID идентификатора`);
                            return;
                          }
                          setSelectedCashDeskId(isFiltered ? 'ALL' : deskId);
                        }}
                        className={`flex items-center gap-2.5 px-3.5 py-2 rounded-2xl border backdrop-blur-md transition cursor-pointer text-left ${
                          isFiltered
                            ? 'bg-white text-slate-900 border-white shadow-lg scale-105 ring-2 ring-amber-400'
                            : 'bg-white/15 hover:bg-white/25 border-white/20 text-white shadow-sm'
                        }`}
                        title={desk.isAnalytical ? `Финансовый результат, не денежные средства. ${(desk.resultDetails || []).map(r=>`${r.asset}: принято ${r.costTjs} TJS, продано ${r.proceedsTjs} TJS, расходы ${r.sellingCostTjs} TJS`).join('; ')}` : 'Нажмите для фильтрации операций по этой кассе'}
                      >
                        <span className="text-base">{desk.icon}</span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[11px] font-bold ${isFiltered ? 'text-slate-900' : 'text-indigo-100'}`}>
                              {desk.displayName}
                            </span>
                            {isFiltered && (
                              <span className="text-[9px] bg-blue-600 text-white px-1.5 py-0.2 rounded font-bold">
                                выбрано
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 font-mono font-black text-xs mt-0.5">
                            {hasUsd && (
                              <span className={desk.balanceUsd < 0 ? (isFiltered ? 'text-rose-600' : 'text-rose-300') : (isFiltered ? 'text-emerald-700' : 'text-emerald-300')}>
                                ${desk.balanceUsd.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            )}
                            <span className={isFiltered ? (desk.balanceTjs < 0 ? 'text-rose-600 font-bold' : 'text-slate-600 font-semibold') : (desk.balanceTjs < 0 ? 'text-rose-300 font-bold' : 'text-indigo-200/90')}>
                              | {(desk.balanceTjs || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TJS
                            </span>
                            {hasRub && (
                              <span className={isFiltered ? 'text-purple-700' : 'text-purple-300'}>
                                | {desk.balanceRub.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowConvertModal(true)}
              className="flex items-center gap-2 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 px-4 py-2.5 text-xs font-bold text-white transition backdrop-blur-md cursor-pointer"
            >
              <Coins className="h-4 w-4 text-amber-300" />
              <span>Сконвертировать USD в TJS</span>
            </button>
          </div>
        </div>

        {/* Sales, Area, Discounts & Receivables metrics grid inside Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-indigo-500/20 text-xs">
          <div className="rounded-2xl bg-white/10 p-3.5 border border-white/10 backdrop-blur-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-indigo-200 text-[11px] font-semibold">
              <span>📐 Продано площади</span>
              <span className="text-indigo-300">Договоры</span>
            </div>
            <div className="my-1.5">
              <span className="text-xl font-black text-white">
                {(cashflowData.salesSummary?.totalSoldAreaM2 || 0).toLocaleString('ru-RU')} <span className="text-xs font-bold text-indigo-300">м²</span>
              </span>
            </div>
            <p className="text-[10px] text-indigo-300/80 truncate">
              Сумма: ${(cashflowData.salesSummary?.totalContractSumUsd || 0).toLocaleString()} USD
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 p-3.5 border border-white/10 backdrop-blur-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-indigo-200 text-[11px] font-semibold">
              <span>🏷️ Предоставлено скидок</span>
              <span className="text-amber-300 text-[10px] font-bold">Скидка</span>
            </div>
            <div className="my-1.5">
              <span className="text-xl font-black text-amber-300">
                ${(cashflowData.salesSummary?.totalDiscountSumUsd || 0).toLocaleString('ru-RU', { minimumFractionDigits: 0 })} <span className="text-xs font-bold text-indigo-200">USD</span>
              </span>
            </div>
            <p className="text-[10px] text-indigo-300/80 truncate">
              ≈ {((cashflowData.salesSummary?.totalDiscountSumUsd || 0) * rateNum).toLocaleString('ru-RU', { maximumFractionDigits: 0 })} сомони
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 p-3.5 border border-white/10 backdrop-blur-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-indigo-200 text-[11px] font-semibold">
              <span>⏳ Ожидаемый остаток (Рассрочка)</span>
              <span className="text-emerald-300 text-[10px] font-bold">К оплате</span>
            </div>
            <div className="my-1.5">
              <span className="text-xl font-black text-emerald-300">
                ${(cashflowData.salesSummary?.totalReceivableSumUsd || 0).toLocaleString('ru-RU', { minimumFractionDigits: 0 })} <span className="text-xs font-bold text-indigo-200">USD</span>
              </span>
            </div>
            <p className="text-[10px] text-indigo-300/80 truncate">
              ≈ {((cashflowData.salesSummary?.totalReceivableSumUsd || 0) * rateNum).toLocaleString('ru-RU', { maximumFractionDigits: 0 })} сомони к внесению
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 p-3.5 border border-white/10 backdrop-blur-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-indigo-200 text-[11px] font-semibold">
              <span>🔄 Сконвертировано ({year} г.)</span>
              <span className="text-indigo-300 text-[10px]">Касса</span>
            </div>
            <div className="my-1.5 flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-black text-rose-300">
                -${(cashflowData.conversionsSummary?.totalConvertedFromUsd || 0).toLocaleString()} USD
              </span>
              <span className="text-indigo-400">→</span>
              <span className="text-sm font-black text-emerald-300">
                +{(cashflowData.conversionsSummary?.totalConvertedToTjs || 0).toLocaleString()} TJS
              </span>
            </div>
            <p className="text-[10px] text-indigo-300/80">
              {cashflowData.conversionsSummary?.conversionOperationsCount || 0} операций обмена
            </p>
          </div>
        </div>
      </div>

      {/* Currency Balances & FX Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* USD Cash Flow Card */}
        <div className="rounded-3xl border border-blue-200 bg-white p-5 shadow-2xs relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-700 uppercase tracking-wider flex items-center gap-1.5">
                <span>💵</span> Сальдо в USD ($)
              </span>
              <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                USD
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 mt-3 text-center">
              <div className="p-1.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                <span className="text-[9px] font-bold text-emerald-700 block">Приход</span>
                <span className="text-xs font-black text-emerald-800 mt-0.5 block truncate">
                  +${(summary.USD?.totalIncome || 0).toLocaleString()}
                </span>
              </div>
              <div className="p-1.5 rounded-xl bg-rose-50/70 border border-rose-100">
                <span className="text-[9px] font-bold text-rose-700 block">Расход</span>
                <span className="text-xs font-black text-rose-800 mt-0.5 block truncate">
                  -${(summary.USD?.totalExpense || 0).toLocaleString()}
                </span>
              </div>
              <div className={`p-1.5 rounded-xl border ${
                (summary.USD?.netCashflow || 0) >= 0 ? 'bg-blue-50/70 border-blue-100 text-blue-900' : 'bg-red-50/70 border-red-100 text-red-900'
              }`}>
                <span className="text-[9px] font-bold text-slate-600 block">Сальдо</span>
                <span className="text-xs font-black mt-0.5 block truncate">
                  ${(summary.USD?.netCashflow || 0).toLocaleString()}
                </span>
              </div>
            </div>
          </div>
          <p className="text-[10px] text-slate-400 mt-2">Остаток в долларовой кассе</p>
        </div>

        {/* TJS Cash Flow Card */}
        <div className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-2xs relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
                <span>🇹🇯</span> Сальдо в TJS (Сомони)
              </span>
              <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-100">
                TJS
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 mt-3 text-center">
              <div className="p-1.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                <span className="text-[9px] font-bold text-emerald-700 block">Приход</span>
                <span className="text-xs font-black text-emerald-800 mt-0.5 block truncate">
                  +{(summary.TJS?.totalIncome || 0).toLocaleString()}
                </span>
              </div>
              <div className="p-1.5 rounded-xl bg-rose-50/70 border border-rose-100">
                <span className="text-[9px] font-bold text-rose-700 block">Расход</span>
                <span className="text-xs font-black text-rose-800 mt-0.5 block truncate">
                  -{(summary.TJS?.totalExpense || 0).toLocaleString()}
                </span>
              </div>
              <div className={`p-1.5 rounded-xl border ${
                (summary.TJS?.netCashflow || 0) >= 0 ? 'bg-emerald-50/70 border-emerald-100 text-emerald-900' : 'bg-red-50/70 border-red-100 text-red-900'
              }`}>
                <span className="text-[9px] font-bold text-slate-600 block">Сальдо</span>
                <span className="text-xs font-black mt-0.5 block truncate">
                  {(summary.TJS?.netCashflow || 0).toLocaleString()}
                </span>
              </div>
            </div>
          </div>
          <p className="text-[10px] text-slate-400 mt-2">Остаток в кассе сомони</p>
        </div>

        {/* FX Gain / Loss Card */}
        <div className="rounded-3xl border border-indigo-200 bg-white p-5 shadow-2xs relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1.5">
                <span>📈</span> Курсовая разница ({year})
              </span>
              <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${
                (cashflowData.fxSummary?.isProfit ?? true) ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
              }`}>
                {(cashflowData.fxSummary?.isProfit ?? true) ? 'ВЫГОДА' : 'УБЫТОК'}
              </span>
            </div>

            <div className="mt-2">
              <div className={`text-xl font-black ${
                (cashflowData.fxSummary?.isProfit ?? true) ? 'text-emerald-700' : 'text-rose-700'
              }`}>
                {(cashflowData.fxSummary?.fxGainLossUsd || 0) >= 0 ? '+' : ''}
                ${(cashflowData.fxSummary?.fxGainLossUsd || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                <span className="text-[11px] font-bold text-slate-500 ml-1 block sm:inline">
                  ({(cashflowData.fxSummary?.fxGainLossTjs || 0) >= 0 ? '+' : ''}
                  {(cashflowData.fxSummary?.fxGainLossTjs || 0).toLocaleString()} TJS)
                </span>
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Экономия за счет разницы курсов оплат и расходов
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 mt-2 pt-2 border-t border-slate-100 text-[10px]">
            <div>
              <span className="text-slate-400 block">Курс приёма:</span>
              <strong className="text-slate-800 font-bold">{cashflowData.fxSummary?.avgIncomeRate || 10.80}</strong>
            </div>
            <div>
              <span className="text-slate-400 block">Курс расхода:</span>
              <strong className="text-slate-800 font-bold">{cashflowData.fxSummary?.avgExpenseRate || 10.90}</strong>
            </div>
          </div>
        </div>

        {/* Global Stats Card */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Всего операций</span>
            <span className="p-1.5 rounded-xl bg-slate-100 text-slate-600">📊</span>
          </div>
          <div className="my-1">
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {transactions.length} <span className="text-xs font-normal text-slate-400">ордеров</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-0.5">ПКО, РКО и автоконвертации</p>
          </div>
          <div className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
            <TrendingUp className="h-3 w-3" />
            <span>Сквозной кассовый учет</span>
          </div>
        </div>
      </div>

      {/* Cash Desks Detailed Overview Section */}
      <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Wallet className="h-5 w-5 text-blue-600" />
              <span>Остатки наличных средств по кассам и сотрудникам</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Текущие фактические средства в распоряжении бухгалтерии, руководства и менеджеров продаж
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAllDesks(!showAllDesks)}
              className="text-xs font-bold text-slate-600 hover:text-blue-600 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200 transition cursor-pointer"
            >
              {showAllDesks ? 'Скрыть кассы с нулевым остатком' : `Показать все кассы (${cashDesksListWithBalances.length})`}
            </button>
            <div className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-100">
              С остатком: <span className="font-black">{activeDesksCount}</span>
            </div>
          </div>
        </div>

        {displayedDesks.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 rounded-2xl border border-slate-100">
            <p className="font-bold text-slate-600">Нет касс с ненулевым остатком</p>
            <button
              onClick={() => setShowAllDesks(true)}
              className="mt-2 text-blue-600 font-bold hover:underline cursor-pointer"
            >
              Показать все зарегистрированные кассы компании
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
            {displayedDesks.map((desk) => {
              const isFiltered = search.toLowerCase() === desk.name.toLowerCase();
              return (
                <div
                  key={desk.name}
                  className={`p-4 rounded-2xl border transition relative flex flex-col justify-between gap-3 ${
                    isFiltered
                      ? 'border-blue-500 bg-blue-50/50 shadow-md ring-2 ring-blue-500/20'
                      : desk.hasBalance
                        ? 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
                        : 'border-slate-100 bg-slate-50/60 opacity-80'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-2xl">{desk.icon}</span>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                        desk.hasFunds
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                          : 'bg-slate-100 text-slate-400'
                      }`}>
                        {desk.isAnalytical ? (desk.balanceTjs < 0 ? 'Убыток' : desk.balanceTjs > 0 ? 'Прибыль' : 'Результат 0') : (desk.hasFunds ? 'Есть средства' : 'Нет средств')}
                      </span>
                    </div>

                    <h4 className="text-xs font-black text-slate-900 line-clamp-2 leading-tight">
                      {desk.displayName}
                    </h4>
                    {desk.isAnalytical && <><p className="text-[10px] text-slate-500 mt-1">Финансовый результат · не денежные средства</p>{desk.resultDetails.map((r,i)=><p key={i} className="text-[10px] text-slate-600 mt-1">{r.asset}: принято {r.costTjs.toLocaleString('ru-RU')} TJS → продано {r.proceedsTjs.toLocaleString('ru-RU')} TJS</p>)}</>}
                    {desk.isAnalytical && desk.resultDetails.filter(r=>r.receivable).map(r=>(
                      <section key={r.asset + r.date} className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-slate-800">
                        <h5 className="font-bold">Долг покупателя · {r.asset}</h5>
                        <p className="mt-1 font-bold">{r.receivable.principal.toLocaleString('ru-RU')} сомони на дату реализации</p>
                        <p className="mt-1">Получено к этой дате: {r.receivable.received.toLocaleString('ru-RU')} сомони</p>
                        <ul className="mt-2 space-y-1">
                          {r.receivable.schedule.map(p=>(
                            <li key={p.date} className="flex justify-between gap-2">
                              <span>{p.date.split('-').reverse().join('.')}</span>
                              <span>{p.amount.toLocaleString('ru-RU')} сомони</span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-slate-600">График по договорённости. Последующие оплаты здесь автоматически не учитываются.</p>
                      </section>
                    ))}

                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-slate-400 font-sans text-[11px]">USD ($):</span>
                      <span className={`font-black ${desk.balanceUsd > 0 ? 'text-emerald-600' : desk.balanceUsd < 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                        ${desk.balanceUsd.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-slate-400 font-sans text-[11px]">TJS (Сомони):</span>
                      <span className={`font-black ${desk.balanceTjs > 0 ? 'text-blue-600' : desk.balanceTjs < 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                        {(desk.balanceTjs || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>

                    {desk.balanceRub !== 0 && (
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-slate-400 font-sans text-[11px]">RUB (₽):</span>
                        <span className="font-black text-purple-600">
                          {desk.balanceRub.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSearch(isFiltered ? '' : desk.name)}
                    className={`w-full py-1.5 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      isFiltered
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    <Search className="h-3 w-3" />
                    <span>{isFiltered ? 'Сбросить фильтр' : 'Показать проводки'}</span>
                  </button>
                </div>
              );
            })}
            <InvestmentSummaryCard />
          </div>
        )}
        {displayedDesks.length === 0 && <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5"><InvestmentSummaryCard /></div>}
      </div>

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
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cur === 'ALL' ? 'Все валюты' : cur}
            </button>
          ))}

          <span className="text-xs font-bold text-slate-500 mx-2">Тип:</span>
          {[
            { id: 'ALL', label: 'Все' },
            { id: 'INCOME', label: 'Приход (ПКО)' },
            { id: 'EXPENSE', label: 'Расход (РКО)' }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setTypeFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                typeFilter === t.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-bold text-slate-500 px-2">Год:</span>
            {availableYears.map(y => (
              <button
                key={y}
                onClick={() => setYear(y)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                  year === y
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {y}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Поиск по ордерам ДДС..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition"
            />
          </div>
        </div>
      </div>

      {/* Monthly Dynamics Chart */}
      <div className="rounded-3xl bg-white p-6 shadow-2xs border border-slate-200">
        <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-blue-600" />
            Сравнение поступлений и выплат ({cashflowData.chartCurrency || 'USD'}) за {year} год
          </span>
          <span className="text-xs text-slate-400 font-medium">Доходы vs Расходы</span>
        </h3>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={cashflowData.monthlyData || []} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dy={8} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(val) => val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val} />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{ borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.05)' }}
                formatter={(val, name) => [`${val.toLocaleString()} ${cashflowData.chartCurrency || 'USD'}`, name === 'income' ? 'Поступления' : 'Выплаты']}
              />
              <Legend verticalAlign="top" height={36} iconType="circle" />
              <Bar dataKey="income" name="Поступления (+)" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={30} />
              <Bar dataKey="expense" name="Выплаты (-)" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={30} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Unified Transaction Ledger */}
      <div className="rounded-3xl bg-white shadow-2xs border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <FileText className="h-4 w-4 text-blue-600" />
            <span>Единый журнал кассовых и банковских операций (ДДС)</span>
          </h3>
          <span className="text-xs font-semibold text-slate-400">
            Найдено операций: {transactions.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="dds-journal w-full table-fixed text-[11px] text-left">
            <colgroup>{[8, 8, 8, 14, 13, 10, 6, 11, 15, 7].map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
              <tr>
                <th className="p-3.5 pl-5">Дата</th>
                <th className="p-3.5">Тип</th>
                <th className="p-3.5">Документ</th>
                <th className="p-3.5">Касса / Счёт</th>
                <th className="p-3.5">Контрагент / Клиент</th>
                <th className="p-3.5">Статья / Категория</th>
                <th className="p-3.5">Способ оплаты</th>
                <th className="p-3.5 text-right">Сумма операции</th>
                <th className="p-3.5">Примечание</th>
                <th className="p-3.5 pr-5 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {renderTransactionRows(transactions)}
            </tbody>
          </table>
        </div>
      </div>
    </div>
    )}

      {/* Admin Edit Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-900 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <Edit className="h-5 w-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold">Редактирование {editingItem.type === 'INCOME' ? 'прихода (ПКО)' : 'расхода (РКО)'}</h3>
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

            <form onSubmit={handleSaveEdit} className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Сумма *</span>
                    {editingItem.isConversion && (
                      <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 flex items-center gap-1">
                        <span>🔒</span>
                        <span>Защищена от изменения</span>
                      </span>
                    )}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    readOnly={editingItem.isConversion}
                    disabled={editingItem.isConversion}
                    value={editingItem.amount}
                    onChange={e => !editingItem.isConversion && setEditingItem({ ...editingItem, amount: e.target.value })}
                    className={`w-full rounded-xl border px-3 py-2 text-sm font-black outline-none ${
                      editingItem.isConversion 
                        ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed' 
                        : 'border-slate-300 bg-white text-slate-900 focus:border-blue-500'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Валюта *</label>
                  <select
                    disabled={editingItem.isConversion}
                    value={editingItem.currency}
                    onChange={e => !editingItem.isConversion && setEditingItem({ ...editingItem, currency: e.target.value })}
                    className={`w-full rounded-xl border px-3 py-2 text-xs font-bold outline-none ${
                      editingItem.isConversion 
                        ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed' 
                        : 'border-slate-300 bg-slate-50'
                    }`}
                  >
                    <option value="USD">USD</option>
                    <option value="TJS">TJS</option>
                    <option value="RUB">RUB</option>
                  </select>
                </div>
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

              <div>
                <label className="block font-bold text-slate-700 mb-1">Номер документа / Референс</label>
                <input
                  type="text"
                  value={editingItem.reference}
                  onChange={e => setEditingItem({ ...editingItem, reference: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 outline-none"
                />
              </div>

              {editingItem.type === 'EXPENSE' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Категория расхода</label>
                  <input
                    type="text"
                    value={editingItem.category}
                    onChange={e => setEditingItem({ ...editingItem, category: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 outline-none"
                  />
                </div>
              )}

              {/* Выбор кассы для ПКО и РКО */}
              <div>
                <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5 text-blue-600" />
                    <span>{editingItem.type === 'INCOME' ? 'Касса зачисления средств' : 'Касса списания средств'} *</span>
                  </span>
                  {editingItem.cash_desk && (
                    <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                      Выбрана касса
                    </span>
                  )}
                </label>
                <select
                  value={editingItem.cash_desk_id || ''}
                  onChange={(e) => {
                    const selectedVal = e.target.value;
                    const resolved = resolveCashDesk(selectedVal, allCashDesks);
                    const newDeskName = resolved ? resolved.name : selectedVal;
                    const newDeskId = resolved?.id || selectedVal;
                    
                    setEditingItem({
                      ...editingItem,
                      cash_desk: newDeskName,
                      cash_desk_id: newDeskId
                    });
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-blue-500 focus:bg-white transition cursor-pointer"
                >
                  <option value="">-- Выберите кассу --</option>
                  {allCashDesks.map((c) => (
                    <option key={c.id || c.name} value={c.id || c.name}>
                      {c.icon} {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {editingItem.type === 'INCOME' ? 'Плательщик / Клиент' : 'Получатель / Контрагент'}
                </label>
                <input
                  type="text"
                  value={editingItem.type === 'INCOME' ? (editingItem.payer_name || '') : (editingItem.recipient || '')}
                  onChange={e => {
                    if (editingItem.type === 'INCOME') {
                      setEditingItem({ ...editingItem, payer_name: e.target.value });
                    } else {
                      setEditingItem({ ...editingItem, recipient: e.target.value });
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Примечание / Назначение</label>
                <textarea
                  rows="2"
                  value={editingItem.comment}
                  onChange={(e) => {
                    const val = e.target.value;
                    const parsedDesk = editingItem.type === 'INCOME' ? extractCashDeskFromComment(val) : '';
                    setEditingItem({
                      ...editingItem,
                      comment: val,
                      description: val,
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
                  disabled={updateIncomeMutation.isPending || updateExpenseMutation.isPending}
                  className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 font-bold text-white shadow-md hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                >
                  <Save className={`h-4 w-4 ${(updateIncomeMutation.isPending || updateExpenseMutation.isPending) ? 'animate-spin' : ''}`} />
                  <span>{(updateIncomeMutation.isPending || updateExpenseMutation.isPending) ? 'Сохранение...' : 'Сохранить'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Conversion Modal */}
      {showConvertModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-3xl rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xl space-y-3.5 max-h-[96vh] flex flex-col justify-between">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 -mx-4 -mt-4 sm:-mx-5 sm:-mt-5 px-5 py-3.5 text-white rounded-t-3xl shrink-0">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 shrink-0">
                  <ArrowRightLeft className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black leading-tight">Валютообмен кассы (Конвертация)</h3>
                  <p className="text-xs text-indigo-200">Списание из кассы USD с зачислением в кассу TJS</p>
                </div>
              </div>
              <button
                type="button"
                onClick={requestCloseConvert}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConvertSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Left Column: Currencies, Amounts, Exchange Rate */}
                <div className="space-y-3 flex flex-col justify-between">
                  <div className="rounded-2xl bg-slate-50 p-3 border border-slate-200 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Касса списания (USD) *</label>
                        <select
                          required
                          value={convertForm.from_cash_desk_id}
                          onChange={e => setConvertForm({ ...convertForm, from_cash_desk_id: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold outline-none focus:border-indigo-500"
                        >
                          {cashDesksDict.map(d => (
                            <option key={d.id} value={d.id}>{d.icon || '🏢'} {d.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Касса зачисления (TJS) *</label>
                        <select
                          required
                          value={convertForm.to_cash_desk_id}
                          onChange={e => setConvertForm({ ...convertForm, to_cash_desk_id: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold outline-none focus:border-indigo-500"
                        >
                          {cashDesksDict.map(d => (
                            <option key={d.id} value={d.id}>{d.icon || '🏢'} {d.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Сумма ({convertForm.from_currency}) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          value={convertForm.from_amount}
                          onChange={e => setConvertForm({ ...convertForm, from_amount: e.target.value })}
                          placeholder="1000"
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-black text-slate-900 outline-none focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center justify-between">
                          <span>Курс обмена *</span>
                          <span className="text-[9px] font-bold text-indigo-900 bg-indigo-100 px-1 py-0.2 rounded">🏦 Эсхата</span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            required
                            value={convertForm.exchange_rate}
                            onChange={e => setConvertForm({ ...convertForm, exchange_rate: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-black text-slate-900 outline-none focus:border-indigo-500"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">TJS</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Calculation Preview */}
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-2.5 space-y-1 text-xs">
                    <div className="flex justify-between items-center text-slate-700 text-[11px]">
                      <span>Списание:</span>
                      <strong className="text-rose-600 font-bold">
                        -{Number(convertForm.from_amount || 0).toLocaleString()} {convertForm.from_currency}
                      </strong>
                    </div>
                    <div className="flex justify-between items-center text-slate-700 text-[11px]">
                      <span>Зачисление:</span>
                      <strong className="text-emerald-700 font-black text-xs">
                        +{(Number(convertForm.from_amount || 0) * (parseFloat(convertForm.exchange_rate) || 9.27)).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {convertForm.to_currency}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Right Column: Date, Movement Method, Comment */}
                <div className="space-y-3 flex flex-col justify-between">
                  <div className="rounded-2xl bg-slate-50 p-3 border border-slate-200 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Дата операции *</label>
                        <input
                          type="date"
                          required
                          value={convertForm.date}
                          onChange={e => setConvertForm({ ...convertForm, date: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 font-medium"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Способ перемещения</label>
                        <select
                          value={convertForm.method}
                          onChange={e => setConvertForm({ ...convertForm, method: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold outline-none cursor-pointer"
                        >
                          <option value="CASH">💵 Наличные в кассу</option>
                          <option value="BANK_TRANSFER">🏦 Банковский перевод</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Основание / Примечание</label>
                      <input
                        type="text"
                        value={convertForm.comment}
                        onChange={e => setConvertForm({ ...convertForm, comment: e.target.value })}
                        placeholder="Пополнение кассы сомони..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 font-medium"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={requestCloseConvert}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={convertMutation.isPending}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-6 py-2 text-xs font-bold text-white shadow-md hover:from-indigo-700 hover:to-blue-700 transition cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{convertMutation.isPending ? 'Выполняется...' : 'Выполнить конвертацию'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Receipt Modals */}
      {printableIncome && (
        <PaymentReceiptPrintModal
          payment={printableIncome}
          deal={printableIncome.deal}
          onClose={() => setPrintableIncome(null)}
        />
      )}
      {printableExpense && (
        <ExpenseReceiptPrintModal
          expense={printableExpense}
          onClose={() => setPrintableExpense(null)}
        />
      )}
    </>
  );
};

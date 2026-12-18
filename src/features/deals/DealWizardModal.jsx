import { ApartmentPricingCalculator } from '../pricing/ApartmentPricingCalculator';
import { calculatePricing, verifyPricingQuote } from '../pricing/pricingCalculator';
import { cashDesksForScope } from '../../utils/accountingScope';
import { getUnitTitle, getUnitKindLabel, getUnitDefaultPrice, isFixedParking, isNonResidentialUnit } from '../../utils/unitKind';
import {formatMeasure} from '../../utils/numberDisplay';
import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../api/client';
import { dictionariesApi } from '../../api/dictionaries.api';
import { useModalDismiss } from '../../hooks/useModalDismiss';
import { matchSearchQuery } from '../../utils/searchUtils';
import { InstallmentTypeSelect, InstallmentTypePendingNote, isInstallmentTypeCalculated, INSTALLMENT_TYPE_PENDING_TEXT, HybridSettingsFields, HYBRID_DEFAULTS, buildHybridAmounts, hybridSettingsError } from './installmentType';
import {
  X,
  User,
  Users,
  CreditCard,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Plus,
  Search,
  ArrowRight,
  ArrowLeft,
  DollarSign,
  FileCheck,
  ShieldCheck,
  Repeat,
  Coins,
  Car,
  Building2,
  Home,
  Clock,
  Tag,
  Sparkles
} from 'lucide-react';
import { VehicleDetailsFields } from './VehicleDetailsFields';
import { DealSalesSourceBlock } from './DealSalesSourceBlock';
import { PassportScannerModal } from '../documents/PassportScannerModal';
import { signedBuyerLeads } from '../../utils/buyerEligibility';

const formatScheduleAmount = (minor) => {
  const value = Number(minor) / 100;
  const fraction = Number(minor) % 100 !== 0;
  return value.toLocaleString(undefined, { minimumFractionDigits: fraction ? 2 : 0, maximumFractionDigits: 2 });
};

export const DealWizardModal = ({
  isOpen,
  onClose,
  unit: initialUnit = null,
  currency: initialCurrency = 'USD',
  initialDownPaymentPercent = 30,
  initialPricePerM2 = null,
  initialPricingQuote = null,
  initialStatus = 'SIGNED',
  onDealCreated,
}) => {
  // If unit is passed from outside, start from step 1 (Client). If not, start from step 0 (Unit Selection)
  const [selectedUnit, setSelectedUnit] = useState(initialUnit);
  const [step, setStep] = useState(initialUnit ? 1 : 0); // 0: Unit, 1: Client, 2: Terms, 3: Schedule, 4: Confirm

  // Available units & projects for Step 0
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('ALL');
  const [availableUnits, setAvailableUnits] = useState([]);
  const [unitSearch, setUnitSearch] = useState('');
  const [unitRoomsFilter, setUnitRoomsFilter] = useState('ALL');
  const [unitKindFilter, setUnitKindFilter] = useState('ALL');
  const [loadingUnits, setLoadingUnits] = useState(false);

  // Leads
  const [leads, setLeads] = useState([]);
  const [loadingBuyers, setLoadingBuyers] = useState(false);
  const [searchLead, setSearchLead] = useState('');
  const [selectedLead, setSelectedLead] = useState(null);
  const [isCreatingNewLead, setIsCreatingNewLead] = useState(false);

  // New Lead Form state
  const [newLeadData, setNewLeadData] = useState({
    full_name: '',
    phone: '',
    passport_series: 'A',
    passport_number: '',
    passport_issued_by: 'МВД РТ',
    passport_issue_date: '2022-05-15',
    birth_date: '',
    registration_address: 'г. Душанбе, ул. Рудаки 100',
    inn: '',
  });

  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const handleScannerConfirmedInDeal = (scanned) => {
    setNewLeadData((prev) => ({
      ...prev,
      full_name: scanned.full_name || prev.full_name,
      passport_series: scanned.passport_series || prev.passport_series,
      passport_number: scanned.passport_number || prev.passport_number,
      passport_issued_by: scanned.passport_issued_by || prev.passport_issued_by,
      passport_issue_date: scanned.passport_issue_date || prev.passport_issue_date,
      birth_date: scanned.birth_date || prev.birth_date,
      registration_address: scanned.registration_address || prev.registration_address,
      inn: scanned.inn || prev.inn
    }));
  };

  // Deal Financials
  const [dealCategory, setDealCategory] = useState('SALE');
  const [residentCompensationM2, setResidentCompensationM2] = useState('');
  const [residentPricePerM2, setResidentPricePerM2] = useState('400');
  const [residentOriginalArea, setResidentOriginalArea] = useState('');
  const [residentDocumentRef, setResidentDocumentRef] = useState('');
  const [residentBuyerName, setResidentBuyerName] = useState('');
  const [residentLeadId, setResidentLeadId] = useState('');
  const residentIntakeKey = useRef(null);
  const [residentLeads, setResidentLeads] = useState([]);
  const [residentUnitId, setResidentUnitId] = useState('');
  const [residentMonths, setResidentMonths] = useState('12');
  const [residentFirstDue, setResidentFirstDue] = useState('');
  const [residentNotaryRef, setResidentNotaryRef] = useState('');
  const [dealStatus, setDealStatus] = useState(initialStatus); // 'SIGNED' or 'RESERVED'
  const [reservationDays, setReservationDays] = useState(3);
  useEffect(() => {
    if (isOpen) api.get('/document-settings/configuration').then(r => setReservationDays(r.data.settings.data.reservation_days ?? 3)).catch(() => {});
  }, [isOpen]);
  const [recordInitialPayment, setRecordInitialPayment] = useState(false);

  const [pricePerM2, setPricePerM2] = useState(500);
  const [discountType, setDiscountType] = useState('AMOUNT'); // 'AMOUNT' or 'PERCENT'
  const [discountValue, setDiscountValue] = useState(0);
  const [paymentType, setPaymentType] = useState('INSTALLMENT'); // 'INSTALLMENT', 'FULL', 'BARTER', 'PARTIAL_BARTER'

  const [discountSchemes, setDiscountSchemes] = useState([]);
  const [appliedDiscount, setAppliedDiscount] = useState(null);
  const [schemesError, setSchemesError] = useState('');
  const [schemesLoading, setSchemesLoading] = useState(true);
  const [isPricingEditorOpen, setIsPricingEditorOpen] = useState(false);
  const [pricingDraft, setPricingDraft] = useState(null);
  const [agreedQuote, setAgreedQuote] = useState(null);
  const [pricingNeedsReview, setPricingNeedsReview] = useState(false);
  const quoteInitialized = React.useRef(false);
  useEffect(() => {
    setAppliedDiscount(null); setDiscountSchemes([]); setSchemesError('');
    setSchemesLoading(true); setAgreedQuote(null); setPricingNeedsReview(false); quoteInitialized.current = false;
    if (!isOpen) return;
    let alive = true;
    api.get('/discount-schemes').then(r => { if (alive) setDiscountSchemes(r.data?.schemes || []); })
      .catch(() => { if (alive) setSchemesError('Не удалось загрузить схемы скидок. Проверьте условия перед оформлением.'); })
      .finally(() => { if (alive) setSchemesLoading(false); });
    return () => { alive = false; };
  }, [isOpen, selectedUnit?.id]);

  // Barter fields
  const [barterDescription, setBarterDescription] = useState('');
  const [barterAmount, setBarterAmount] = useState(0);
  const [vehicleDetails, setVehicleDetails] = useState({});

  // V3: Sales Source Attribution state
  const [salesSourceForm, setSalesSourceForm] = useState({
    salesSource: 'DIRECT',
    marketingPartnerId: '',
    marketerName: '',
  });

  // Installment Calculator
  const [downPaymentPercent, setDownPaymentPercent] = useState(30);
  const [downPaymentAmount, setDownPaymentAmount] = useState(0);
  const [installmentMonths, setInstallmentMonths] = useState(12);
  const [paymentInterval, setPaymentInterval] = useState(1);
  const [installmentType, setInstallmentType] = useState('ANNUITY');
  const [hybridShare, setHybridShare] = useState(HYBRID_DEFAULTS.regularSharePercent);
  const [hybridEvery, setHybridEvery] = useState(HYBRID_DEFAULTS.topUpEveryMonths);
  const hybridError = installmentType === 'HYBRID' ? hybridSettingsError(hybridShare, hybridEvery) : '';
  const [dealDate, setDealDate] = useState(new Date().toISOString().split('T')[0]);
  const [firstPaymentDate, setFirstPaymentDate] = useState('');
  const [schedule, setSchedule] = useState([]);

  // Zero down payment: first installment is due on the contract date.
  // Otherwise preserve the existing next-month default.
  useEffect(() => {
    if (!dealDate) return;
    if (Number(downPaymentAmount) <= 0) {
      setFirstPaymentDate(dealDate);
      return;
    }
    const [year, month, day] = dealDate.split('-').map(Number);
    if (!year || !month || !day) return;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const actualDay = Math.min(day, new Date(nextYear, nextMonth, 0).getDate());
    setFirstPaymentDate(`${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(actualDay).padStart(2, '0')}`);
  }, [dealDate, downPaymentAmount]);

  useEffect(() => {
    if (!isOpen || dealCategory !== 'RESETTLEMENT') return;
    let active = true;
    api.get('/leads').then(response => {
      if (active) setResidentLeads(response.data?.leads || response.leads || []);
    }).catch(() => { if (active) setError('Не удалось загрузить жителей'); });
    return () => { active = false; };
  }, [isOpen, dealCategory]);

  const unitProjectId = selectedUnit?.project_id || selectedUnit?.floors?.sections?.buildings?.projects?.id;

  // Initial Payment PKO controls
  const [initialPaymentReference, setInitialPaymentReference] = useState('');
  const [initialPaymentDate, setInitialPaymentDate] = useState('');
  const [initialPaymentMethod, setInitialPaymentMethod] = useState('CASH');
  const [initialPaymentCashDeskId, setInitialPaymentCashDeskId] = useState('');
  const [incomeCashDesks, setIncomeCashDesks] = useState([]);
  const [cashDesksLoading, setCashDesksLoading] = useState(false);
  const [cashDesksError, setCashDesksError] = useState('');
  const needsInitialPayment = dealStatus === 'SIGNED' && recordInitialPayment && downPaymentAmount > 0;

  useEffect(() => {
    setInitialPaymentCashDeskId('');
    setIncomeCashDesks([]);
    setCashDesksError('');
    if (!isOpen || !needsInitialPayment) return;
    let cancelled = false;
    setCashDesksLoading(true);
    dictionariesApi.getItems('CASH_DESK', { purpose: 'deal_income' })
      .then(items => {
        if (cancelled) return;
        if (!Array.isArray(items)) throw new Error('Некорректный список касс');
        const allowed = cashDesksForScope(items.filter(d => d.is_active !== false && d.id), Number(unitProjectId) === 4 ? 'VG' : 'AB');
        setIncomeCashDesks(allowed);
        if (Number(unitProjectId) === 4 && allowed.length === 1) setInitialPaymentCashDeskId(allowed[0].id);
      })
      .catch(err => {
        if (!cancelled) setCashDesksError(err.message || 'Не удалось загрузить кассы');
      })
      .finally(() => { if (!cancelled) setCashDesksLoading(false); });
    return () => { cancelled = true; };
  }, [isOpen, needsInitialPayment, unitProjectId]);

  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Calculations
  const fixedParking = isFixedParking(selectedUnit);
  // A fixed parking price is multiplied by one place, never by its physical area.
  const areaM2 = fixedParking ? 1 : selectedUnit
    ? (selectedUnit.area_m2_x100 ? (selectedUnit.area_m2_x100 / 100) : (parseFloat(selectedUnit.area) || 50)) 
    : 50;

  const basePricePerM2 = selectedUnit
    ? getUnitDefaultPrice(selectedUnit)
    : 500;

  const roundAmount = (value) => (agreedQuote || isNonResidentialUnit(selectedUnit)) ? Math.round((value + Number.EPSILON) * 100) / 100 : Math.round(value);
  const calculatedBasePrice = appliedDiscount
    ? Math.round(areaM2 * basePricePerM2 * 100) / 100
    : roundAmount(areaM2 * (parseFloat(pricePerM2) || basePricePerM2));

  const actualDiscountMinor = appliedDiscount
    ? (appliedDiscount.rule.price_per_m2 != null
      ? Math.round((Math.round(calculatedBasePrice*100)-Math.round(Number(selectedUnit.area_m2_x100)*Math.round(Number(appliedDiscount.rule.price_per_m2)*100)/100)))/100
      : Math.round(calculatedBasePrice * appliedDiscount.rule.discount_percent) / 100)
    : discountType === 'PERCENT'
    ? roundAmount(calculatedBasePrice * ((parseFloat(discountValue) || 0) / 100))
    : roundAmount(parseFloat(discountValue) || 0);

  const finalPrice = appliedDiscount ? Math.round((calculatedBasePrice-actualDiscountMinor)*100)/100 : roundAmount(Math.max(0, calculatedBasePrice - actualDiscountMinor));

  const clearDiscountScheme = () => { setAppliedDiscount(null); setDiscountValue(0); setPricePerM2(basePricePerM2); setDownPaymentAmount(Math.round(areaM2*basePricePerM2*downPaymentPercent)/100); };
  const applyVerifiedPricing = React.useCallback(result => {
    setAgreedQuote(result); setPricingNeedsReview(false);
    setAppliedDiscount(result.scheme ? { scheme: result.scheme, rule: result.rule, rule_key: result.rule_key } : null);
    setPricePerM2(Number(selectedUnit?.price_per_m2_minor) / 100);
    setDiscountType('AMOUNT'); setDiscountValue(0);
    setDownPaymentPercent(Number(result.actual_percent.toFixed(2)));
    setDownPaymentAmount(result.down_payment_minor / 100);
    setInstallmentMonths(result.months); setPaymentInterval(1);
    setPaymentType(result.payment_type);
  }, [selectedUnit?.price_per_m2_minor]);
  useEffect(() => {
    if (!isOpen || schemesLoading || !initialPricingQuote || !selectedUnit || quoteInitialized.current) return;
    quoteInitialized.current = true;
    try {
      const verified = verifyPricingQuote(selectedUnit, discountSchemes, initialPricingQuote);
      if (verified) applyVerifiedPricing(verified);
    } catch (err) { setError(err.message); setPricingNeedsReview(true); }
  }, [isOpen, schemesLoading, initialPricingQuote, selectedUnit, discountSchemes, applyVerifiedPricing]);
  const applyPricingDraft = async () => {
    if (!pricingDraft) return;
    try {
      const response = await api.get('/discount-schemes');
      const schemes = response.data?.schemes || [];
      const verified = verifyPricingQuote(selectedUnit, schemes, pricingDraft);
      if (verified) { setDiscountSchemes(schemes); applyVerifiedPricing(verified); setIsPricingEditorOpen(false); setError(''); }
    } catch (err) { setError(err.message || 'Не удалось проверить условия скидки'); }
  };
  const effectivePricePerM2 = areaM2 > 0 ? (finalPrice / areaM2).toFixed(2) : 0;

  const remainingBalance = paymentType === 'BARTER'
    ? 0
    : Math.max(0, finalPrice - (parseFloat(downPaymentAmount) || 0));

  const getUnitProjectName = (u) => {
    if (!u) return 'ЖК TOZON PLAZA';
    return u.project_name || u.floors?.sections?.buildings?.projects?.name || 'ЖК TOZON PLAZA';
  };

  // Update rates when unit is selected
  useEffect(() => {
    if (selectedUnit) {
      const p = isNonResidentialUnit(selectedUnit) && initialPricePerM2 != null
        ? parseFloat(initialPricePerM2)
        : getUnitDefaultPrice(selectedUnit);
      
      setPricePerM2(p);
      setDiscountValue(0);
      setAppliedDiscount(null);
      setDiscountType('AMOUNT');
      const pct = initialDownPaymentPercent ?? 30;
      setDownPaymentPercent(pct);
      const total = Math.round(areaM2 * p);
      setDownPaymentAmount(Math.round(total * (pct / 100)));
    }
  }, [selectedUnit, initialPricePerM2, initialDownPaymentPercent, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setSelectedUnit(initialUnit);
      setSelectedLead(null);
      setIsCreatingNewLead(false);
      setSearchLead('');
      setDealStatus(initialStatus);
      setStep(initialUnit ? 1 : 0);
      setError('');
      setInitialPaymentReference('');
      setInitialPaymentDate(dealDate);
      setInitialPaymentMethod('CASH');
      setVehicleDetails({});
      fetchProjects();
      fetchLeads();
      fetchAvailableUnits();
    }
  }, [isOpen, initialUnit, initialStatus]);

  const fetchProjects = async () => {
    try {
      const res = await api.get('/projects');
      setProjects(res.data?.projects || res.projects || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAvailableUnits = async (projId = selectedProjectId) => {
    setLoadingUnits(true);
    try {
      const params = {};
      if (projId && projId !== 'ALL') params.projectId = projId;
      const res = await api.get('/deals/available-units', { params });
      setAvailableUnits(res.data?.units || res.units || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingUnits(false);
    }
  };

  const fetchLeads = async () => {
    setLoadingBuyers(true);
    try {
      const [res, dealsRes] = await Promise.all([
        api.get('/leads'), api.get('/deals', { params: { status: 'SIGNED' } })
      ]);
      setLeads(signedBuyerLeads(res.data?.leads || res.leads || [], dealsRes.data?.deals || dealsRes.deals || []));
    } catch (err) {
      setLeads([]);
      setError('Не удалось загрузить существующих покупателей. Повторите открытие окна.');
    } finally { setLoadingBuyers(false); }
  };

  const handleProjectFilterChange = (projId) => {
    setSelectedProjectId(projId);
    fetchAvailableUnits(projId);
  };

  // Down payment syncing
  const handleDownPaymentPercentChange = (val) => {
    const pct = parseFloat(val) || 0;
    setDownPaymentPercent(pct);
    setDownPaymentAmount(Math.round(finalPrice * (pct / 100)));
  };

  const handleDownPaymentAmountChange = (val) => {
    if (appliedDiscount) {
      const result = calculatePricing(selectedUnit, appliedDiscount.scheme, { mode: 'amount', value: val, rule_key: appliedDiscount.rule_key, months: '' });
      if (result.error) { setError(result.error); return; }
      applyVerifiedPricing({ ...result, scheme: appliedDiscount.scheme }); setError(''); return;
    }

    const amt = parseFloat(val) || 0;
    setDownPaymentAmount(amt);
    if (finalPrice > 0) {
      setDownPaymentPercent(Math.round((amt / finalPrice) * 100));
    }
  };

  // Schedule auto-calculation
  const effectiveCashDebt = paymentType === 'PARTIAL_BARTER'
    ? Math.max(0, finalPrice - (parseFloat(barterAmount) || 0))
    : finalPrice;

  useEffect(() => {
    if ((paymentType === 'INSTALLMENT' || paymentType === 'PARTIAL_BARTER') && isInstallmentTypeCalculated(installmentType) && !hybridError && installmentMonths > 0 && remainingBalance > 0) {
      const months = Math.min(240, Math.max(1, parseInt(installmentMonths, 10) || 0));
      const amountScale = appliedDiscount || agreedQuote || isNonResidentialUnit(selectedUnit) ? 100 : 1;
      const amountUnits = Math.round(remainingBalance * amountScale);
      const base = Math.floor(amountUnits / months);
      const remainder = amountUnits % months;
      // Hybrid amounts are always in cents, exactly as in the owner's sample schedule.
      const hybridAmounts = installmentType === 'HYBRID'
        ? buildHybridAmounts(Math.round(remainingBalance * 100), months, Number(hybridShare), Number(hybridEvery))
        : null;

      // Safely parse firstPaymentDate with fallback to today + 30 days if invalid/partial
      let startYear, startMonth, startDay;
      const cleanDateStr = String(firstPaymentDate || '').split('T')[0];
      const parts = cleanDateStr.split('-');
      if (parts.length === 3 && parts[0].length === 4 && !isNaN(parseInt(parts[0], 10))) {
        startYear = parseInt(parts[0], 10);
        startMonth = Math.max(1, Math.min(12, parseInt(parts[1], 10) || 1));
        startDay = Math.max(1, Math.min(31, parseInt(parts[2], 10) || 1));
      } else {
        const now = new Date();
        startYear = now.getFullYear();
        startMonth = now.getMonth() + 1;
        startDay = now.getDate();
      }

      const items = [];
      for (let i = 1; i <= months; i++) {
        // Calculate target month and year with proper calendar day clamping (Rule #21)
        const totalMonths = (startMonth - 1) + (i - 1) * (Number(paymentInterval) || 1);
        const targetYear = startYear + Math.floor(totalMonths / 12);
        const targetMonth = (totalMonths % 12); // 0-indexed for Date
        
        // Find maximum valid days in this specific target month (handles 28/29 Feb, 30/31 days)
        const maxDaysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
        const actualDay = Math.min(startDay, maxDaysInMonth);

        const yyyy = String(targetYear);
        const mm = String(targetMonth + 1).padStart(2, '0');
        const dd = String(actualDay).padStart(2, '0');
        const dueDateStr = `${yyyy}-${mm}-${dd}`;

        const amount = (i <= remainder ? (base + 1) : base) / amountScale;

        items.push({
          payment_number: i,
          due_date: dueDateStr,
          amount_minor: hybridAmounts ? hybridAmounts[i - 1] : Math.round(amount * 100),
          status: 'UPCOMING',
        });
      }
      setSchedule(items);
    } else {
      setSchedule([]);
    }
  }, [finalPrice, downPaymentAmount, installmentMonths, paymentType, firstPaymentDate, paymentInterval, remainingBalance, barterAmount, selectedUnit?.unit_kind, appliedDiscount, agreedQuote, installmentType, hybridShare, hybridEvery, hybridError]);

  const isDirty = Boolean(selectedLead || (step > (initialUnit ? 1 : 0)) || Boolean(newLeadData?.full_name?.trim()));

  const { requestClose } = useModalDismiss({
    isOpen,
    onClose,
    isDirty,
    confirmMessage: 'Оформление сделки не завершено. Вы уверены, что хотите закрыть окно?'
  });

  useModalDismiss({ isOpen: isOpen && isPricingEditorOpen, onClose: () => setIsPricingEditorOpen(false) });

  if (!isOpen) return null;

  const handleCreateNewLead = async (e) => {
    e.preventDefault();
    if (!newLeadData.full_name || !newLeadData.phone) {
      setError('ФИО и телефон обязательны');
      return;
    }
    setError('');
    try {
      const res = await api.post('/leads', newLeadData);
      const created = res.data?.lead || res.lead || res;
      setSelectedLead(created);
      setIsCreatingNewLead(false);
      fetchLeads();
    } catch (err) {
      setError(err.message || 'Ошибка создания клиента');
    }
  };

  const handleNext = () => {
    if (step === 0 && !selectedUnit) {
      setError('Пожалуйста, выберите объект');
      return;
    }
    if (step === 1 && !selectedLead) {
      setError('Пожалуйста, выберите или создайте покупателя');
      return;
    }
    if (step === 2) {
      if (pricingNeedsReview) { setError('Проверьте обновлённые условия цены перед продолжением'); return; }
      if (!(Number(pricePerM2) > 0) || !(finalPrice > 0)) {
        setError('Укажите положительную цену и стоимость объекта');
        return;
      }
      if ((paymentType === 'BARTER' || paymentType === 'PARTIAL_BARTER') && !barterDescription.trim()) {
        setError('Пожалуйста, укажите описание предмета бартера (например, авто, недвижимость)');
        return;
      }
    }
    if (step === 3 && ['INSTALLMENT', 'PARTIAL_BARTER'].includes(paymentType) && !isInstallmentTypeCalculated(installmentType)) {
      setError(INSTALLMENT_TYPE_PENDING_TEXT); return;
    }
    if (step === 3 && ['INSTALLMENT', 'PARTIAL_BARTER'].includes(paymentType) && hybridError) {
      setError(hybridError); return;
    }
    if (step === 3 && paymentType === 'INSTALLMENT') {
      if (!Number.isInteger(Number(installmentMonths)) || Number(installmentMonths) < 1 || Number(installmentMonths) > (appliedDiscount?.rule.months || 120)) {
        setError('Укажите срок в пределах выбранного условия скидки'); return;
      }
    }
    setError('');
    setStep((prev) => prev + 1);
  };

  const handleBack = () => {
    setError('');
    if (initialUnit && step === 1) {
      return;
    }
    setStep((prev) => Math.max(0, prev - 1));
  };

  const handleFinalSubmit = async () => {
    setIsSubmitting(true);
    setError('');

    try {
      if (!selectedUnit || !selectedLead || !(Number(pricePerM2) > 0) || !(finalPrice > 0)) throw new Error('Выберите объект, покупателя и укажите положительную цену');
      if (dealStatus === 'SIGNED' && (!salesSourceForm.salesSource || !['DIRECT', 'MARKETER'].includes(salesSourceForm.salesSource))) {
        throw new Error('Укажите источник продажи: «Прямая продажа TOZON» или «Продажа через маркетологов»');
      }
      if (salesSourceForm.salesSource === 'MARKETER' && !salesSourceForm.marketingPartnerId) {
        throw new Error('При выборе «Продажа через маркетологов» необходимо выбрать маркетингового партнёра');
      }
      if (needsInitialPayment) {
        if (cashDesksLoading) throw new Error('Дождитесь загрузки касс');
        if (cashDesksError) throw new Error(cashDesksError);
        if (!incomeCashDesks.some(d => String(d.id) === initialPaymentCashDeskId)) throw new Error('Выберите кассу зачисления первоначального взноса');
      }
      if (['INSTALLMENT','PARTIAL_BARTER'].includes(paymentType)) {
        if (!firstPaymentDate || firstPaymentDate < dealDate) throw new Error('Укажите дату первого платежа не раньше даты договора');
        if (!Number.isInteger(Number(paymentInterval)) || Number(paymentInterval) < 1 || Number(paymentInterval) > 12) throw new Error('Интервал должен быть от 1 до 12 месяцев');
        if (!isInstallmentTypeCalculated(installmentType)) throw new Error(INSTALLMENT_TYPE_PENDING_TEXT);
        if (hybridError) throw new Error(hybridError);
      }
      if (paymentType === 'PARTIAL_BARTER' && (Number(barterAmount) < 0 || Number(barterAmount) > Number(downPaymentAmount))) throw new Error('Стоимость бартера должна входить в первоначальный взнос и не превышать его');
      if (paymentType === 'PARTIAL_BARTER' && recordInitialPayment && Number(barterAmount) > 0) throw new Error('Бартер и денежную доплату оформляйте отдельными ПКО. Отключите автоматическое оформление всего первоначального взноса.');
      const downPaymentValue = (paymentType === 'INSTALLMENT' || paymentType === 'PARTIAL_BARTER')
        ? downPaymentAmount
        : finalPrice;

      let reservationExpiresAt = null;
      if (dealStatus === 'RESERVED') {
        const d = new Date();
        d.setDate(d.getDate() + (parseInt(reservationDays, 10) || 3));
        reservationExpiresAt = d.toISOString().split('T')[0];
      }

      const res = await api.post('/deals', {
        ...(appliedDiscount ? { discount_scheme_id: appliedDiscount.scheme.id, discount_scheme_updated_at: appliedDiscount.scheme.updated_at, discount_rule_payment_percent: appliedDiscount.rule.payment_percent, discount_rule_key: appliedDiscount.rule_key } : {}),
        lead_id: selectedLead.id,
        unit_id: selectedUnit.id,
        deal_date: dealDate,
        status: dealStatus,
        payment_type: paymentType,
        base_price_minor: Math.round(calculatedBasePrice * 100),
        discount_minor: Math.round(actualDiscountMinor * 100),
        final_price_minor: Math.round(finalPrice * 100),
        down_payment_minor: Math.round(downPaymentValue * 100),
        installment_months: (paymentType === 'INSTALLMENT' || paymentType === 'PARTIAL_BARTER') ? parseInt(installmentMonths, 10) : 0,
        barter_description: (paymentType === 'BARTER' || paymentType === 'PARTIAL_BARTER') ? barterDescription : null,
        vehicle_details: paymentType === 'PARTIAL_BARTER' ? vehicleDetails : null,
        barter_amount_minor: (paymentType === 'BARTER' || paymentType === 'PARTIAL_BARTER') ? (parseFloat(barterAmount) || 0) * 100 : 0,
        reservation_expires_at: reservationExpiresAt,
        record_initial_payment: needsInitialPayment,
        initial_payment_cash_desk_id: needsInitialPayment ? initialPaymentCashDeskId : null,
        initial_payment_reference: initialPaymentReference,
        initial_payment_date: initialPaymentDate || dealDate,
        initial_payment_method: initialPaymentMethod,
        initial_payment_amount_tjs: needsInitialPayment ? Math.round(downPaymentValue * 9.27 * 100) / 100 : null,
        initial_payment_amount_usd: needsInitialPayment ? downPaymentValue : null,
        initial_payment_exchange_rate: needsInitialPayment ? 9.27 : null,
        amount_tjs: needsInitialPayment ? Math.round(downPaymentValue * 9.27 * 100) / 100 : null,
        amount_usd: needsInitialPayment ? downPaymentValue : null,
        exchange_rate: needsInitialPayment ? 9.27 : null,
        first_payment_date: firstPaymentDate || null,
        installment_interval_months: Number(paymentInterval) || 1,
        installment_type: (paymentType === 'INSTALLMENT' || paymentType === 'PARTIAL_BARTER') ? installmentType : 'ANNUITY',
        ...((paymentType === 'INSTALLMENT' || paymentType === 'PARTIAL_BARTER') && installmentType === 'HYBRID'
          ? { installment_settings: { regular_share_percent: Number(hybridShare), top_up_every_months: Number(hybridEvery) } }
          : {}),
        schedules: (paymentType === 'INSTALLMENT' || paymentType === 'PARTIAL_BARTER') ? schedule : [],
        sales_source: salesSourceForm.salesSource || undefined,
        marketing_partner_id: salesSourceForm.salesSource === 'MARKETER' && salesSourceForm.marketingPartnerId
          ? Number(salesSourceForm.marketingPartnerId)
          : undefined,
        marketer_name: salesSourceForm.salesSource === 'MARKETER' ? salesSourceForm.marketerName : undefined,
      });

      const dealData = res.data?.deal || res.deal || res;
      if (onDealCreated) {
        onDealCreated(dealData);
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Ошибка оформления сделки');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredUnits = (availableUnits || []).filter((u) => {
    if (unitKindFilter !== 'ALL' && (u.unit_kind || 'APARTMENT') !== unitKindFilter) return false;
    if (unitRoomsFilter !== 'ALL' && (isNonResidentialUnit(u) || String(u.rooms) !== String(unitRoomsFilter))) return false;
    return matchSearchQuery(u, ['project_name', 'building_name'], unitSearch, { unitFields: ['unit_number'] });
  });

  const filteredLeads = (leads || []).filter((l) =>
    matchSearchQuery(l, ['full_name', 'phone', 'passport_series', 'passport_number', 'inn'], searchLead, {
      phoneFields: ['phone']
    })
  );

  const currency = selectedUnit?.project_currency || selectedUnit?.floors?.sections?.buildings?.projects?.currency || initialCurrency || 'USD';

  const stepLabels = initialUnit
    ? ['1. Покупатель', '2. Условия & Цена', '3. Рассрочка/График', '4. Подтверждение']
    : ['1. Выбор объекта', '2. Покупатель', '3. Условия & Цена', '4. Рассрочка/График', '5. Подтверждение'];

  const currentStepIndex = initialUnit ? step - 1 : step;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              {selectedUnit && (
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700 border border-blue-200">
                  {getUnitTitle(selectedUnit)} №{selectedUnit.unit_number} ({getUnitProjectName(selectedUnit)})
                </span>
              )}
              <h3 className="text-lg font-bold text-slate-900">Оформление сделки</h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Пошаговый мастер создания договора, расчета рассрочки и графика платежей
            </p>
          </div>

          <button onClick={requestClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 transition cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <label htmlFor="deal-category" className="mb-1 block text-sm font-semibold">Тип сделки</label>
          <select id="deal-category" value={dealCategory} onChange={e => setDealCategory(e.target.value)} className="w-full rounded-lg border bg-white px-3 py-2 text-sm">
            <option value="SALE">Обычная продажа</option>
            <option value="RESETTLEMENT">Житель — переселение и компенсация</option>
          </select>
          {dealCategory === 'RESETTLEMENT' && <div className="mt-3 space-y-3 text-sm">
            <p className="font-semibold text-slate-800">Условия переселения</p>
            <label className="block">Квартира
              <select value={selectedUnit?.id ?? residentUnitId} onChange={e => {
                setResidentUnitId(e.target.value);
                setSelectedUnit(availableUnits.find(u => String(u.id) === e.target.value) || null);
              }} className="mt-1 w-full rounded-lg border bg-white px-3 py-2">
                <option value="">Выберите квартиру</option>
                {selectedUnit && !availableUnits.some(u => String(u.id) === String(selectedUnit.id)) && <option value={selectedUnit.id}>{getUnitTitle(selectedUnit)} №{selectedUnit.unit_number}</option>}
                {availableUnits.map(u => <option key={u.id} value={u.id}>{getUnitTitle(u)} №{u.unit_number} — {Number(u.area_m2_x100 ? u.area_m2_x100 / 100 : u.area).toFixed(2)} м²</option>)}
              </select>
            </label>
            <label className="block">Житель (из базы CRM)
              <select value={residentLeadId} onChange={e => {
                setResidentLeadId(e.target.value);
                setResidentBuyerName(residentLeads.find(lead => String(lead.id) === e.target.value)?.full_name || '');
              }} className="mt-1 w-full rounded-lg border bg-white px-3 py-2">
                <option value="">Выберите жителя</option>
                {residentLeads.map(lead => <option key={lead.id} value={lead.id}>{lead.full_name} — {lead.phone || lead.id}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>Площадь старого жилья, м²<input type="number" min="0" step="0.01" value={residentOriginalArea} onChange={e => setResidentOriginalArea(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
              <label>Компенсационная площадь, м²<input type="number" min="0" step="0.01" value={residentCompensationM2} onChange={e => setResidentCompensationM2(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
              <label>Цена доплаты, USD/м²<input type="number" min="0" step="0.01" value={residentPricePerM2} onChange={e => setResidentPricePerM2(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
              <label>Основание переселения<input value={residentDocumentRef} onChange={e => setResidentDocumentRef(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" placeholder="Номер и дата документа" /></label>
            </div>
            {(() => {
              const gross = selectedUnit ? (Number(selectedUnit.area_m2_x100) > 0 ? Number(selectedUnit.area_m2_x100) / 100 : Number(selectedUnit.area)) : NaN;
              const comp = residentCompensationM2.trim() ? Number(residentCompensationM2) : NaN;
              const original = residentOriginalArea.trim() ? Number(residentOriginalArea) : NaN;
              const price = Number(residentPricePerM2);
              const valid = Number.isFinite(gross) && gross > 0 && Number.isFinite(comp) && comp >= 0 && comp <= gross && Number.isFinite(original) && original >= 0 && Number.isFinite(price) && price >= 0;
              const payable = valid ? Math.round((gross - comp) * price * 100) / 100 : 0;
              return <div className="space-y-2 rounded-lg border bg-white p-3">
                {valid ? <p><strong>Общая площадь:</strong> {gross.toFixed(2)} м² · <strong>Компенсация:</strong> {comp.toFixed(2)} м² · <strong>Платная площадь:</strong> {(gross-comp).toFixed(2)} м² · <strong>Доплата:</strong> {payable.toFixed(2)} USD</p> : <p className="text-amber-800">Укажите квартиру и площади. Компенсация не должна превышать общую площадь.</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>Срок рассрочки, месяцев<input type="number" min="1" max="120" step="1" value={residentMonths} onChange={e => setResidentMonths(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
                  <label>Дата первого платежа<input type="date" value={residentFirstDue} onChange={e => setResidentFirstDue(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
                </div>
                {valid && payable > 0 && Number.isInteger(Number(residentMonths)) && Number(residentMonths) > 0 && Number(residentMonths) <= 120 && /^\d{4}-\d{2}-\d{2}$/.test(residentFirstDue) && (() => {
                  const months = Number(residentMonths);
                  const totalMinor = Math.round(payable * 100);
                  const monthlyMinor = Math.floor(totalMinor / months);
                  const [year, month, day] = residentFirstDue.split('-').map(Number);
                  const rows = Array.from({ length: months }, (_, index) => {
                    const date = new Date(Date.UTC(year, month - 1 + index, 1));
                    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
                    date.setUTCDate(Math.min(day, lastDay));
                    return { date: date.toISOString().slice(0, 10), amount: index === months - 1 ? totalMinor - monthlyMinor * (months - 1) : monthlyMinor };
                  });
                  return <details className="rounded-lg border p-3">
                    <summary className="cursor-pointer font-semibold">График рассрочки — {months} платежей на {payable.toFixed(2)} USD</summary>
                    <div className="mt-2 max-h-52 overflow-auto">
                      {rows.map((row, index) => <div key={index} className="flex justify-between border-b py-1"><span>{index + 1}. {row.date}</span><span>{(row.amount / 100).toFixed(2)} USD</span></div>)}
                    </div>
                  </details>;
                })()}
                <label className="block">Реквизиты нотариального договора (после подписания)
                  <input value={residentNotaryRef} onChange={e => setResidentNotaryRef(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" placeholder="Номер и дата нотариального договора" />
                </label>
                {valid && payable === 0 && <p className="text-sm text-slate-600">Полная компенсация: доплата 0 USD. Сделка оформляется без задолженности и графика платежей.</p>}
                {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
                <button type="button" disabled={isSubmitting || !valid || !residentLeadId || !unitProjectId || !residentDocumentRef.trim() || (payable > 0 && !residentFirstDue) || !Number.isInteger(Number(residentMonths)) || Number(residentMonths) < 1 || Number(residentMonths) > 120} onClick={async () => {
                  setError('');
                  setIsSubmitting(true);
                  try {
                    if (!residentIntakeKey.current) residentIntakeKey.current = window.crypto.randomUUID();
                    const response = await api.post('/resettlements/intake', {
                      project_id: Number(unitProjectId),
                      unit_id: Number(selectedUnit.id),
                      lead_id: Number(residentLeadId),
                      original_home_area_x100: Math.round(original * 100),
                      compensated_area_x100: Math.round(comp * 100),
                      paid_area_x100: Math.round((gross - comp) * 100),
                      price_per_m2_minor: Math.round(price * 100),
                      installment_months: Number(residentMonths),
                      first_payment_date: payable > 0 ? residentFirstDue : new Date().toISOString().slice(0, 10),
                      idempotency_key: residentIntakeKey.current
                    });
                    residentIntakeKey.current = null;
                    onDealCreated?.(response.data?.data);
                    onClose();
                  } catch (err) {
                    setError(err.response?.data?.message || err.message || 'Не удалось оформить жителя');
                  } finally {
                    setIsSubmitting(false);
                  }
                }} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-40">{isSubmitting ? 'Оформление…' : 'Оформить'}</button>
                <p className="text-xs text-slate-600">Квартира резервируется. Продажа подтверждается после нотариального договора. Платежи не создаются автоматически.</p>
              </div>;
            })()}
          </div>}
        </div>
        {dealCategory === 'SALE' && (<>
        {/* Step Progress Bar */}
        <div className={`mt-4 grid gap-2 ${initialUnit ? 'grid-cols-4' : 'grid-cols-5'}`}>
          {stepLabels.map((label, idx) => (
            <div
              key={idx}
              className={`rounded-lg p-2 text-center text-xs font-bold transition ${
                currentStepIndex === idx
                  ? 'bg-blue-600 text-white shadow-xs'
                  : currentStepIndex > idx
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'bg-slate-100 text-slate-400'
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex-1 my-4">
          {/* STEP 0: UNIT SELECTION (When no unit is preselected) */}
          {step === 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  <span className="text-xs font-bold text-slate-900">Выберите свободный объект:</span>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={selectedProjectId}
                    onChange={(e) => handleProjectFilterChange(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium outline-none focus:border-blue-500"
                  >
                    <option value="ALL">Все жилые комплексы</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={unitRoomsFilter}
                    onChange={(e) => setUnitRoomsFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium outline-none focus:border-blue-500"
                  >
                    <option value="ALL">Все комнаты</option>
                    <option value="1">1 комнатные</option>
                    <option value="2">2 комнатные</option>
                    <option value="3">3 комнатные</option>
                    <option value="4">4+ комнатные</option>
                  </select>
                </div>
              </div>

              {/* Search bar */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={unitSearch}
                  onChange={(e) => setUnitSearch(e.target.value)}
                  placeholder="Поиск по номеру объекта, блоку или ЖК..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-xs outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              <select aria-label="Тип объекта" value={unitKindFilter} onChange={e => { setUnitKindFilter(e.target.value); setUnitRoomsFilter('ALL'); }} className="w-full rounded-xl border border-slate-300 p-2 text-xs">
                <option value="ALL">Все объекты</option><option value="APARTMENT">Квартиры</option><option value="PARKING">Машино-места</option><option value="COMMERCIAL">Коммерческие помещения</option>
              </select>
              {/* Units List */}
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {loadingUnits ? (
                  <div className="p-8 text-center text-xs text-slate-400">Загрузка доступных объектов...</div>
                ) : filteredUnits.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
                    Свободные объекты не найдены. Выберите другой проект или фильтр.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {filteredUnits.map((u) => {
                      const isSelected = selectedUnit?.id === u.id;
                      const uArea = formatMeasure(u.area_m2_x100 / 100);

                      return (
                        <div
                          key={u.id}
                          onClick={() => setSelectedUnit(u)}
                          className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between ${
                            isSelected
                              ? 'border-blue-500 bg-blue-50/70 shadow-xs ring-1 ring-blue-500'
                              : 'border-slate-200 bg-white hover:border-blue-300'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-sm text-slate-900">
                                {getUnitTitle(u)} №{u.unit_number}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                                {getUnitKindLabel(u)}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {u.project_name} • {u.building_name} • {u.floor_number} этаж ({isFixedParking(u) ? '1 место' : `${uArea} м²`})
                            </div>
                          </div>
                          {isSelected && <CheckCircle2 className="h-5 w-5 text-blue-600 shrink-0" />}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 1: CLIENT SELECTION / CREATION */}
          {step === 1 && (
            <div className="space-y-4">
              {!isCreatingNewLead ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">Выберите существующего покупателя:</span>
                    <button
                      type="button"
                      onClick={() => setIsCreatingNewLead(true)}
                      className="flex items-center gap-1 text-xs font-bold text-tozon-blue hover:text-tozon-blue-700 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>+ Создать вручную</span>
                    </button>
                  </div>

                  <p className="text-xs text-slate-500">В списке только покупатели с подписанным договором. Для первой покупки используйте «+ Создать вручную».</p>
                  {selectedLead && !leads.some(lead => String(lead.id) === String(selectedLead.id)) && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs">
                      <div className="font-bold">Новый покупатель для этого договора: {selectedLead.full_name}</div>
                      <div>{selectedLead.phone}</div>
                    </div>
                  )}

                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={searchLead}
                      onChange={(e) => setSearchLead(e.target.value)}
                      placeholder="Поиск по ФИО или телефону..."
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-xs outline-none focus:border-tozon-blue focus:bg-white"
                    />
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                    {loadingBuyers ? <p role="status" className="p-4 text-xs text-slate-500">Загрузка покупателей…</p> : filteredLeads.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                        Клиенты не найдены. Нажмите «+ Создать вручную».
                      </div>
                    ) : (
                      filteredLeads.map((lead) => {
                        const isSelected = selectedLead?.id === lead.id;
                        return (
                          <div
                            key={lead.id}
                            onClick={() => setSelectedLead(lead)}
                            className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition ${
                              isSelected
                                ? 'border-tozon-blue bg-tozon-blue-50/70 shadow-xs ring-1 ring-tozon-blue'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div>
                              <div className="text-xs font-bold text-slate-900">{lead.full_name}</div>
                              <div className="text-[11px] text-slate-500">
                                {lead.phone} {lead.passport_number ? `• Паспорт: ${lead.passport_series || ''} ${lead.passport_number}` : ''} {lead.inn ? `• ИНН: ${lead.inn}` : ''}
                              </div>
                            </div>
                            {isSelected && <CheckCircle2 className="h-4 w-4 text-tozon-blue" />}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              ) : (
                /* New Lead Form */
                <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <span className="text-xs font-bold text-slate-900">Новый покупатель (с паспортом для договора)</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsScannerOpen(true)}
                        className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-bold text-[11px] shadow-xs transition cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-indigo-200 animate-pulse" />
                        <span>Сканировать с AI</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsCreatingNewLead(false)}
                        className="text-xs text-slate-500 hover:text-slate-800"
                      >
                        Отмена
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">ФИО клиента *</label>
                      <input
                        type="text"
                        required
                        placeholder="Алиев Рустам Бахромович"
                        value={newLeadData.full_name}
                        onChange={(e) => setNewLeadData({ ...newLeadData, full_name: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Телефон *</label>
                      <input
                        type="text"
                        required
                        placeholder="+992 900 00 00 00"
                        value={newLeadData.phone}
                        onChange={(e) => setNewLeadData({ ...newLeadData, phone: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="deal-buyer-birth-date" className="block text-[11px] font-semibold text-slate-700 mb-1">Дата рождения</label>
                      <input
                        id="deal-buyer-birth-date"
                        type="date"
                        value={newLeadData.birth_date}
                        onChange={(e) => setNewLeadData({ ...newLeadData, birth_date: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Серия паспорта</label>
                      <input
                        type="text"
                        placeholder="A"
                        value={newLeadData.passport_series}
                        onChange={(e) => setNewLeadData({ ...newLeadData, passport_series: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Номер паспорта</label>
                      <input
                        type="text"
                        placeholder="1234567"
                        value={newLeadData.passport_number}
                        onChange={(e) => setNewLeadData({ ...newLeadData, passport_number: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Кем выдан паспорт</label>
                      <input
                        type="text"
                        placeholder="МВД Республики Таджикистан"
                        value={newLeadData.passport_issued_by}
                        onChange={(e) => setNewLeadData({ ...newLeadData, passport_issued_by: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Дата выдачи паспорта</label>
                      <input
                        type="date"
                        value={newLeadData.passport_issue_date}
                        onChange={(e) => setNewLeadData({ ...newLeadData, passport_issue_date: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">ИНН (РМА)</label>
                      <input
                        type="text"
                        placeholder="Например: 665151074"
                        value={newLeadData.inn}
                        onChange={(e) => setNewLeadData({ ...newLeadData, inn: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono font-bold outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Адрес регистрации (прописка)</label>
                      <input
                        type="text"
                        placeholder="г. Душанбе, ул. Рудаки 100, кв. 4"
                        value={newLeadData.registration_address}
                        onChange={(e) => setNewLeadData({ ...newLeadData, registration_address: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={handleCreateNewLead}
                      className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-blue-700 cursor-pointer"
                    >
                      Сохранить и выбрать
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: FINANCIAL TERMS & PRICING */}
          {step === 2 && (
            <div className="space-y-4">
              {/* Unit snapshot */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-500 block">Объект продажи:</span>
                  <strong className="text-slate-900">
                    {selectedUnit?.project_name}, {getUnitTitle(selectedUnit)} №{selectedUnit?.unit_number} ({fixedParking ? '1 место' : `${areaM2} м²`})
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-500 block">Покупатель:</span>
                  <strong className="text-slate-900">{selectedLead?.full_name}</strong>
                </div>
              </div>

              {/* Deal / Contract Date */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-800">
                    Дата оформления сделки / договора *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const today = new Date().toISOString().split('T')[0];
                      setDealDate(today);
                    }}
                    className="text-[11px] text-blue-600 font-bold hover:underline cursor-pointer"
                  >
                    Сегодня
                  </button>
                </div>
                <input
                  type="date"
                  required
                  value={dealDate}
                  onChange={(e) => {
                    const newD = e.target.value;
                    setDealDate(newD);
                    if (!initialPaymentDate || initialPaymentDate === dealDate) {
                      setInitialPaymentDate(newD);
                    }

                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-blue-500"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  💡 При вводе предыдущих сделок выберите фактическую дату заключения договора.
                </p>
              </div>

              {/* STEP 2: PRICING, LADDER DISCOUNT & BARGAINED FINAL PRICE */}
              <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/50 p-4 space-y-3.5">
                <div className="flex items-center justify-between border-b border-indigo-200/80 pb-2.5">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                      <Tag className="h-4 w-4 text-indigo-600" />
                      <span>Согласованные условия сделки</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Стартовая цена: <strong className="text-slate-800 font-bold">{basePricePerM2} {currency}/{fixedParking ? 'место' : 'м²'}</strong> ({Math.round(areaM2 * basePricePerM2).toLocaleString()} {currency})
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-white border border-indigo-200 text-indigo-700 font-extrabold text-xs shadow-2xs">
                    {fixedParking ? '1 место' : `${areaM2} м²`}
                  </span>
                </div>

                {!isNonResidentialUnit(selectedUnit) && <div className="space-y-2">
                  {schemesError && <p className="text-xs text-amber-700">{schemesError}</p>}
                  {pricingNeedsReview && <p role="alert" className="text-xs text-rose-700">Цена или схема изменились. Откройте калькулятор и подтвердите обновлённые условия.</p>}
                  <div className="grid sm:grid-cols-3 gap-3 text-sm">
                    <div><span className="text-slate-500 block text-xs">Согласованная стоимость</span><strong>{finalPrice.toLocaleString('ru-RU')} {currency}</strong></div>
                    <div><span className="text-slate-500 block text-xs">Первоначальный взнос</span><strong>{Number(downPaymentAmount).toLocaleString('ru-RU')} {currency}</strong></div>
                    <div><span className="text-slate-500 block text-xs">Срок рассрочки</span><strong>{paymentType === 'FULL' ? 'Полная оплата' : `${installmentMonths} мес.`}</strong></div>
                  </div>
                  {appliedDiscount && <p className="text-xs text-indigo-700">Схема «{appliedDiscount.scheme.name}» · ступень от {appliedDiscount.rule.payment_percent}% · экономия {actualDiscountMinor.toLocaleString('ru-RU')} {currency}</p>}
                  <button type="button" onClick={() => { setPricingDraft(null); setIsPricingEditorOpen(true); }} className="rounded-xl border border-indigo-300 bg-white px-4 py-2 text-sm font-bold text-indigo-700">Изменить условия цены</button>
                  {appliedDiscount && <button type="button" onClick={() => { clearDiscountScheme(); setAgreedQuote(null); setPricingNeedsReview(false); }} className="ml-3 text-xs text-slate-500 underline">Индивидуальные условия / торг</button>}
                </div>}
                <details className="text-sm" open={isNonResidentialUnit(selectedUnit) ? true : undefined}>
                  <summary className="cursor-pointer text-xs font-semibold text-slate-500">Индивидуальная цена и торг</summary>
                {/* Bargained Final Price Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Окончательная цена сделки (после торга) ({currency}) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      disabled={!!appliedDiscount}
                      aria-label="Окончательная стоимость объекта"
                      step="0.01"
                      value={finalPrice}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        if (isNonResidentialUnit(selectedUnit)) {
                          setPricePerM2(areaM2 > 0 ? val / areaM2 : 0);
                          setDiscountType('AMOUNT');
                          setDiscountValue(0);
                          setDownPaymentAmount(roundAmount(val * (downPaymentPercent / 100)));
                          return;
                        }
                        const baseTot = Math.round(areaM2 * (parseFloat(pricePerM2) || basePricePerM2));
                        const disc = Math.max(0, baseTot - val);
                        setDiscountType('AMOUNT');
                        setDiscountValue(disc);
                        setDownPaymentAmount(Math.round(val * (downPaymentPercent / 100)));
                      }}
                      className="w-full rounded-xl border-2 border-indigo-300 bg-white px-3 py-2 text-sm font-black text-indigo-900 outline-none focus:border-indigo-600 shadow-xs"
                    />
                    <span className="text-[11px] text-slate-500 font-semibold mt-1 block">
                      Фактически: <strong className="text-slate-800">{effectivePricePerM2} {currency}/{fixedParking ? 'место' : 'м²'}</strong>
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      {fixedParking ? 'Цена за одно машино-место' : 'Или цена за 1 м²'} ({currency}) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      disabled={!!appliedDiscount}
                      aria-label={fixedParking ? 'Цена за машино-место' : 'Цена объекта за м²'}
                      step="0.01"
                      value={appliedDiscount ? Number(effectivePricePerM2) : pricePerM2}
                      onChange={(e) => {
                        const newP = parseFloat(e.target.value) || 0;
                        setPricePerM2(newP);
                        setDiscountType('AMOUNT');
                        setDiscountValue(0);
                        const newTot = Math.round(areaM2 * newP);
                        setDownPaymentAmount(Math.round(newTot * (downPaymentPercent / 100)));
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-indigo-600"
                    />
                    {actualDiscountMinor > 0 ? (
                      <span className="text-[11px] text-emerald-600 font-bold mt-1 block">
                        {appliedDiscount ? 'Скидка по схеме' : 'Скидка от торга'}: -{actualDiscountMinor.toLocaleString()} {currency}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        Без дополнительной скидки
                      </span>
                    )}
                  </div>
                </div>
                </details>
              </div>

              {/* Payment Type selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">Форма оплаты *</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'INSTALLMENT', label: 'Рассрочка', desc: 'Первоначальный взнос + график' },
                    { id: 'FULL', label: '100% Оплата', desc: 'Полная оплата' },
                    { id: 'BARTER', label: '100% Бартер', desc: 'Взаимозачет (авто/земля)' },
                    { id: 'PARTIAL_BARTER', label: 'Бартер + Доплата', desc: 'Бартер + рассрочка' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      disabled={!!appliedDiscount}
                      onClick={() => {
                        setPaymentType(t.id);
                        if (t.id === 'FULL') {
                          setDownPaymentPercent(100);
                          setDownPaymentAmount(finalPrice);
                        }
                      }}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        paymentType === t.id
                          ? 'border-blue-600 bg-blue-50/70 shadow-xs ring-1 ring-blue-600'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="font-bold text-xs text-slate-900">{t.label}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{t.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Barter details if chosen */}
              {(paymentType === 'BARTER' || paymentType === 'PARTIAL_BARTER') && (
                <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 space-y-3">
                  <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <Car className="h-4 w-4 text-amber-600" />
                    Параметры бартерного соглашения
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                      Описание предмета бартера *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Например: Автомобиль Toyota Camry 2021, белый цвет, госномер 0001АА01"
                      value={barterDescription}
                      onChange={(e) => setBarterDescription(e.target.value)}
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-amber-500"
                    />
                  </div>
                  {paymentType === 'PARTIAL_BARTER' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                        Оценочная стоимость бартера ({currency}) — входит в первоначальный взнос
                      </label>
                      <input
                        type="number"
                        value={barterAmount}
                        onChange={(e) => setBarterAmount(e.target.value)}
                        className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-amber-500"
                      />
                    </div>
                  )}
                  {paymentType === 'PARTIAL_BARTER' && <VehicleDetailsFields value={vehicleDetails} onChange={setVehicleDetails} />}
                </div>
              )}

              {/* Final Summary Banner */}
              <div className="p-3.5 rounded-xl bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-slate-300 block">Итоговая стоимость сделки:</span>
                  <span className="text-lg font-extrabold">{finalPrice.toLocaleString()} {currency}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block">{fixedParking ? '1 место' : `${areaM2} м²`} × {pricePerM2} {currency}</span>
                  {actualDiscountMinor > 0 && (
                    <span className="text-[11px] text-emerald-400 font-semibold">Скидка -{actualDiscountMinor.toLocaleString()}</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: SCHEDULE / INSTALLMENT DETAILS */}
          {step === 3 && (
            <div className="space-y-4">
              {(paymentType === 'INSTALLMENT' || paymentType === 'PARTIAL_BARTER') ? (
                <>
                  <InstallmentTypeSelect value={installmentType} onChange={(v) => { setInstallmentType(v); setError(''); }} />
                  {installmentType === 'HYBRID' && (
                    <HybridSettingsFields sharePercent={hybridShare} everyMonths={hybridEvery}
                      onShareChange={(v) => { setHybridShare(v); setError(''); }}
                      onEveryChange={(v) => { setHybridEvery(v); setError(''); }} />
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Первоначальный взнос, включая бартер ({downPaymentPercent}%)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          aria-label="Первоначальный взнос по графику"
                          value={downPaymentAmount}
                          onChange={(e) => handleDownPaymentAmountChange(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Количество платежей по рассрочке
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={appliedDiscount?.rule.months || 120}
                        aria-label="Количество платежей по рассрочке"
                        value={installmentMonths}
                        onChange={(e) => { setInstallmentMonths(e.target.value); setAgreedQuote(q => q ? { ...q, months: Number(e.target.value), selection: { ...q.selection, months: e.target.value } } : q); }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Дата первого платежа
                      </label>
                      <input
                        type="date"
                        value={firstPaymentDate}
                        onChange={(e) => setFirstPaymentDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <label className="block text-xs font-bold text-slate-700 mb-3">Интервал между платежами (месяцев)
                    <input type="number" min="1" max="12" required disabled={!!appliedDiscount} value={paymentInterval} onChange={e => setPaymentInterval(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 mt-1" />
                    <span className="text-slate-500">1 — ежемесячно, 3 — раз в квартал. До первого срока просрочки нет.</span>
                  </label>
                  {!isInstallmentTypeCalculated(installmentType) ? (
                    <InstallmentTypePendingNote type={installmentType} />
                  ) : hybridError ? (
                    <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">{hybridError}</div>
                  ) : (<>
                  {/* Summary row */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-blue-50/60 border border-blue-200 text-xs">
                    <div>
                      <span className="text-slate-500 block">Остаток в рассрочку:</span>
                      <strong className="text-blue-900 text-sm">{remainingBalance.toLocaleString()} {currency}</strong>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500 block">Платёж по графику:</span>
                      <strong className="text-blue-900 text-sm">
                        {installmentType === 'HYBRID' ? (
                          hybridError || schedule.length === 0 ? '—' : (
                            <>
                              {formatScheduleAmount(schedule[0].amount_minor)} {currency} в обычный месяц
                              {schedule.length >= Number(hybridEvery) && (
                                <span className="block">{formatScheduleAmount(schedule[Number(hybridEvery) - 1].amount_minor)} {currency} каждый {hybridEvery}-й месяц</span>
                              )}
                            </>
                          )
                        ) : installmentMonths > 0 ? (
                          remainingBalance % installmentMonths === 0
                            ? `${(remainingBalance / installmentMonths).toLocaleString()} ${currency}/платёж.`
                            : `~${(remainingBalance / installmentMonths).toFixed(2)} ${currency}/мес.`
                        ) : `0 ${currency}/мес.`}
                      </strong>
                    </div>
                  </div>

                  {/* Generated Schedule Table */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-700 block">
                      Автоматический график ({schedule.length} платежей):
                    </span>
                    <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[11px] text-slate-600 font-bold">
                          <tr>
                            <th className="py-2 px-3">№</th>
                            <th className="py-2 px-3">Дата платежа</th>
                            <th className="py-2 px-3 text-right">Сумма ({currency})</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {schedule.map((s, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-1.5 px-3 font-semibold text-slate-700">№{s.payment_number}</td>
                              <td className="py-1.5 px-3 text-slate-900">{s.due_date}</td>
                              <td className="py-1.5 px-3 text-right font-bold text-slate-900">
                                {formatScheduleAmount(s.amount_minor)}
                                {installmentType === 'HYBRID' && Number(hybridEvery) >= 2 && s.payment_number % Number(hybridEvery) === 0 && (
                                  <span className="ml-1 text-[10px] font-semibold text-emerald-700">доплата</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  </>)}
                </>
              ) : (
                <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-900">
                    {paymentType === 'FULL' ? '100% Единовременная оплата' : '100% Бартерное соглашение'}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    График ежемесячных платежей не требуется. Полная сумма договора составляет {finalPrice.toLocaleString()} {currency}.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* STEP 4 / 5: CONFIRMATION & DEAL TYPE */}
          {((initialUnit && step === 4) || (!initialUnit && step === 4)) && (
            <div className="space-y-4">
              {/* Type of deal creation: SIGNED vs RESERVED */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <label className="block text-xs font-bold text-slate-800">
                  Тип оформления сделки:
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDealStatus('SIGNED')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      dealStatus === 'SIGNED'
                        ? 'border-emerald-600 bg-emerald-50/70 shadow-xs ring-1 ring-emerald-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>Подписанный договор</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Объект переходит в статус «ПРОДАНО», генерируется официальный договор
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDealStatus('RESERVED')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      dealStatus === 'RESERVED'
                        ? 'border-amber-600 bg-amber-50/70 shadow-xs ring-1 ring-amber-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-xs text-amber-900">
                      <Clock className="h-4 w-4 text-amber-600" />
                      <span>Временная бронь</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Объект бронируется на ограниченный срок с защитой от продажи
                    </p>
                  </button>
                </div>

                {dealStatus === 'RESERVED' && (
                  <div className="pt-2">
                    <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                      Срок действия бронирования (дней):
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={reservationDays}
                      onChange={(e) => setReservationDays(e.target.value)}
                      className="w-32 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-amber-500 font-bold"
                    />
                  </div>
                )}

                {dealStatus === 'SIGNED' && downPaymentAmount > 0 && (
                  <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/70 p-4 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="recordInit"
                          checked={recordInitialPayment}
                          onChange={(e) => setRecordInitialPayment(e.target.checked)}
                          className="h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                        <div className="flex-1">
                          <label htmlFor="recordInit" className="text-xs text-slate-900 font-bold cursor-pointer block">
                            Первоначальный взнос уже получен в кассу
                          </label>
                          <p className="text-[11px] text-slate-600 mt-0.5 font-normal">
                            Отметьте только если деньги фактически приняты от покупателя при подписании договора.
                          </p>
                        </div>
                      </div>
                      <span className="font-extrabold text-xs text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-300">
                        +{downPaymentAmount.toLocaleString()} {currency}
                      </span>
                    </div>

                    {recordInitialPayment && (
                      <div className="space-y-2.5 pt-2.5 border-t border-emerald-200/80 text-xs animate-in fade-in">
                        <p className="text-[11px] text-emerald-900 font-medium">
                          Номер ПКО будет присвоен автоматически из книги покупателей. Укажите фактическую дату оплаты:
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-800 mb-1">
                              Номер ПКО — автоматически
                            </label>
                            <input
                              type="text"
                              value={initialPaymentReference}
                              readOnly
                              onChange={(e) => setInitialPaymentReference(e.target.value)}
                              placeholder="Будет присвоен при сохранении"
                              className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-500 shadow-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-800 mb-1">
                              Дата платежа по ПКО *
                            </label>
                            <input
                              type="date"
                              required
                              value={initialPaymentDate || dealDate}
                              onChange={(e) => setInitialPaymentDate(e.target.value)}
                              className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-500 shadow-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-800 mb-1">
                              Способ внесения
                            </label>
                            <select
                              value={initialPaymentMethod}
                              onChange={(e) => setInitialPaymentMethod(e.target.value)}
                              className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-500 shadow-xs cursor-pointer"
                            >
                              <option value="CASH">💵 Наличные в кассу</option>
                              <option value="BANK_TRANSFER">🏦 Банковский перевод</option>
                              <option value="CARD">💳 Банковская карта</option>
                            </select>
                          </div>
                          <div className="sm:col-span-3">
                            <label htmlFor="initial-payment-cash-desk" className="block text-[11px] font-bold text-slate-800 mb-1">Касса зачисления *</label>
                            <select
                              id="initial-payment-cash-desk"
                              value={initialPaymentCashDeskId}
                              onChange={e => setInitialPaymentCashDeskId(e.target.value)}
                              disabled={cashDesksLoading || Boolean(cashDesksError)}
                              className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-500 disabled:opacity-50"
                            >
                              <option value="">{cashDesksLoading ? 'Загрузка касс...' : 'Выберите кассу'}</option>
                              {incomeCashDesks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                            </select>
                            {cashDesksError ? <p role="alert" className="mt-1 text-xs text-rose-700">Не удалось загрузить кассы: {cashDesksError}. Снимите отметку взноса и включите её повторно для загрузки.</p> : !cashDesksLoading && incomeCashDesks.length === 0 ? <p role="alert" className="mt-1 text-xs text-rose-700">Нет доступных активных касс для приёма платежа. Проверьте права доступа.</p> : <p className="mt-1 text-[11px] text-slate-600">В эту кассу будет зачислен первоначальный взнос и оформлен ПКО.</p>}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* V3: Sales Source Attribution Block */}
              <DealSalesSourceBlock
                mode="form"
                value={salesSourceForm}
                onChange={setSalesSourceForm}
              />

              {/* Complete Review Sheet */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
                <h4 className="font-bold text-slate-900 pb-1 border-b border-slate-100 flex items-center justify-between">
                  <span>Сводка параметров сделки:</span>
                  <span className="text-blue-600 font-extrabold text-sm">{finalPrice.toLocaleString()} {currency}</span>
                </h4>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <span className="text-slate-400 text-[11px] block">Покупатель:</span>
                    <strong className="text-slate-800">{selectedLead?.full_name} ({selectedLead?.phone})</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">Объект:</span>
                    <strong className="text-slate-800">{selectedUnit?.project_name}, {getUnitTitle(selectedUnit)} №{selectedUnit?.unit_number} ({fixedParking ? '1 место' : `${areaM2} м²`})</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">Форма оплаты:</span>
                    <strong className="text-slate-800">{paymentType}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">Первоначальный взнос:</span>
                    <strong className="text-emerald-700">{downPaymentAmount.toLocaleString()} {currency}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={handleBack}
            disabled={initialUnit ? step <= 1 : step <= 0}
            className="flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Назад</span>
          </button>

          <div className="flex items-center gap-2">
            {step < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-blue-700 transition cursor-pointer"
              >
                <span>Далее</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={isSubmitting}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-2.5 text-xs font-bold text-white shadow-lg hover:from-emerald-700 hover:to-teal-700 transition cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isSubmitting ? 'Оформление...' : dealStatus === 'SIGNED' ? 'Подписать договор' : 'Забронировать объект'}</span>
              </button>
            )}
          </div>
        </div>
        </>)}
      </div>

      {isPricingEditorOpen && selectedUnit && <div className="fixed inset-0 z-[120] bg-slate-900/60 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Изменение условий цены">
        <div className="w-full max-w-6xl rounded-2xl bg-white max-h-[94vh] flex flex-col shadow-2xl">
          <div className="flex items-center justify-between border-b p-4"><strong>Условия оплаты квартиры</strong><button type="button" aria-label="Закрыть калькулятор" onClick={() => setIsPricingEditorOpen(false)} className="rounded-xl border px-3 py-2">✕</button></div>
          <div className="overflow-y-auto p-4"><ApartmentPricingCalculator unit={selectedUnit} currency={currency} initialQuote={agreedQuote || initialPricingQuote} onChange={setPricingDraft}/></div>
          <div className="p-4 border-t flex justify-end"><button type="button" disabled={!pricingDraft} onClick={applyPricingDraft} className="bg-indigo-600 text-white rounded-xl px-5 py-2 font-bold disabled:opacity-40">Применить условия</button></div>
        </div>
      </div>}

      <PassportScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onConfirmData={handleScannerConfirmedInDeal}
      />
    </div>
  );
};

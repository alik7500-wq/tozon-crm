import { formatFinanceText } from '../../utils/financeDisplay';
import { defaultPrintLanguage } from '../settings/InterfaceSettingsTab';
import { TemplateDocumentButton } from '../settings/TemplateDocumentButton';
import { dealDocumentContext } from '../settings/documentTemplates';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Printer, ArrowLeft, Receipt } from 'lucide-react';
import { formatContractNumber } from '../../utils/formatters';
import { numberToWordsTJ, numberToWordsRU } from '../../utils/numberToWords';
import { useModalDismiss } from '../../hooks/useModalDismiss';
import { api } from '../../api/client';
import { getPkoBasisText } from '../../utils/receiptBasis';

const MONTHS_TJ = [
  'Январ', 'Феврал', 'Март', 'Апрел', 'Май', 'Июн',
  'Июл', 'Август', 'Сентябр', 'Октябр', 'Ноябр', 'Декабр'
];

const MONTHS_RU = [
  'Января', 'Февраля', 'Марта', 'Апреля', 'Мая', 'Июня',
  'Июля', 'Августа', 'Сентября', 'Октября', 'Ноября', 'Декабря'
];

export const PaymentReceiptPrintModal = ({ payment, deal, onClose, initialLang = defaultPrintLanguage() }) => {
  const pkoFormRef = useRef(null);
  const [lang, setLang] = useState(initialLang);
  const [printHalf, setPrintHalf] = useState('TOP');
  const [loadedDeal, setLoadedDeal] = useState(null);
  const suppliedDeal = deal || payment?.deal;
  const targetDealId = suppliedDeal?.id || payment?.deal_id || payment?.dealId;
  const requiresDealDetails = Boolean(targetDealId && (
    !(suppliedDeal?.building_name || suppliedDeal?.units?.floors?.sections?.buildings?.name) ||
    !(suppliedDeal?.unit_number ?? suppliedDeal?.units?.unit_number)
  ));
  const loadingDealDetails = requiresDealDetails && loadedDeal?.id !== targetDealId;

  const { requestClose } = useModalDismiss({
    isOpen: Boolean(payment),
    onClose
  });

  useEffect(() => {
    document.body.classList.add('has-print-modal');
    return () => {
      document.body.classList.remove('has-print-modal');
    };
  }, []);

  useEffect(() => {
    if (!requiresDealDetails) return;
    let active = true;
    api.get(`/deals/${targetDealId}`)
      .then(res => {
        const details = res?.data?.deal || res?.data || res;
        if (active) setLoadedDeal({ id: targetDealId, details });
      })
      .catch(err => {
        if (!active) return;
        console.warn('Could not load deal for receipt:', err);
        setLoadedDeal({ id: targetDealId, details: null });
      });
    return () => { active = false; };
  }, [requiresDealDetails, targetDealId]);

  useEffect(() => {
    const fitHalfPage = () => {
      const form = pkoFormRef.current;
      if (!form) return;
      form.style.zoom = '1';
      // Reserve 4 mm above the A4 midpoint cutting line.
      const availableHeight = 132.5 * 96 / 25.4;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const currentZoom = Number(form.style.zoom) || 1;
        const height = form.getBoundingClientRect().height;
        if (height <= availableHeight) break;
        const zoom = currentZoom * availableHeight / height;
        form.style.zoom = String(zoom);
      }
    };
    const resetFit = () => {
      if (pkoFormRef.current) {
        pkoFormRef.current.style.zoom = '';
      }
    };
    window.addEventListener('beforeprint', fitHalfPage);
    window.addEventListener('afterprint', resetFit);
    return () => {
      window.removeEventListener('beforeprint', fitHalfPage);
      window.removeEventListener('afterprint', resetFit);
    };
  }, []);

  if (!payment) return null;

  const activeDeal = requiresDealDetails && loadedDeal?.id === targetDealId && loadedDeal.details
    ? { ...suppliedDeal, ...loadedDeal.details }
    : suppliedDeal || null;

  const handlePrint = () => {
    window.print();
  };

  const isTJ = lang === 'TJ';

  const cleanCompanyName = (rawName) => {
    let name = (rawName || 'ТОЗОН')
      .replace(/^(ООО|ҶДММ|ЗАО|ҶСК|ЧДММ)\s*["«']?|["»']$/gi, '')
      .replace(/^["«']+|["»']+$/g, '')
      .trim();
    if (!name) name = 'ТОЗОН';
    return isTJ ? `ҶДММ "${name}"` : `ООО "${name}"`;
  };

  // Date breakdown (strictly from payment date without timezone skew)
  const rawDateStr = payment.payment_date || payment.date || (activeDeal?.deal_date) || '';
  const dateParts = rawDateStr ? String(rawDateStr).split('T')[0].split('-') : [];
  
  let dayStr = '01';
  let monthIdx = 0;
  let yearStr = String(new Date().getFullYear());

  if (dateParts.length === 3) {
    yearStr = dateParts[0];
    monthIdx = Math.max(0, Math.min(11, parseInt(dateParts[1], 10) - 1));
    dayStr = String(dateParts[2]).padStart(2, '0');
  }

  const monthStr = isTJ ? MONTHS_TJ[monthIdx] : MONTHS_RU[monthIdx];
  const fullDateFormatted = `${dayStr}.${String(monthIdx + 1).padStart(2, '0')}.${yearStr}`;

  // Amount & Currency (ALWAYS in TJS / Сомони for official RT cash orders)
  let rawAmount = 0;
  if (payment.cash_amount !== undefined && payment.cash_currency === 'TJS') {
    rawAmount = Number(payment.cash_amount);
  } else if (payment.amount !== undefined) {
    rawAmount = Number(payment.amount);
  } else if (payment.amount_minor !== undefined) {
    rawAmount = Number(payment.amount_minor) / 100;
  }

  const descFull = String(payment.comment || '');

  // Check if explicit TJS amount was recorded in the operation comment
  const tjsMatch = descFull.match(/(?:•|\b)\s*(?:Внесено в кассу:\s*)?([\d\s\u00A0]+(?:[.,]\d+)?)\s*(?:TJS|смн|сомонӣ|сомони)\b/i);
  let explicitTjs = null;
  if (tjsMatch && tjsMatch[1]) {
    const cleanNumStr = tjsMatch[1].replace(/[\s\u00A0]/g, '').replace(',', '.');
    const parsed = parseFloat(cleanNumStr);
    if (!isNaN(parsed) && parsed > 0) {
      explicitTjs = parsed;
    }
  }

  // 1. Structured rate from operation data
  let structuredRate = null;
  const rawStructured = payment.exchange_rate ?? payment.rate;
  if (rawStructured !== undefined && rawStructured !== null && rawStructured !== '') {
    const num = Number(rawStructured);
    if (!isNaN(num) && num > 0) {
      structuredRate = num;
    }
  }

  // 2. Safely extracted rate from historic operation comment e.g. (Курс: 9.27)
  let historicRate = null;
  const rateMatch = descFull.match(/(?:Курс|курсу)[:\s]+([\d]+(?:[.,]\d+)?)/i);
  if (rateMatch && rateMatch[1]) {
    const parsedRate = parseFloat(rateMatch[1].replace(',', '.'));
    if (!isNaN(parsedRate) && parsedRate > 0) {
      historicRate = parsedRate;
    }
  }

  // Mandatory source priority:
  // 1. Structured operation rate
  // 2. Historic comment rate
  // 3. Null (strictly NO fallback, NO 9.27, NO default rate)
  const effectiveRate = structuredRate || historicRate || null;

  const paymentCur = (payment.cash_currency || payment.currency || activeDeal?.currency || 'TJS').toUpperCase();

  const isTransfer = Boolean(
    payment.transfer_id ||
    payment.transferId ||
    payment.operation_type === 'INTERNAL_CASH_TRANSFER' ||
    payment.operationType === 'INTERNAL_CASH_TRANSFER' ||
    (payment.reference && String(payment.reference).includes('ПЕРЕМ')) ||
    payment.category === 'Внутренние перемещения между кассами'
  );

  let amountTJS = null;
  if (payment.amount_tjs !== undefined && payment.amount_tjs !== null && Number(payment.amount_tjs) > 0) {
    amountTJS = Number(payment.amount_tjs);
  } else if (explicitTjs !== null) {
    amountTJS = explicitTjs;
  } else if (paymentCur === 'TJS') {
    amountTJS = rawAmount;
  } else if (paymentCur === 'USD' && effectiveRate) {
    amountTJS = rawAmount * effectiveRate;
  }

  const isDirectUsd = !activeDeal?.id && !payment.deal_id && !payment.dealId && !payment.deal?.id;
  const isPureUsd = paymentCur === 'USD' && amountTJS === null && (isTransfer || isDirectUsd || payment.is_pure_usd || payment.isPureUsd);
  const isTjsDefined = amountTJS !== null && !isNaN(amountTJS) && amountTJS > 0;
  const amountNumber = isTjsDefined ? Number(amountTJS.toFixed(2)) : (isPureUsd ? Number(rawAmount.toFixed(2)) : 0);

  const amountFormatted = isTjsDefined
    ? `${amountNumber.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${isTJ ? 'сомонӣ' : 'сомони'}`
    : (isPureUsd
        ? `${amountNumber.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`
        : (isTJ ? 'Суммаи ПКО дар TJS муайян нашудааст' : 'Сумма ПКО в TJS не определена'));

  // USD Reference calculation (shown ONLY as reference for USD operations)
  let amountUSD = null;
  if (paymentCur === 'USD' && rawAmount > 0) {
    amountUSD = rawAmount;
  } else if (payment.amount_usd !== undefined && payment.amount_usd !== null && Number(payment.amount_usd) > 0) {
    amountUSD = Number(payment.amount_usd);
  } else if (effectiveRate && effectiveRate > 0 && isTjsDefined) {
    amountUSD = amountTJS / effectiveRate;
  }

  const hasValidExchangeData = Boolean(
    effectiveRate &&
    effectiveRate > 0 &&
    !isNaN(effectiveRate) &&
    isFinite(effectiveRate)
  );

  const rateFormatted = hasValidExchangeData
    ? effectiveRate.toLocaleString('ru-RU', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      }).replace('.', ',')
    : null;

  const amountUsdFormatted = amountUSD && amountUSD > 0
    ? `${Number(amountUSD.toFixed(2)).toLocaleString('ru-RU', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} USD`
    : null;

  const wordsFormatted = isTjsDefined
    ? (isTJ ? numberToWordsTJ(amountNumber, 'TJS') : numberToWordsRU(amountNumber, 'TJS'))
    : (isPureUsd
        ? (isTJ ? numberToWordsTJ(amountNumber, 'USD') : numberToWordsRU(amountNumber, 'USD'))
        : (isTJ ? 'Суммаи ПКО дар TJS муайян нашудааст (маълумот оид ба қурб/маблағи TJS нест)' : 'Сумма ПКО в TJS не определена (отсутствуют данные о курсе или сумме в TJS)'));

  // Client / Payer Name
  const payerName = (
    payment.payer_name ||
    payment.clientName ||
    activeDeal?.lead_name ||
    activeDeal?.buyer_name ||
    activeDeal?.leads?.full_name ||
    '—'
  ).trim();

  // Client / Payer INN (РМА)
  const payerInn = (
    payment.inn ||
    payment.clientInn ||
    payment.lead_inn ||
    activeDeal?.inn ||
    activeDeal?.lead_inn ||
    activeDeal?.leads?.inn ||
    ''
  ).trim();

  // Document Number (Clean numeric or formatted PKO number)
  const docNumber = (() => {
    if (payment.document_number) return payment.document_number;
    const raw = payment.reference || payment.payment_number || payment.id || '1';
    const cleanDigits = String(raw).replace(/\s*\(.*?\)\s*/g, '').replace(/^[^\d]+/g, '').trim();
    return cleanDigits || String(payment.id) || '1';
  })();

  // Ground / Basis - strictly primary data via centralized helper
  const basisText = formatFinanceText(getPkoBasisText({
    payment,
    deal: activeDeal,
    lang,
    defaultDateStr: fullDateFormatted
  }));

  const companyTitle = cleanCompanyName(activeDeal?.developer_name || payment?.developer_name);

  return createPortal(
    <div className="print-portal-root fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs p-2 sm:p-6 flex justify-center animate-in fade-in print:static print:p-0 print:m-0 print:bg-white print:overflow-visible print:block print:h-auto">
      <div className="pko-half-page print-document-root relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col my-auto border border-slate-200 print:border-none print:shadow-none print:rounded-none print:max-w-none print:w-full print:overflow-visible print:m-0 print:p-0 print:static print:block print:h-auto">
        <style>{`
          @page pkoHalfA4 { size: A4 portrait; margin: 8mm; }
          @media print {
            .pko-half-page { page: pkoHalfA4; }
            .pko-half-page #print-section {
              position: relative !important;
              height: 281mm !important;
              box-sizing: border-box;
              padding: 2mm 0 4mm !important;
              break-inside: avoid;
            }
            .pko-half-page .pko-form {
              display: grid;
              grid-template-columns: minmax(0, 63fr) minmax(0, 37fr);
              box-sizing: border-box;
              width: 100%;
              max-width: 100%;
              break-inside: avoid;
              overflow: visible;
            }
            .pko-half-page #print-section.pko-bottom-slot { padding-top: 142.5mm !important; }
            .pko-half-page .pko-form > div:not(.absolute) { padding: 3mm; width: auto; min-width: 0; overflow-wrap: anywhere; }
            .pko-half-page .pko-form .space-y-3 > :not(:last-child) { margin-bottom: 2mm; }
            .pko-half-page .pko-form .space-y-2\\.5 > :not(:last-child) { margin-bottom: 1.5mm; }
            .pko-half-page .pko-form table { break-inside: avoid !important; }
            .pko-half-page .pko-cut-line {
              display: block !important; position: absolute; top: 140.5mm; left: 0; right: 0;
              border-top: 1px dashed #777; height: 0;
            }
          }
        `}</style>
        {/* Controls bar (Hidden during print) */}
        <div className="print:hidden flex items-center justify-between bg-slate-900 text-white px-4 sm:px-6 py-3 border-b border-slate-800 flex-wrap gap-2">
          <div className="flex items-center gap-3">
            {onClose && (
              <button
                type="button"
                onClick={requestClose}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white transition cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{isTJ ? 'Бозгашт' : 'Назад'}</span>
              </button>
            )}
            <span className="text-slate-600">|</span>
            <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
              <Receipt className="h-3.5 w-3.5" /> {isTJ ? 'Ордери даромади хазинавӣ (Шакли КО-1)' : 'Приходный кассовый ордер (Форма КО-1)'}
            </span>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <label className="flex items-center gap-2 text-xs">
              {isTJ ? 'Нимаи варақ' : 'Половина листа'}
              <select value={printHalf} onChange={e => setPrintHalf(e.target.value)} className="rounded-lg bg-slate-800 border border-slate-600 px-2 py-1.5 text-white">
                <option value="TOP">{isTJ ? 'Боло' : 'Верхняя'}</option>
                <option value="BOTTOM">{isTJ ? 'Поён' : 'Нижняя'}</option>
              </select>
            </label>
            {/* Language Toggle */}
            <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700 gap-1">
              <button
                type="button"
                onClick={() => setLang('TJ')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  lang === 'TJ'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <span>🇹🇯 Тоҷикӣ</span>
              </button>
              <button
                type="button"
                onClick={() => setLang('RU')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  lang === 'RU'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <span>🇷🇺 Русский</span>
              </button>
            </div>

            <TemplateDocumentButton kind={'PKO'} language={lang} projectId={activeDeal?.project_id} context={{...dealDocumentContext(activeDeal || {}),document_number:String(docNumber),document_date:fullDateFormatted,amount:amountFormatted,amount_words:wordsFormatted,amount_tjs:isTjsDefined ? String(amountNumber) : '—',amount_usd:amountUSD == null ? '—' : Number(amountUSD).toFixed(2),exchange_rate:effectiveRate == null ? '—' : String(effectiveRate),payer_name:payerName,client_name:payerName,client_inn:payerInn,basis:basisText,cash_desk:payment.cashDeskName || payment.cash_desk_name || ''}}/>
            <button
              type="button"
              onClick={handlePrint}
              disabled={loadingDealDetails}
              className="flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-5 py-1.5 text-xs font-bold text-white shadow-md transition cursor-pointer disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              <span>{isTJ ? 'Чоп кардан' : 'Печать'}</span>
            </button>
          </div>
        </div>

        <div className="print:hidden px-4 py-2 text-xs text-slate-600 bg-slate-50">
          {isTJ ? 'А4: як ПКО дар нимаи интихобшудаи варақ. Аз хати нуқтадор буред.' : 'А4: один ПКО в выбранной половине листа. Для второго ПКО используйте свободную половину. Масштаб печати — 100%, колонтитулы отключите.'}
        </div>
        {/* OFFICIAL DUAL-PANEL PKO DOCUMENT (Шакли КО-1) */}
        <div id="print-section" className={`${printHalf === 'BOTTOM' ? 'pko-bottom-slot' : ''} p-4 sm:p-8 text-black font-serif select-text bg-white`}>
          <div ref={pkoFormRef} className="pko-form relative flex flex-row border border-black w-full overflow-hidden">
            {payment?.status === 'VOIDED' && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-10">
                <div className="text-red-500/20 text-5xl sm:text-7xl font-black uppercase tracking-widest -rotate-45 border-4 sm:border-8 border-red-500/20 p-6 rounded-3xl text-center">
                  АННУЛИРОВАН
                  <div className="text-xs font-bold tracking-normal mt-1">{payment.void_reason || payment.voidReason || 'REENTERED_VIA_ATOMIC_CASH_TRANSFER'}</div>
                </div>
              </div>
            )}
            
            {/* LEFT PART: ОРДЕРИ ДАРОМАДИ ХАЗИНАВӢ (63% width) */}
            <div className="w-[63%] p-4 sm:p-5 border-r border-dashed border-black flex flex-col justify-between space-y-3">
              {/* Organization and Form Standard */}
              <div className="flex items-start justify-between">
                <div className="border-b-2 border-black pb-0.5 font-bold text-sm tracking-wide">
                  {companyTitle}
                </div>
                <div className="text-[11px] font-sans text-right">
                  {isTJ ? 'Шакли КО-1' : 'Форма КО-1'}
                </div>
              </div>

              {/* Title */}
              <div className="text-center">
                <h2 className="text-sm sm:text-base font-bold uppercase tracking-wide">
                  {isTJ ? 'ОРДЕРИ ДАРОМАДИ ХАЗИНАВИ №' : 'ПРИХОДНЫЙ КАССОВЫЙ ОРДЕР №'}{' '}
                  <span className="underline">{docNumber}</span>
                </h2>
              </div>

              {/* Date Table */}
              <div className="flex justify-center">
                <table className="border-collapse border border-black text-center text-xs font-sans">
                  <thead>
                    <tr className="bg-slate-50 font-bold border-b border-black">
                      <th className="border border-black px-4 py-0.5">{isTJ ? 'Рӯз' : 'День'}</th>
                      <th className="border border-black px-6 py-0.5">{isTJ ? 'Моҳ' : 'Месяц'}</th>
                      <th className="border border-black px-5 py-0.5">{isTJ ? 'Сол' : 'Год'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-black px-4 py-0.5 font-bold">{dayStr}</td>
                      <td className="border border-black px-6 py-0.5 font-bold">{monthStr}</td>
                      <td className="border border-black px-5 py-0.5 font-bold">{yearStr}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Account Coding Table */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-black text-center text-[10px] font-sans">
                  <thead>
                    <tr className="bg-slate-50 font-semibold border-b border-black leading-tight">
                      <th className="border border-black p-1 w-10">{isTJ ? '№ таб' : '№ таб'}</th>
                      <th className="border border-black p-1">{isTJ ? 'Ҳисоби муросилотӣ, ҳисоботи иловагӣ' : 'Корреспондирующий счет, субсчет'}</th>
                      <th className="border border-black p-1">{isTJ ? 'Рамзи ҳисоби таҳлилӣ' : 'Код аналитического учета'}</th>
                      <th className="border border-black p-1 font-bold">{isTJ ? 'Маблағ' : 'Сумма'}</th>
                      <th className="border border-black p-1">{isTJ ? 'Рамзи таъминоти мақсаднок' : 'Код целевого назначения'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="h-8">
                      <td className="border border-black p-1"></td>
                      <td className="border border-black p-1"></td>
                      <td className="border border-black p-1"></td>
                      <td className="border border-black p-1 font-bold font-sans text-xs align-middle">
                        {amountFormatted}
                      </td>
                      <td className="border border-black p-1 font-sans text-[10px] leading-tight text-center font-medium align-middle">
                        {hasValidExchangeData ? (
                          <>
                            <div>{isTJ ? 'Қурб' : 'Курс'}: {rateFormatted}</div>
                            <div className="font-bold text-slate-900">{amountUsdFormatted}</div>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Payer Line */}
              <div className="text-xs">
                <div className="flex items-baseline gap-2">
                  <span className="shrink-0 text-slate-800">
                    {isTJ ? 'Қабул карда шуд аз' : 'Принято от'}
                  </span>
                  <span className="grow border-b border-black font-bold pb-0.5">
                    {payerName} {payerInn ? `(РМА/ИНН: ${payerInn})` : ''}
                  </span>
                </div>
              </div>

              {/* Basis Line */}
              <div className="text-xs">
                <div className="flex items-start gap-1.5 leading-relaxed">
                  <span className="shrink-0 text-slate-800 font-medium pt-0.5">
                    {isTJ ? 'Асос:' : 'Основание:'}
                  </span>
                  <div className="grow font-medium pb-0.5 leading-relaxed min-w-0 break-words underline underline-offset-4 decoration-black/60 decoration-1">
                    {basisText}
                  </div>
                </div>
              </div>

              {/* Amount in words */}
              <div className="border-b border-black pb-0.5 text-xs font-medium leading-relaxed">
                {wordsFormatted}
              </div>

              {/* Double line divider */}
              <div className="border-t-2 border-b border-black py-0.5"></div>

              {/* Application / Appendix */}
              <div className="flex items-baseline gap-2 text-xs">
                <span className="shrink-0 font-medium">{isTJ ? 'Замима:' : 'Приложение:'}</span>
                <span className="grow border-b border-black"></span>
              </div>

              {/* Signatures */}
              <div className="space-y-3 pt-1 text-xs">
                <div className="flex items-baseline gap-3">
                  <span className="w-24 shrink-0 font-bold">{isTJ ? 'Сармуҳосиб' : 'Главный бухгалтер'}</span>
                  <span className="grow border-b border-black"></span>
                </div>

                <div className="flex items-baseline gap-3">
                  <span className="w-24 shrink-0 font-bold">{isTJ ? 'Хазинадор' : 'Кассир'}</span>
                  <span className="grow border-b border-black"></span>
                </div>

                {/* Payer Signature with Explicit Full Name */}
                <div className="pt-1">
                  <div className="flex items-baseline gap-2">
                    <span className="shrink-0 font-bold text-slate-900">
                      {isTJ ? 'Пардохткунанда' : 'Плательщик'}
                    </span>
                    <span className="font-bold underline pr-2">
                      {payerName}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 pt-1">
                    <span className="shrink-0 text-[11px] text-slate-800">
                      {isTJ ? 'супорид:' : 'сдал:'}
                    </span>
                    <span className="grow border-b border-black min-w-[120px]"></span>
                    <span className="text-[10px] text-slate-400 pl-1">
                      {isTJ ? '(имзо)' : '(подпись)'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT PART: РАСИД / КВИТАНЦИЯ (37% width) */}
            <div className="w-[37%] py-4 pr-4 pl-6 sm:py-5 sm:pr-5 sm:pl-6 relative bg-white flex flex-col justify-between space-y-3">
              {/* Vertical cutting line indicator centered on the dashed border */}
              <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 hidden md:flex flex-col items-center bg-white px-0.5 py-1 text-[7px] font-sans tracking-[0.25em] text-slate-400 font-bold uppercase select-none [writing-mode:vertical-rl] rotate-180">
                {isTJ ? 'ХАТИ БУРРИШ' : 'ЛИНИЯ ОТРЕЗА'}
              </div>

              {/* Org header */}
              <div className="text-center font-bold text-xs tracking-wide border-b border-black pb-1">
                {companyTitle}
              </div>

              {/* Title */}
              <div className="text-center">
                <h3 className="text-base font-bold tracking-[0.25em] uppercase">
                  {isTJ ? 'Р А С И Д' : 'К В И Т А Н Ц И Я'}
                </h3>
                <p className="text-[10px] text-slate-800 mt-0.5">
                  {isTJ ? 'ба ордери даромади хазинавӣ №' : 'к приходному кассовому ордеру №'} <strong className="underline font-sans">{docNumber}</strong>
                </p>
              </div>

              {/* Payer Line (NO amount under FIO!) */}
              <div className="space-y-0.5 text-xs">
                <span className="text-slate-800 block text-[10px] font-medium">
                  {isTJ ? 'Қабул карда шуд аз' : 'Принято от'}
                </span>
                <div className="border-b border-black font-bold pb-0.5 text-xs">
                  {payerName} {payerInn ? `(РМА/ИНН: ${payerInn})` : ''}
                </div>
              </div>

              {/* Basis Line */}
              <div className="space-y-0.5 text-xs">
                <span className="text-slate-800 block text-[10px] font-medium">
                  {isTJ ? 'Асос:' : 'Основание:'}
                </span>
                <div className="font-medium pb-0.5 leading-snug text-[10.5px] min-w-0 break-words underline underline-offset-3 decoration-black/60 decoration-1">
                  {basisText}
                </div>
              </div>

              {/* Amount in words */}
              <div className="border-b border-black pb-0.5 text-[11px] leading-tight font-medium">
                {wordsFormatted}
              </div>

              {/* Total amount summary */}
              <div className="flex items-start justify-between gap-2 text-xs font-bold pt-0.5">
                <span>{isTJ ? 'Маблағ' : 'Сумма'}</span>
                <div className="min-w-0 text-right font-sans">
                  <span className="text-sm font-black underline">{amountFormatted}</span>
                  {hasValidExchangeData && (
                    <div className="mt-0.5 text-[10px] font-medium leading-tight">
                      <div>{isTJ ? 'Қурб' : 'Курс'}: {rateFormatted}</div>
                      <div className="font-bold">{amountUsdFormatted}</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Date Table */}
              <div className="flex justify-center">
                <table className="border-collapse border border-black text-center text-[10px] font-sans w-full max-w-[190px]">
                  <thead>
                    <tr className="bg-slate-50 font-bold border-b border-black text-[9px]">
                      <th className="border border-black px-2 py-0.5">{isTJ ? 'Рӯз' : 'День'}</th>
                      <th className="border border-black px-2 py-0.5">{isTJ ? 'Моҳ' : 'Месяц'}</th>
                      <th className="border border-black px-2 py-0.5">{isTJ ? 'Сол' : 'Год'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-black px-2 py-0.5 font-bold">{dayStr}</td>
                      <td className="border border-black px-2 py-0.5 font-bold">{monthStr}</td>
                      <td className="border border-black px-2 py-0.5 font-bold">{yearStr}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Signatures & Seal */}
              <div className="space-y-2.5 pt-1 text-xs">
                <div className="flex items-baseline gap-2">
                  <span className="w-20 shrink-0 font-bold text-[10px]">{isTJ ? 'Сармуҳосиб' : 'Главный бухгалтер'}</span>
                  <span className="grow border-b border-black"></span>
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="w-20 shrink-0 font-bold text-[10px]">{isTJ ? 'Хазинадор' : 'Кассир'}</span>
                  <span className="grow border-b border-black"></span>
                </div>

                <div className="pt-1 text-center text-[9px] text-slate-400 font-sans tracking-widest uppercase">
                  {isTJ ? 'М.П. / МӮҲР' : 'М.П. / ПЕЧАТЬ'}
                </div>
              </div>
            </div>

          </div>
          <div className="pko-cut-line hidden" aria-hidden="true" />
        </div>
      </div>
    </div>,
    document.body
  );
};

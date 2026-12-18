import { formatFinanceText } from '../../utils/financeDisplay';

const clean = (value) => formatFinanceText(value || '')
  .replace(/\[Касса:\s*[^\]]+\]\s*/gi, '')
  .replace(/\[IDEMP:[^\]]+\]\s*/gi, '')
  .trim();

// Ордер автоконвертации показывает назначение основного РКО, ради которого была конвертация.
export const hasConversionPurpose = (item) => Boolean(item?.conversion_purpose || item?.conversion_main_reference);

export const conversionHint = (item) => `Автоконвертация для ${item.conversion_main_reference || 'РКО'}`;

export const conversionTitle = (item, original) =>
  `${clean(item.conversion_purpose) || item.conversion_main_title || ''}\n${conversionHint(item)}${original ? `\n${clean(original)}` : ''}`;

export function ConversionPurpose({ item, original, className = '' }) {
  return (
    <span className={`block min-w-0 ${className}`} title={conversionTitle(item, original)} data-testid="conversion-purpose">
      <span className="block truncate">{clean(item.conversion_purpose) || item.conversion_main_title || '-'}</span>
      <span className="block truncate text-[9px] font-semibold text-indigo-500">{conversionHint(item)}</span>
    </span>
  );
}

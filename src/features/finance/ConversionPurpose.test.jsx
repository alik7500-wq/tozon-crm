import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ConversionPurpose, hasConversionPurpose } from './ConversionPurpose';

afterEach(cleanup);

describe('назначение ордера автоконвертации', () => {
  const item = { conversion_purpose: '[Касса: Касса Отдела продаж (Акмалхон)] Барои арматураи Ф 22', conversion_main_reference: 'РКО-1259', conversion_main_title: 'Расход: Строительные материалы' };
  it('показывает текст основного РКО и ссылку на него', () => {
    render(<ConversionPurpose item={item} original="Автоконвертация для оплаты контрагенту" />);
    expect(screen.getByText('Барои арматураи Ф 22')).toBeTruthy();
    expect(screen.getByText('Автоконвертация для РКО-1259')).toBeTruthy();
    expect(screen.getByTestId('conversion-purpose').getAttribute('title')).toContain('Автоконвертация для оплаты контрагенту');
  });
  it('обычный ордер не трогает', () => {
    expect(hasConversionPurpose({ description: 'Аванс' })).toBe(false);
    expect(hasConversionPurpose(item)).toBe(true);
  });
});

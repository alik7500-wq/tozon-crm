// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ContactMergeModal } from '../ContactMergeModal';
import { api } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn()
  }
}));

describe('GAP-04: ContactMergeModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads contacts, shows hint-only name match, previews SIGNED deal & conflicts, requires explicit confirmation, and handles 409 stale preview', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/contacts') {
        return {
          data: {
            data: {
              contacts: [
                { id: 10, full_name: 'Рустам Сафаров', phone: '+992927770011', leads_count: 1 }
              ]
            }
          }
        };
      }
      if (url === '/contacts/10/duplicates') {
        return {
          data: {
            data: {
              target_contact: { id: 10, full_name: 'Рустам Сафаров', phone: '+992927770011' },
              candidates: [
                {
                  contact: { id: 20, full_name: 'Рустам Сафаров', phone: '+992900000099' },
                  reasons: ['SIMILAR_NAME'],
                  hint_only: true,
                  confidence: 'LOW',
                  leads_count: 1,
                  projects: ['Tozon Plaza']
                }
              ]
            }
          }
        };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    api.post.mockImplementation(async (url, body) => {
      if (url === '/contacts/merge-preview') {
        return {
          data: {
            data: {
              primary_contact: { id: 10, full_name: 'Рустам Сафаров', phone: '+992927770011' },
              source_contact: { id: 20, full_name: 'Рустам Сафаров', phone: '+992900000099' },
              expected_primary_version: 1,
              expected_source_version: 1,
              matching_fields: [{ field: 'full_name', value: 'Рустам Сафаров' }],
              conflicting_fields: [
                { field: 'instagram_identity', primary_value: 'acc:A', source_value: 'acc:B', resolution: 'KEEP_PRIMARY_AND_PRESERVE_ALIAS' }
              ],
              linked_leads: [
                { id: 101, project_name: 'Somon Residence', stage: 'SIGNED', has_signed_deal: true },
                { id: 102, project_name: 'Tozon Plaza', stage: 'QUALIFIED', has_signed_deal: false }
              ],
              changes: ['Перепривязать лидов: 1', 'Договоры (SIGNED) не изменяются']
            }
          }
        };
      }
      if (url === '/contacts/merge') {
        if (body.expected_source_version === 1) {
          const err = new Error('Stale preview');
          err.response = { status: 409, data: { message: 'Предпросмотр устарел' } };
          throw err;
        }
        return { data: { data: { success: true, status: 'MERGED' } } };
      }
      throw new Error(`Unexpected POST ${url}`);
    });

    const onMerged = vi.fn();
    render(<ContactMergeModal isOpen={true} onClose={vi.fn()} onMerged={onMerged} />);

    // 1. Contact list loads
    await screen.findByText('#10 · Рустам Сафаров');
    fireEvent.click(screen.getByText('Найти дубли'));

    // 2. Hint-only name badge is shown
    await screen.findByText('Подсказка: совпадение имени');
    fireEvent.click(screen.getByText('Предпросмотр'));

    // 3. Preview shows SIGNED deal protection, IG conflict, and changes; merge button disabled until confirmed
    await screen.findByText('SIGNED договор сохранён');
    expect(screen.getByText(/Конфликтующие поля/i)).toBeTruthy();
    const mergeBtn = screen.getByRole('button', { name: 'Объединить контакты' });
    expect(mergeBtn.disabled).toBe(true);

    // 4. Confirm checkbox enables merge button; 409 stale preview shows error and unchecks confirm
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(mergeBtn.disabled).toBe(false);
    fireEvent.click(mergeBtn);

    await screen.findByText('Предпросмотр устарел');
    expect(checkbox.checked).toBe(false);
    expect(onMerged).not.toHaveBeenCalled();

    // 5. Verify idempotency_key & confirm: true were sent
    const mergeCall = api.post.mock.calls.find(([u]) => u === '/contacts/merge');
    expect(mergeCall[1].confirm).toBe(true);
    expect(mergeCall[1].idempotency_key).toBeTruthy();
    expect(mergeCall[1].expected_primary_version).toBe(1);
    expect(mergeCall[1].expected_source_version).toBe(1);
  });
});

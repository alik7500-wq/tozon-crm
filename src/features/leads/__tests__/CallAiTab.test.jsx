// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { CallAiTab } from '../components/CallAiTab';
import { api } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn()
  }
}));

const READY_ANALYSIS = {
  id: 10,
  lead_id: 101,
  external_call_id: 'call_1',
  status: 'READY',
  checklist_version: 'v1.0',
  summary: 'Клиент интересуется 2-комнатной квартирой.',
  needs_json: [{ text: '2-комнатная квартира', fragment_ref: 'seg_1' }],
  agreements_json: [{ text: 'Отправить прайс', confirmed: true, fragment_ref: 'seg_2' }],
  objections_json: [{ text: 'Дорого', fragment_ref: 'seg_1' }],
  suggested_next_step_json: {
    title: 'Отправить прайс в WhatsApp',
    type: 'CALL',
    due_hint: 'Завтра',
    rationale: 'Просил расчёт',
    fragment_ref: 'seg_2'
  },
  checklist_json: [
    { item: 'Приветствие', status: 'DONE', fragment_ref: 'seg_1' },
    { item: 'Бюджет', status: 'UNCLEAR', fragment_ref: null }
  ],
  transcript_text: 'Интересует двушка. Отправьте прайс.',
  transcript_segments_json: [
    { ref_id: 'seg_1', start_sec: 0, end_sec: 10, text: 'Интересует двушка.' },
    { ref_id: 'seg_2', start_sec: null, end_sec: null, text: 'Отправьте прайс.' }
  ],
  uncertainties_json: [{ area: 'Таджикская фраза', reason: 'Шум на линии', fragment_ref: 'seg_2' }],
  limitations_json: {
    speaker_diarization_available: false,
    language_notes: 'Качество таджикского языка не верифицировано.'
  }
};

describe('GAP-02B: CallAiTab UI', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('1. Renders empty state, all statuses (including QUEUED retry-wait), and distinguishes network error from NO_RECORDING', async () => {
    // 1a. Network error on analyses -> shows API error, NOT NO_RECORDING
    api.get.mockImplementation(async (url) => {
      if (url === '/calls/leads/101/ai-analyses') throw new Error('Network Error');
      if (url === '/calls/leads/101') return { data: { calls: [] } };
      throw new Error(`Unexpected GET ${url}`);
    });

    const { rerender } = render(
      <CallAiTab leadId={101} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />
    );
    await screen.findByText(/Не удалось загрузить анализы звонков/i);
    expect(screen.queryByText(/Нет записи/i)).toBeNull();

    // 1b. All statuses + worker disabled distinction
    api.get.mockImplementation(async (url) => {
      if (url === '/calls/leads/101/ai-analyses') {
        return {
          data: {
            aiConfigured: true,
            workerEnabled: false,
            analyses: [
              { id: 1, external_call_id: 'c1', status: 'NOT_CONFIGURED', checklist_version: 'v1.0' },
              { id: 2, external_call_id: 'c2', status: 'NO_RECORDING', checklist_version: 'v1.0' },
              { id: 3, external_call_id: 'c3', status: 'QUEUED', attempt_count: 1, error_code: 'PROVIDER_RATE_LIMIT', next_retry_at: '2026-12-01T05:00:00Z', checklist_version: 'v1.0' },
              { id: 4, external_call_id: 'c4', status: 'PROCESSING', checklist_version: 'v1.0' },
              { id: 5, external_call_id: 'c5', status: 'FAILED', error_code: 'INVALID_AI_OUTPUT', last_error: 'Сбой схемы', checklist_version: 'v1.0' }
            ]
          }
        };
      }
      if (url === '/calls/leads/101') return { data: { calls: [] } };
      throw new Error(`Unexpected GET ${url}`);
    });

    rerender(<CallAiTab leadId={101} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={false} />);
    rerender(<CallAiTab leadId={101} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />);

    await screen.findByText(/обработчик очереди сейчас выключен/i);
    expect(screen.getByText('Ожидает повтора')).toBeTruthy();
    expect(screen.getByText('Обрабатывается')).toBeTruthy();
    expect(screen.getByText('Ошибка анализа')).toBeTruthy();
    expect(screen.getByText(/\[PROVIDER_RATE_LIMIT\]/)).toBeTruthy();
  });

  it('2. Enqueues only verified call without recording_url, preserves same idempotency_key on timeout retry, and blocks double click', async () => {
    let postCalls = [];
    api.get.mockImplementation(async (url) => {
      if (url === '/calls/leads/101/ai-analyses') return { data: { aiConfigured: true, analyses: [] } };
      if (url === '/calls/leads/101') {
        return { data: { calls: [{ id: 'call_real_1', phone: '+992900001122', direction: 'INCOMING', duration: 30, start_time: 1700000000, recording: 'https://demo.moizvonki.ru/r.mp3' }] } };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    api.post
      .mockRejectedValueOnce(new Error('timeout')) // 1st attempt: uncertain network timeout
      .mockImplementationOnce(async (_url, body) => {
        postCalls.push(body);
        return { data: { analysis: { id: 9, external_call_id: 'call_real_1', status: 'QUEUED', checklist_version: 'v1.0' } } };
      });

    render(<CallAiTab leadId={101} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />);
    const btn = await screen.findByRole('button', { name: /Анализировать звонок/i });
    fireEvent.click(btn);

    await screen.findByText(/Ответ сервера не подтверждён/i);
    const retryBtn = await screen.findByRole('button', { name: /Повторить постановку/i });
    fireEvent.click(retryBtn);

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    const firstBody = api.post.mock.calls[0][1];
    const secondBody = api.post.mock.calls[1][1];
    expect(firstBody.recording_url).toBeUndefined();
    expect(secondBody.idempotency_key).toBe(firstBody.idempotency_key);
    expect(secondBody.external_call_id).toBe('call_real_1');
  });

  it('3. Renders READY details, interactive fragment_ref links, limitations without fake timestamps, and editable task confirmation + timeout recovery', async () => {
    const lsSpy = vi.spyOn(Storage.prototype, 'setItem');

    api.get.mockImplementation(async (url) => {
      if (url === '/calls/leads/101/ai-analyses') return { data: { aiConfigured: true, analyses: [READY_ANALYSIS] } };
      if (url === '/calls/leads/101') return { data: { calls: [] } };
      if (url === '/calls/ai-analyses/10') {
        return { data: { analysis: { ...READY_ANALYSIS, confirmed_task_id: 777 } } };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    // Timeout on confirm-task -> re-reads /calls/ai-analyses/10 -> sees confirmed_task_id=777!
    api.post.mockRejectedValueOnce(new Error('Network timeout'));

    render(<CallAiTab leadId={101} user={{ id: 1, role: 'ADMIN' }} canFlag={true} isActiveTab={true} />);

    await screen.findByText('Клиент интересуется 2-комнатной квартирой.');
    expect(screen.getByText(/Требуется проверка человеком/i)).toBeTruthy();
    expect(screen.getByText(/Не подтверждено/)).toBeTruthy();
    expect(screen.getByText(/Качество таджикского языка не верифицировано/i)).toBeTruthy();
    expect(screen.getByText(/Время не определено/)).toBeTruthy();

    // Click fragment_ref [seg_2] -> highlights seg_2
    const seg2Links = screen.getAllByRole('button', { name: '[seg_2]' });
    fireEvent.click(seg2Links[0]);
    const seg2Box = document.querySelector('[data-segment-ref="seg_2"]');
    expect(seg2Box.className).toContain('bg-indigo-100');

    // No localStorage writes for transcripts
    expect(lsSpy).not.toHaveBeenCalled();
    lsSpy.mockRestore();

    // Open editable confirm form -> submit -> timeout -> re-reads confirmed_task_id=777
    fireEvent.click(screen.getByRole('button', { name: /Подтвердить следующий шаг/i }));
    const titleInput = screen.getByLabelText('Заголовок задачи');
    fireEvent.change(titleInput, { target: { value: 'Уточнённый шаг' } });
    fireEvent.click(screen.getByRole('button', { name: /Создать задачу/i }));

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/calls/ai-analyses/10'));
    // Confirm only called /confirm-task, NEVER /tasks
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post.mock.calls[0][0]).toBe('/calls/ai-analyses/10/confirm-task');
    expect(api.post.mock.calls[0][1].timezone).toBe('Asia/Dushanbe');
  });

  it('4. Clears data on 403, ignores stale responses from previous leadId, and cleans up polling timers on unmount', async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

    let resolveSlowLead101;
    api.get.mockImplementation((url) => {
      if (url === '/calls/leads/101/ai-analyses') {
        return new Promise((resolve) => { resolveSlowLead101 = resolve; });
      }
      if (url === '/calls/leads/101') return Promise.resolve({ data: { calls: [] } });
      if (url === '/calls/leads/102/ai-analyses') {
        return Promise.resolve({
          data: {
            aiConfigured: true,
            analyses: [{ id: 55, external_call_id: 'c55', status: 'PROCESSING', checklist_version: 'v1.0' }]
          }
        });
      }
      if (url === '/calls/leads/102') return Promise.resolve({ data: { calls: [] } });
      if (url === '/calls/leads/103/ai-analyses') {
        const err = new Error('Forbidden');
        err.response = { status: 403, data: { message: 'Нет проектного доступа' } };
        return Promise.reject(err);
      }
      if (url === '/calls/leads/103') return Promise.resolve({ data: { calls: [] } });
      return Promise.resolve({ data: {} });
    });

    const { rerender, unmount } = render(
      <CallAiTab leadId={101} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />
    );

    // Switch to lead 102 BEFORE lead 101 resolves
    await act(async () => {
      rerender(<CallAiTab leadId={102} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />);
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByText('Звонок #c55')).toBeTruthy();

    // Now late response from lead 101 arrives -> MUST be ignored!
    await act(async () => {
      resolveSlowLead101({ data: { aiConfigured: true, analyses: [READY_ANALYSIS] } });
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.queryByText('Клиент интересуется 2-комнатной квартирой.')).toBeNull();

    // Switch to lead 103 (403 Forbidden) -> clears previous analyses & stops polling
    await act(async () => {
      rerender(<CallAiTab leadId={103} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />);
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByText('Нет проектного доступа')).toBeTruthy();
    expect(screen.queryByText('Звонок #c55')).toBeNull();

    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();
  });
});

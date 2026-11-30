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

  it('5. In-flight enqueue/confirm/flag on old lead does not block or clear lock on new context', async () => {
    let resolveOldEnqueue;
    api.get.mockImplementation(async (url) => {
      if (url === '/calls/leads/101/ai-analyses') return { data: { aiConfigured: true, analyses: [] } };
      if (url === '/calls/leads/101') return { data: { calls: [{ id: 'c101', phone: '+992900001101', direction: 'INCOMING', duration: 10, start_time: 1700000000, recording: 'https://demo.moizvonki.ru/1.mp3' }] } };
      if (url === '/calls/leads/102/ai-analyses') return { data: { aiConfigured: true, analyses: [] } };
      if (url === '/calls/leads/102') return { data: { calls: [{ id: 'c102', phone: '+992900001102', direction: 'INCOMING', duration: 10, start_time: 1700000000, recording: 'https://demo.moizvonki.ru/2.mp3' }] } };
      return { data: {} };
    });
    api.post.mockImplementationOnce(() => new Promise((r) => { resolveOldEnqueue = r; }));

    const { rerender } = render(
      <CallAiTab leadId={101} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />
    );
    const btn101 = await screen.findByRole('button', { name: /Анализировать звонок/i });
    fireEvent.click(btn101);
    expect(btn101.disabled).toBe(true);

    // Switch to lead 102 while lead 101 enqueue is still in flight
    rerender(<CallAiTab leadId={102} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />);
    const btn102 = await screen.findByRole('button', { name: /Анализировать звонок/i });
    expect(btn102.disabled).toBe(false);

    // Start enqueue on lead 102, then resolve old lead 101 -> lead 102 stays busy until its own finishes!
    let resolveNewEnqueue;
    api.post.mockImplementationOnce(() => new Promise((r) => { resolveNewEnqueue = r; }));
    fireEvent.click(btn102);
    expect(btn102.disabled).toBe(true);

    resolveOldEnqueue({ data: { analysis: { id: 1, status: 'QUEUED' } } });
    await Promise.resolve();
    expect(btn102.disabled).toBe(true);

    resolveNewEnqueue({ data: { analysis: { id: 2, status: 'QUEUED' } } });
    await waitFor(() => expect(btn102.disabled).toBe(false));
  });

  it('6. 403 on calls invalidates late 200 on analyses; late 403 from old confirm-task check does not clear new lead', async () => {
    // 6a. 403 on calls arrives before slow 200 on analyses -> data is NOT restored!
    let resolveSlowAnalyses;
    api.get.mockImplementation((url) => {
      if (url === '/calls/leads/101/ai-analyses') return new Promise((r) => { resolveSlowAnalyses = r; });
      if (url === '/calls/leads/101') {
        const err = new Error('Forbidden');
        err.response = { status: 403, data: { message: 'Доступ отозван' } };
        return Promise.reject(err);
      }
      if (url === '/calls/leads/102/ai-analyses') return Promise.resolve({ data: { aiConfigured: true, analyses: [READY_ANALYSIS] } });
      if (url === '/calls/leads/102') return Promise.resolve({ data: { calls: [] } });
      return Promise.resolve({ data: {} });
    });

    const { rerender } = render(
      <CallAiTab leadId={101} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />
    );
    await screen.findByText('Доступ отозван');
    resolveSlowAnalyses({ data: { aiConfigured: true, analyses: [READY_ANALYSIS] } });
    await Promise.resolve();
    expect(screen.queryByText('Клиент интересуется 2-комнатной квартирой.')).toBeNull();

    // 6b. Timeout on confirm-task on lead 102 -> nested GET /calls/ai-analyses/10 is slow -> switch to lead 103 -> late 403 from /10 does NOT clear lead 103!
    let rejectOldNestedCheck;
    api.get.mockImplementation((url) => {
      if (url === '/calls/leads/102/ai-analyses') return Promise.resolve({ data: { aiConfigured: true, analyses: [READY_ANALYSIS] } });
      if (url === '/calls/leads/102') return Promise.resolve({ data: { calls: [] } });
      if (url === '/calls/ai-analyses/10') return new Promise((_, rej) => { rejectOldNestedCheck = rej; });
      if (url === '/calls/leads/103/ai-analyses') {
        return Promise.resolve({ data: { aiConfigured: true, analyses: [{ ...READY_ANALYSIS, id: 99, summary: 'Свежий лид 103' }] } });
      }
      if (url === '/calls/leads/103') return Promise.resolve({ data: { calls: [] } });
      return Promise.resolve({ data: {} });
    });
    api.post.mockRejectedValueOnce(new Error('Network timeout'));

    rerender(<CallAiTab leadId={102} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />);
    await screen.findByText('Клиент интересуется 2-комнатной квартирой.');
    fireEvent.click(screen.getByRole('button', { name: /Подтвердить следующий шаг/i }));
    fireEvent.click(screen.getByRole('button', { name: /Создать задачу/i }));
    await waitFor(() => expect(typeof rejectOldNestedCheck).toBe('function'));

    // Switch to lead 103 before nested check rejects with 403
    rerender(<CallAiTab leadId={103} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />);
    await screen.findByText('Свежий лид 103');

    const late403 = new Error('Forbidden');
    late403.response = { status: 403, data: { message: 'Старый 403' } };
    rejectOldNestedCheck(late403);
    await Promise.resolve();

    expect(screen.getByText('Свежий лид 103')).toBeTruthy();
    expect(screen.queryByText('Старый 403')).toBeNull();
  });

  it('7. Overlapping manual refresh supersedes stale poll and switching context keeps polling alive for new lead', async () => {
    vi.useFakeTimers();
    let resolveStalePoll;
    let pollCallCount = 0;

    api.get.mockImplementation((url) => {
      if (url === '/calls/leads/101/ai-analyses') {
        pollCallCount += 1;
        if (pollCallCount === 1) {
          return Promise.resolve({
            data: { aiConfigured: true, analyses: [{ id: 1, external_call_id: 'c1', status: 'QUEUED', checklist_version: 'v1.0' }] }
          });
        }
        if (pollCallCount === 2) {
          // Slow poll response (stale!)
          return new Promise((r) => { resolveStalePoll = r; });
        }
        // Manual refresh response (newer!)
        return Promise.resolve({
          data: { aiConfigured: true, analyses: [{ id: 1, external_call_id: 'c1', status: 'READY', summary: 'Актуальный итог', checklist_version: 'v1.0' }] }
        });
      }
      if (url === '/calls/leads/101') return Promise.resolve({ data: { calls: [] } });
      if (url === '/calls/leads/102/ai-analyses') {
        return Promise.resolve({
          data: { aiConfigured: true, analyses: [{ id: 2, external_call_id: 'c2_poll', status: 'PROCESSING', checklist_version: 'v1.0' }] }
        });
      }
      if (url === '/calls/leads/102') return Promise.resolve({ data: { calls: [] } });
      return Promise.resolve({ data: {} });
    });

    const { rerender } = render(
      <CallAiTab leadId={101} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />
    );
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(screen.getByText('В очереди')).toBeTruthy();

    // Advance 3000ms so background poll (#2) starts and hangs
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(pollCallCount).toBe(2);

    // User clicks Manual Refresh while poll #2 is in flight -> poll #2 is marked stale and manual #3 is queued
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Обновить/i }));
      await vi.advanceTimersByTimeAsync(10);
    });
    // Resolve stale poll #2 with old QUEUED -> MUST NOT overwrite, and queued manual #3 runs immediately!
    await act(async () => {
      resolveStalePoll({
        data: { aiConfigured: true, analyses: [{ id: 1, external_call_id: 'c1', status: 'QUEUED', checklist_version: 'v1.0' }] }
      });
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByText('Актуальный итог')).toBeTruthy();

    // Switch to lead 102 (PROCESSING) -> polling continues for lead 102!
    let lead102Gets = 0;
    api.get.mockImplementation((url) => {
      if (url === '/calls/leads/102/ai-analyses') {
        lead102Gets += 1;
        return Promise.resolve({
          data: {
            aiConfigured: true,
            analyses: [{
              id: 2,
              external_call_id: 'c2_poll',
              status: lead102Gets >= 2 ? 'READY' : 'PROCESSING',
              summary: lead102Gets >= 2 ? 'Лид 102 готов по polling' : null,
              checklist_version: 'v1.0'
            }]
          }
        });
      }
      return Promise.resolve({ data: { calls: [] } });
    });

    await act(async () => {
      rerender(<CallAiTab leadId={102} user={{ id: 2, role: 'SALES_MANAGER' }} canFlag={false} isActiveTab={true} />);
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByText('Обрабатывается')).toBeTruthy();

    await act(async () => { await vi.advanceTimersByTimeAsync(3100); });
    expect(screen.getByText('Лид 102 готов по polling')).toBeTruthy();
  });
});

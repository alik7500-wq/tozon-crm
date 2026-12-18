// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { CrmRulesPanel } from '../CrmRulesPanel';
import { api } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn()
  }
}));

describe('GAP-03: CrmRulesPanel', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('lists rules & execution logs, creates disabled rule, previews without side effects, toggles with version, and shows API errors', async () => {
    let rules = [
      {
        id: 1,
        name: 'Уведомление по Instagram',
        project_id: 10,
        source_code: 'INSTAGRAM',
        event_type: 'LEAD_CREATED',
        action_type: 'CREATE_TASK',
        conditions_json: { stage: 'NEW' },
        action_params_json: { sla_minutes: 30 },
        is_enabled: false,
        version: 1
      }
    ];
    const executions = [
      { id: 1, rule_id: 1, lead_id: 101, event_key: 'lead_created_101', status: 'EXECUTED', error_message: null },
      { id: 2, rule_id: 1, lead_id: 102, event_key: 'lead_created_102', status: 'SKIPPED', error_message: 'SOURCE_MISMATCH' }
    ];

    api.get.mockImplementation(async (url) => {
      if (url === '/automation/crm-rules') {
        return {
          data: {
            data: {
              rules,
              executions,
              allowedEvents: ['LEAD_CREATED', 'LEAD_ASSIGNED'],
              allowedActions: ['CREATE_TASK', 'IN_APP_NOTIFICATION']
            }
          }
        };
      }
      if (url === '/projects') {
        return { data: { data: [{ id: 10, name: 'Somon Residence' }] } };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    api.post.mockImplementation(async (url, body) => {
      if (url === '/automation/crm-rules/1/preview') {
        return {
          data: {
            data: {
              ruleId: 1,
              version: 1,
              dryRun: true,
              sideEffects: 'NONE',
              previewScope: 'CURRENT_LEADS_AND_SIMULATED_EVENT',
              totalEvaluated: 3,
              estimatedAffectedCount: 2,
              wouldSkipCount: 1,
              missingEventFields: []
            }
          }
        };
      }
      if (url === '/automation/crm-rules') {
        const created = { id: 2, ...body, is_enabled: false, version: 1 };
        rules = [created, ...rules];
        return { data: { data: { rule: created } } };
      }
      throw new Error(`Unexpected POST ${url}`);
    });

    api.patch.mockImplementation(async (url) => {
      if (url === '/automation/crm-rules/1/toggle') {
        const err = new Error('Version conflict');
        err.response = { status: 409, data: { message: 'Правило было изменено; обновите данные' } };
        throw err;
      }
      throw new Error(`Unexpected PATCH ${url}`);
    });

    render(<CrmRulesPanel />);

    // 1. Rules & execution log render
    await screen.findByText('#1 · Уведомление по Instagram');
    expect(screen.getByText('EXECUTED')).toBeTruthy();
    expect(screen.getByText('SKIPPED')).toBeTruthy();
    expect(screen.getByText('(SOURCE_MISMATCH)')).toBeTruthy();

    // 2. Preview without side effects
    fireEvent.click(screen.getByRole('button', { name: /Предпросмотр/i }));
    await screen.findByText(/без побочных эффектов \(NONE\)/i);
    expect(screen.getByText(/сработает на/i)).toBeTruthy();

    // 3. Create new rule -> always saved disabled
    fireEvent.change(screen.getByPlaceholderText('Название правила'), { target: { value: 'Новое правило' } });
    fireEvent.click(screen.getByRole('button', { name: /Создать \(выключенным\)/i }));
    await screen.findByText(/сохранено выключенным/i);
    expect(api.post).toHaveBeenCalledWith('/automation/crm-rules', expect.objectContaining({ name: 'Новое правило' }));

    // 4. Toggle conflict 409 displays error and reloads latest rules
    const getsBefore409 = api.get.mock.calls.length;
    const toggleBtns = screen.getAllByRole('button', { name: 'Включить' });
    fireEvent.click(toggleBtns[toggleBtns.length - 1]);
    await screen.findByText('Правило было изменено; обновите данные');
    await waitFor(() => {
      expect(api.get.mock.calls.length).toBeGreaterThan(getsBefore409);
    });
  });

  it('shows explicit SAMPLE warning when preview is truncated', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/automation/crm-rules') {
        return {
          data: {
            data: {
              rules: [
                {
                  id: 5,
                  name: 'Массовое правило',
                  project_id: 10,
                  event_type: 'LEAD_CREATED',
                  action_type: 'CREATE_TASK',
                  conditions_json: {},
                  action_params_json: { sla_minutes: 30 },
                  is_enabled: false,
                  version: 1
                }
              ],
              executions: []
            }
          }
        };
      }
      if (url === '/projects') return { data: { data: [] } };
      throw new Error(`Unexpected GET ${url}`);
    });
    api.post.mockResolvedValueOnce({
      data: {
        data: {
          ruleId: 5,
          version: 1,
          dryRun: true,
          sideEffects: 'NONE',
          mode: 'SAMPLE',
          total: 250,
          evaluated: 200,
          truncated: true,
          matchedInSample: 40,
          estimatedAffectedCount: null,
          wouldSkipCount: 160,
          skipReasons: { NO_RESPONSIBLE_USER: 160 },
          missingEventFields: [],
          warning: 'Режим выборки (SAMPLE): проверено 200 из 250 лидов. Совпадения в выборке (40) не являются полным итогом.'
        }
      }
    });

    render(<CrmRulesPanel />);
    await screen.findByText('#5 · Массовое правило');
    fireEvent.click(screen.getByRole('button', { name: /Предпросмотр/i }));
    await screen.findByText(/Режим выборки \(SAMPLE\): проверено 200 из 250 лидов/i);
    expect(screen.getByText(/NO_RESPONSIBLE_USER: 160/)).toBeTruthy();
  });
});

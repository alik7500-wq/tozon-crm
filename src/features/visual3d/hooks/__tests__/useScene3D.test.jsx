// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { visual3dApi } from '../../services/visual3dApi';
import { useScene3D } from '../useScene3D';

vi.mock('../../services/visual3dApi', () => ({
  visual3dApi: { getScenes: vi.fn(), getSceneEntities: vi.fn() }
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.useRealTimers();
});

test('updates open-scene data through CRM and stops refresh on unmount', async () => {
  vi.useFakeTimers();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  visual3dApi.getScenes.mockResolvedValue([{id: 7, is_active: true}]);
  const open = {id: 1, entity_type: 'UNIT', unit: {status:'AVAILABLE'}};
  visual3dApi.getSceneEntities.mockResolvedValueOnce([open])
    .mockResolvedValueOnce([{...open, unit: {status:'RESERVED'}}])
    .mockRejectedValueOnce(new Error('Нет доступа'));
  const { result, unmount } = renderHook(() => useScene3D(3));
  await act(async () => {});
  expect(result.current.entities[0].unit.status).toBe('AVAILABLE');

  await act(() => vi.advanceTimersByTimeAsync(15000));
  expect(visual3dApi.getSceneEntities).toHaveBeenLastCalledWith(7, {signal: expect.any(AbortSignal)});
  expect(result.current.entities[0].unit.status).toBe('RESERVED');

  await act(() => vi.advanceTimersByTimeAsync(15000));
  expect(result.current.entities).toEqual([]);
  expect(result.current.error).toBe('Нет доступа');
  unmount();
  await act(() => vi.advanceTimersByTimeAsync(30000));
  expect(visual3dApi.getSceneEntities).toHaveBeenCalledTimes(3);
});

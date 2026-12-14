import { afterEach, expect, it, vi } from 'vitest';
import { startIsolated, trackingMessage, UnsupportedRuntime } from './runtime';

const scope = globalThis as { Module?: unknown; ModuleFactory?: unknown };

afterEach(() => vi.unstubAllGlobals());

it('keeps Tasks from reusing the practice module and restores it afterward', async () => {
  const legacy = Object.freeze({ locateFile: 'practice' });
  const factory = () => legacy;
  vi.stubGlobal('Module', legacy);
  vi.stubGlobal('ModuleFactory', factory);
  await startIsolated(async () => {
    expect(scope.Module).toBeUndefined();
    expect(scope.ModuleFactory).toBeUndefined();
  });
  expect(scope.Module).toBe(legacy);
  expect(scope.ModuleFactory).toBe(factory);
});

it('serializes retries after a failed loader without leaking its factory', async () => {
  const legacy = {};
  vi.stubGlobal('Module', legacy);
  vi.stubGlobal('ModuleFactory', undefined);
  const order: string[] = [];
  const first = startIsolated(async () => {
    scope.ModuleFactory = 'failed';
    await Promise.resolve();
    order.push('first');
    throw Error('failed');
  });
  const retry = startIsolated(async () => {
    expect(scope.ModuleFactory).toBeUndefined();
    expect(scope.Module).toBeUndefined();
    order.push('retry');
  });
  await expect(first).rejects.toThrow('failed');
  await retry;
  expect(order).toEqual(['first', 'retry']);
  expect(scope.Module).toBe(legacy);
});

it('preserves a replacement practice module and reserves compatibility guidance for a failed probe', async () => {
  vi.stubGlobal('Module', {});
  vi.stubGlobal('ModuleFactory', undefined);
  const replacement = {};
  await startIsolated(async () => { scope.Module = replacement; });
  expect(scope.Module).toBe(replacement);
  expect(trackingMessage(Error('internal error'))).not.toMatch(/WebGL|SIMD|internal error/);
  expect(trackingMessage(new UnsupportedRuntime('SIMD unavailable'))).toBe('SIMD unavailable');
});

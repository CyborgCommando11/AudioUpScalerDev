import { describe, expect, it, vi } from 'vitest';
import { audioEngine, isWasmTrap, scheduleIdleWork, warmEngineWhenIdle } from './engine';

describe('scheduleIdleWork', () => {
  it('runs the task and swallows a failed engine load', async () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    vi.useFakeTimers();
    const load = vi.fn().mockRejectedValue(new Error('core missing'));

    const cancel = warmEngineWhenIdle({ load });
    await vi.advanceTimersByTimeAsync(1500);
    expect(load).toHaveBeenCalledTimes(1);
    cancel();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('can be cancelled before the idle timeout fires', () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    vi.useFakeTimers();
    const work = vi.fn();
    const cancel = scheduleIdleWork(work, 1500);
    cancel();
    vi.runAllTimers();
    expect(work).not.toHaveBeenCalled();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('honours the idle timeout when requestIdleCallback is missing', () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    vi.useFakeTimers();
    const work = vi.fn();
    scheduleIdleWork(work, 1500);
    vi.advanceTimersByTime(1499);
    expect(work).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(work).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});

describe('isWasmTrap', () => {
  it('detects WebAssembly runtime failures and ignores ordinary messages', () => {
    expect(isWasmTrap(new WebAssembly.RuntimeError('unreachable'))).toBe(true);
    expect(isWasmTrap(new Error('RuntimeError: abort'))).toBe(true);
    expect(isWasmTrap('wasm trap: unreachable')).toBe(true);
    expect(isWasmTrap(new Error('FFmpeg exited with code 1'))).toBe(false);
  });
});

describe('audioEngine.probe', () => {
  it('does not fetch the core when the engine is still idle', async () => {
    expect(audioEngine.getInfo().state).toBe('idle');
    await expect(audioEngine.probe(new File(['x'], 'a.wav', { type: 'audio/wav' }))).resolves.toBeNull();
    expect(audioEngine.getInfo().state).toBe('idle');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { audioEngine, scheduleIdleWork, warmEngineWhenIdle } from './engine';

describe('scheduleIdleWork', () => {
  it('runs the task and swallows a failed engine load', async () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    const load = vi.fn().mockRejectedValue(new Error('core missing'));

    const cancel = warmEngineWhenIdle({ load });
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    cancel();
    vi.unstubAllGlobals();
  });

  it('can be cancelled before the idle callback fires', () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    vi.useFakeTimers();
    const work = vi.fn();
    const cancel = scheduleIdleWork(work, 10);
    cancel();
    vi.runAllTimers();
    expect(work).not.toHaveBeenCalled();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});

describe('audioEngine.probe', () => {
  it('does not fetch the core when the engine is still idle', async () => {
    expect(audioEngine.getInfo().state).toBe('idle');
    await expect(audioEngine.probe(new File(['x'], 'a.wav', { type: 'audio/wav' }))).resolves.toBeNull();
    expect(audioEngine.getInfo().state).toBe('idle');
  });
});

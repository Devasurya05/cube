import { describe, expect, it } from 'vitest';
import {
  computeTimerDisplay,
  formatElapsedMs,
  formatInspectionSeconds,
  formatMainDisplay,
  formatResultAnnouncement,
} from './timerDisplay';
import type { AnyAttemptEvent } from 'cube-engine';

function ev(type: AnyAttemptEvent['type'], t: number): AnyAttemptEvent {
  return { id: 'x', type, t, payload: {} } as AnyAttemptEvent;
}

describe('computeTimerDisplay', () => {
  it('idle/stopped show zero elapsed and no inspection countdown', () => {
    expect(computeTimerDisplay('idle', [], 5_000)).toEqual({
      phase: 'idle',
      elapsedMs: 0,
      inspectionRemainingMs: null,
    });
    expect(computeTimerDisplay('stopped', [], 5_000)).toEqual({
      phase: 'stopped',
      elapsedMs: 0,
      inspectionRemainingMs: null,
    });
  });

  it('inspecting counts down from 15s using INSPECTION_STARTED as the reference', () => {
    const events = [ev('ATTEMPT_CREATED', 0), ev('INSPECTION_STARTED', 0)];
    expect(computeTimerDisplay('inspecting', events, 3_000)).toEqual({
      phase: 'inspecting',
      elapsedMs: 3_000,
      inspectionRemainingMs: 12_000,
    });
  });

  it('inspection remaining goes negative once overrun', () => {
    const events = [ev('ATTEMPT_CREATED', 0), ev('INSPECTION_STARTED', 0)];
    expect(computeTimerDisplay('armed', events, 18_000).inspectionRemainingMs).toBe(-3_000);
  });

  it('inspecting with no INSPECTION_STARTED event (inspection disabled) has no countdown', () => {
    const events = [ev('ATTEMPT_CREATED', 0)];
    expect(computeTimerDisplay('inspecting', events, 5_000)).toEqual({
      phase: 'inspecting',
      elapsedMs: 0,
      inspectionRemainingMs: null,
    });
  });

  it('running counts up from TIMER_STARTED', () => {
    const events = [ev('ATTEMPT_CREATED', 0), ev('TIMER_STARTED', 2_000)];
    expect(computeTimerDisplay('running', events, 9_500)).toEqual({
      phase: 'running',
      elapsedMs: 7_500,
      inspectionRemainingMs: null,
    });
  });
});

describe('formatElapsedMs', () => {
  it.each([
    [0, '0.00'],
    [1_234, '1.23'],
    [12_340, '12.34'],
    [999, '0.99'], // truncates (floors) to whole centiseconds, like a real stopwatch — never shows time that hasn't elapsed yet
    [59_990, '59.99'],
    [60_000, '1:00.00'],
    [65_432, '1:05.43'],
    [3_661_000, '61:01.00'],
  ])('%dms -> %s', (ms, expected) => {
    expect(formatElapsedMs(ms)).toBe(expected);
  });

  it('clamps negative input to zero', () => {
    expect(formatElapsedMs(-500)).toBe('0.00');
  });
});

describe('formatInspectionSeconds', () => {
  it('rounds up so a fresh 15.0s window reads as 15, not 14', () => {
    expect(formatInspectionSeconds(15_000)).toBe(15);
    expect(formatInspectionSeconds(14_001)).toBe(15);
    expect(formatInspectionSeconds(14_000)).toBe(14);
  });

  it('goes negative once overrun', () => {
    expect(formatInspectionSeconds(-500)).toBe(0);
    expect(formatInspectionSeconds(-1_500)).toBe(-1);
  });
});

describe('formatMainDisplay', () => {
  it('idle shows a static 0.00', () => {
    expect(
      formatMainDisplay('idle', { phase: 'idle', elapsedMs: 0, inspectionRemainingMs: null }, null),
    ).toBe('0.00');
  });

  it('inspecting/armed with an active countdown shows whole seconds remaining, floored at 0', () => {
    expect(
      formatMainDisplay(
        'inspecting',
        { phase: 'inspecting', elapsedMs: 3_000, inspectionRemainingMs: 12_000 },
        null,
      ),
    ).toBe('12');
    expect(
      formatMainDisplay(
        'armed',
        { phase: 'armed', elapsedMs: 18_000, inspectionRemainingMs: -3_000 },
        null,
      ),
    ).toBe('0');
  });

  it('inspecting/armed with inspection disabled shows "Ready"', () => {
    expect(
      formatMainDisplay(
        'armed',
        { phase: 'armed', elapsedMs: 0, inspectionRemainingMs: null },
        null,
      ),
    ).toBe('Ready');
  });

  it('running shows the live elapsed stopwatch', () => {
    expect(
      formatMainDisplay(
        'running',
        { phase: 'running', elapsedMs: 12_340, inspectionRemainingMs: null },
        null,
      ),
    ).toBe('12.34');
  });

  it('stopped shows the formatted result for OK/+2', () => {
    const idleDisplay = { phase: 'stopped' as const, elapsedMs: 0, inspectionRemainingMs: null };
    expect(
      formatMainDisplay('stopped', idleDisplay, {
        timeMs: 12_340,
        penalty: 'OK',
        resultMs: 12_340,
      }),
    ).toBe('12.34');
    expect(
      formatMainDisplay('stopped', idleDisplay, {
        timeMs: 10_000,
        penalty: '+2',
        resultMs: 12_000,
      }),
    ).toBe('12.00');
  });

  it('stopped shows DNF as the word, not a time', () => {
    const idleDisplay = { phase: 'stopped' as const, elapsedMs: 0, inspectionRemainingMs: null };
    expect(
      formatMainDisplay('stopped', idleDisplay, { timeMs: 8_000, penalty: 'DNF', resultMs: null }),
    ).toBe('DNF');
  });

  it('stopped with no result yet falls back to 0.00', () => {
    const idleDisplay = { phase: 'stopped' as const, elapsedMs: 0, inspectionRemainingMs: null };
    expect(formatMainDisplay('stopped', idleDisplay, null)).toBe('0.00');
  });
});

describe('formatResultAnnouncement', () => {
  it('is empty with no result', () => {
    expect(formatResultAnnouncement(null)).toBe('');
  });

  it('announces a clean OK result', () => {
    expect(formatResultAnnouncement({ timeMs: 12_340, penalty: 'OK', resultMs: 12_340 })).toBe(
      'Solve complete: 12.34 seconds.',
    );
  });

  it('announces both the raw time and the +2-adjusted result', () => {
    expect(formatResultAnnouncement({ timeMs: 10_000, penalty: '+2', resultMs: 12_000 })).toBe(
      'Solve complete: 10.00 seconds, plus two penalty. Result: 12.00 seconds.',
    );
  });

  it('announces DNF without a time', () => {
    expect(formatResultAnnouncement({ timeMs: 8_000, penalty: 'DNF', resultMs: null })).toBe(
      'Solve complete: DNF.',
    );
  });
});

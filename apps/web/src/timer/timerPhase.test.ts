import { describe, expect, it } from 'vitest';
import { nextPhase, type TimerAction, type TimerPhase } from './timerPhase';

const PHASES: readonly TimerPhase[] = ['idle', 'inspecting', 'armed', 'running', 'stopped'];
const ACTIONS: readonly TimerAction['type'][] = [
  'HOLD_START',
  'HOLD_THRESHOLD_REACHED',
  'RELEASE',
  'STOP_KEY',
];

// The exhaustive transition table this reducer must implement. Any
// (phase, action) pair not listed here is asserted to be a no-op
// (phase unchanged) below.
const EXPECTED: Partial<Record<TimerPhase, Partial<Record<TimerAction['type'], TimerPhase>>>> = {
  idle: { HOLD_START: 'inspecting' },
  inspecting: { HOLD_START: 'inspecting', HOLD_THRESHOLD_REACHED: 'armed' },
  armed: { RELEASE: 'running' },
  running: { STOP_KEY: 'stopped' },
  stopped: { HOLD_START: 'inspecting' },
};

describe('nextPhase', () => {
  for (const phase of PHASES) {
    for (const type of ACTIONS) {
      const expected = EXPECTED[phase]?.[type] ?? phase;
      it(`${phase} + ${type} -> ${expected}`, () => {
        expect(nextPhase(phase, { type })).toBe(expected);
      });
    }
  }

  it('a full arm/release/stop cycle reaches stopped', () => {
    let phase: TimerPhase = 'idle';
    phase = nextPhase(phase, { type: 'HOLD_START' });
    expect(phase).toBe('inspecting');
    phase = nextPhase(phase, { type: 'HOLD_THRESHOLD_REACHED' });
    expect(phase).toBe('armed');
    phase = nextPhase(phase, { type: 'RELEASE' });
    expect(phase).toBe('running');
    phase = nextPhase(phase, { type: 'STOP_KEY' });
    expect(phase).toBe('stopped');
  });

  it('releasing before the hold threshold cancels the arm but keeps inspecting', () => {
    let phase: TimerPhase = 'idle';
    phase = nextPhase(phase, { type: 'HOLD_START' });
    phase = nextPhase(phase, { type: 'RELEASE' }); // too early, threshold never reached
    expect(phase).toBe('inspecting');
  });

  it('stopped -> a fresh hold starts a brand new attempt cycle', () => {
    let phase: TimerPhase = 'stopped';
    phase = nextPhase(phase, { type: 'HOLD_START' });
    expect(phase).toBe('inspecting');
    phase = nextPhase(phase, { type: 'HOLD_THRESHOLD_REACHED' });
    phase = nextPhase(phase, { type: 'RELEASE' });
    expect(phase).toBe('running');
  });
});

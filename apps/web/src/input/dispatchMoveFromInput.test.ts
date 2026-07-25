import { beforeEach, describe, expect, it } from 'vitest';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';
import { dispatchMoveFromInput } from './dispatchMoveFromInput';

beforeEach(() => {
  useCubeStore.getState().reset();
  useSettingsStore.getState().setInputSuppressed(false);
});

describe('dispatchMoveFromInput', () => {
  it('dispatches the move when input is not suppressed', () => {
    dispatchMoveFromInput({ base: 'R', suffix: undefined });
    expect(useCubeStore.getState().moveLog).toHaveLength(1);
    expect(useCubeStore.getState().moveLog[0]!.move).toEqual({ base: 'R', suffix: undefined });
  });

  it('does nothing while settingsStore.inputSuppressed is true', () => {
    useSettingsStore.getState().setInputSuppressed(true);
    dispatchMoveFromInput({ base: 'R', suffix: undefined });
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('resumes dispatching once suppression is lifted', () => {
    useSettingsStore.getState().setInputSuppressed(true);
    dispatchMoveFromInput({ base: 'U', suffix: undefined });
    useSettingsStore.getState().setInputSuppressed(false);
    dispatchMoveFromInput({ base: 'U', suffix: undefined });
    expect(useCubeStore.getState().moveLog).toHaveLength(1);
  });
});

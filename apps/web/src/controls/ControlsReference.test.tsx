import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useKeybindStore } from '../input/keybindStore';
import { ControlsReference } from './ControlsReference';

// RTL cleanup between tests is registered globally in vitest.setup.ts.

beforeEach(() => {
  localStorage.clear();
  useKeybindStore.getState().resetToDefault();
});

describe('ControlsReference', () => {
  it('shows all 6 main faces with their currently-bound plain key', () => {
    render(<ControlsReference />);
    const bindings = useKeybindStore.getState().bindings;
    for (const face of ['U', 'D', 'L', 'R', 'F', 'B'] as const) {
      expect(screen.getByLabelText(`${face} face: key ${bindings[face]}`)).toBeInTheDocument();
    }
  });

  it('reflects a live rebind immediately', () => {
    render(<ControlsReference />);
    act(() => {
      useKeybindStore.getState().rebind('U', '4');
    });
    expect(screen.getByLabelText('U face: key 4')).toBeInTheDocument();
  });

  it('shows an arrow-key glyph, not the raw event.key string, for a rebound face key', () => {
    render(<ControlsReference />);
    act(() => {
      useKeybindStore.getState().rebind('R', 'ArrowUp');
    });
    expect(screen.getByLabelText('R face: key ↑')).toBeInTheDocument();
  });

  it('mentions the gamepad modifier layer', () => {
    render(<ControlsReference />);
    expect(screen.getByText(/back\/select/i)).toBeInTheDocument();
    expect(screen.getByText(/prime slice moves/i)).toBeInTheDocument();
  });

  it('mentions two-finger orbit and drag-to-turn', () => {
    render(<ControlsReference />);
    expect(screen.getByText(/drag any sticker/i)).toBeInTheDocument();
    expect(screen.getByText(/two fingers/i)).toBeInTheDocument();
  });
});

import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseAlg } from 'cube-engine';
import { useCubeStore } from '../store/cubeStore';
import { SolvedAnnouncer } from './SolvedAnnouncer';

// RTL cleanup between tests is registered globally in vitest.setup.ts.

beforeEach(() => {
  useCubeStore.getState().reset();
});

describe('SolvedAnnouncer', () => {
  it('announces solved for a freshly-reset (solved) cube', () => {
    render(<SolvedAnnouncer />);
    expect(screen.getByTestId('cube-status')).toHaveTextContent('Cube solved');
  });

  it('is empty once scrambled', () => {
    render(<SolvedAnnouncer />);
    act(() => {
      useCubeStore.getState().dispatchAlg(parseAlg("R U R' U'"));
    });
    expect(screen.getByTestId('cube-status')).toBeEmptyDOMElement();
  });

  it('announces "Cube solved" once the cube returns to solved', () => {
    render(<SolvedAnnouncer />);
    const moves = parseAlg("R U R' U'");
    act(() => {
      // 6x repetition is a published identity (back to solved).
      for (let i = 0; i < 6; i++) useCubeStore.getState().dispatchAlg(moves);
    });
    expect(screen.getByTestId('cube-status')).toHaveTextContent('Cube solved');
  });

  it('has role="status" and aria-live="polite" for assistive tech', () => {
    render(<SolvedAnnouncer />);
    const el = screen.getByTestId('cube-status');
    expect(el).toHaveAttribute('role', 'status');
    expect(el).toHaveAttribute('aria-live', 'polite');
  });
});

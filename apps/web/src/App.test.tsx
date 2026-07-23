import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';

// jsdom has no real WebGL context, so the actual <Canvas> (R3F) can't mount
// here — that's exercised via @react-three/test-renderer instead
// (src/scene/sceneAssertion.test.tsx). This test only verifies composition.
// vi.mock calls are hoisted above imports by Vitest's transform.
vi.mock('./scene/CubeScene', () => ({
  CubeScene: () => <div data-testid="cube-scene-stub" />,
}));

describe('App', () => {
  it('renders the cube scene and the temporary dev panel', () => {
    render(<App />);
    expect(screen.getByTestId('cube-scene-stub')).toBeInTheDocument();
    expect(screen.getByLabelText(/temporary developer move panel/i)).toBeInTheDocument();
  });
});

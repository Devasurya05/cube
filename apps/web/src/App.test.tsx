import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App placeholder', () => {
  it('renders', () => {
    render(<App />);
    expect(screen.getByText(/Phase 0 placeholder/i)).toBeInTheDocument();
  });
});

import { renderHook, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider, useCubeTheme } from './ThemeContext';
import { defaultTheme, colorblindSafeTheme } from './themes';

describe('useCubeTheme', () => {
  it('throws when used outside a ThemeProvider', () => {
    // Suppress the expected React error-boundary console.error noise for
    // this one deliberately-failing render.
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useCubeTheme())).toThrow(
      'useCubeTheme must be used within a ThemeProvider',
    );
    spy.mockRestore();
  });

  it('defaults to defaultTheme and switches themes by id', () => {
    const { result } = renderHook(() => useCubeTheme(), { wrapper: ThemeProvider });
    expect(result.current.theme.id).toBe(defaultTheme.id);

    act(() => result.current.setThemeId(colorblindSafeTheme.id));
    expect(result.current.theme.id).toBe(colorblindSafeTheme.id);
  });

  it('falls back to defaultTheme for an unrecognized theme id', () => {
    const { result } = renderHook(() => useCubeTheme(), { wrapper: ThemeProvider });
    act(() => result.current.setThemeId('not-a-real-theme'));
    expect(result.current.theme).toBe(defaultTheme);
  });
});

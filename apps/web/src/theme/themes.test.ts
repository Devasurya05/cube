import { describe, expect, it } from 'vitest';
import { FACE_ORDER } from '../scene/cubeGeometry';
import { THEMES } from './themes';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

describe('THEMES', () => {
  it.each(THEMES)('$name defines a valid hex color for every face, all distinct', (theme) => {
    for (const face of FACE_ORDER) {
      expect(theme.stickerColors[face]).toMatch(HEX_COLOR);
    }
    const values = FACE_ORDER.map((f) => theme.stickerColors[f].toLowerCase());
    expect(new Set(values).size).toBe(FACE_ORDER.length);
  });

  it.each(THEMES)('$name defines a valid plastic color and background color', (theme) => {
    expect(theme.plasticColor).toMatch(HEX_COLOR);
    expect(theme.environment.backgroundColor).toMatch(HEX_COLOR);
  });

  it('has exactly one theme per id, including the three required looks', () => {
    const ids = THEMES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['default', 'colorblind-safe', 'high-contrast']));
  });

  it('high-contrast theme disables glossy material (matte, no clearcoat)', () => {
    const theme = THEMES.find((t) => t.id === 'high-contrast')!;
    expect(theme.material.clearcoat).toBe(0);
    expect(theme.material.roughness).toBe(1);
  });
});

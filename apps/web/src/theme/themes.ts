import type { CubeTheme } from './types';

const SPACE_ENVIRONMENT = {
  backgroundColor: '#05070d',
  ambientIntensity: 0.45,
  keyLightIntensity: 1.1,
  fillLightIntensity: 0.4,
  showStars: true,
} as const;

const GLOSSY_MATERIAL = {
  roughness: 0.15,
  metalness: 0.1,
  clearcoat: 0.8,
  clearcoatRoughness: 0.12,
} as const;

export const defaultTheme: CubeTheme = {
  id: 'default',
  name: 'Default',
  stickerColors: {
    U: '#F7F7F7',
    D: '#FFD500',
    R: '#B90000',
    L: '#FF5800',
    F: '#009E60',
    B: '#0051BA',
  },
  plasticColor: '#101014',
  material: GLOSSY_MATERIAL,
  environment: SPACE_ENVIRONMENT,
};

// Okabe-Ito categorical palette: chosen so the classic red/green confusion
// (the most common form of colorblindness) never has to distinguish two
// cube faces by hue alone.
export const colorblindSafeTheme: CubeTheme = {
  id: 'colorblind-safe',
  name: 'Colorblind Safe',
  stickerColors: {
    U: '#FFFFFF',
    D: '#F0E442',
    R: '#D55E00',
    L: '#56B4E9',
    F: '#009E73',
    B: '#CC79A7',
  },
  plasticColor: '#101014',
  material: GLOSSY_MATERIAL,
  environment: SPACE_ENVIRONMENT,
};

// Pure, maximally-separated hues; matte (non-glossy) material so specular
// highlights never wash out a sticker's perceived color, and a pure-black
// body maximizes sticker-to-plastic contrast.
export const highContrastTheme: CubeTheme = {
  id: 'high-contrast',
  name: 'High Contrast',
  stickerColors: {
    U: '#FFFFFF',
    D: '#FFFF00',
    R: '#FF0000',
    L: '#FF8000',
    F: '#00C000',
    B: '#0000FF',
  },
  plasticColor: '#000000',
  material: {
    roughness: 1,
    metalness: 0,
    clearcoat: 0,
    clearcoatRoughness: 0,
  },
  environment: {
    backgroundColor: '#000000',
    ambientIntensity: 0.6,
    keyLightIntensity: 1.2,
    fillLightIntensity: 0.6,
    showStars: false,
  },
};

export const THEMES: readonly CubeTheme[] = [defaultTheme, colorblindSafeTheme, highContrastTheme];

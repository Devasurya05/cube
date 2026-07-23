import type { Face } from '../scene/cubeGeometry';

/**
 * Data-driven cube visuals (ARCHITECTURE.md §5): colors, material, and
 * environment for one look. Swapping the active theme must never require
 * touching scene code — this is the entire "cosmetics-ready" architecture
 * for now (VISION.md LATER: cosmetics store is not built here).
 */
export interface CubeTheme {
  readonly id: string;
  readonly name: string;
  /** Hex color per home face, used for that face's stickers. */
  readonly stickerColors: Readonly<Record<Face, string>>;
  /** Body color visible on a cubie's non-sticker (interior-facing) sides. */
  readonly plasticColor: string;
  readonly material: {
    readonly roughness: number;
    readonly metalness: number;
    /** Clearcoat layer for a glossy plastic look; 0 disables it. */
    readonly clearcoat: number;
    readonly clearcoatRoughness: number;
  };
  readonly environment: {
    readonly backgroundColor: string;
    readonly ambientIntensity: number;
    readonly keyLightIntensity: number;
    readonly fillLightIntensity: number;
    readonly showStars: boolean;
  };
}

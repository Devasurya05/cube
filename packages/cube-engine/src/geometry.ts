/**
 * Shared 3D geometry used to derive move tables and facelet indices from a
 * single source of truth, rather than hand-transcribing permutation tables.
 *
 * Convention: cube centered at origin, coordinates in {-1, 0, 1}.
 *   x: L(-1) .. R(+1)
 *   y: D(-1) .. U(+1)
 *   z: B(-1) .. F(+1)
 *
 * "Clockwise viewed from outside face X" (the WCA definition of a face
 * turn) corresponds to a quarter turn about X's own axis, in the direction
 * derived and cross-checked in DECISIONS.md-adjacent design notes (see
 * README.md): +x/+y/+z outward faces (R, U, F) rotate by -90°; -x/-y/-z
 * outward faces (L, D, B) rotate by +90°, using the standard right-hand
 * cyclic pairing (x,y,z) -> (y toward z about x; z toward x about y;
 * x toward y about z).
 */

export type Axis = 'x' | 'y' | 'z';

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Rotate a vector by a quarter turn (sign * 90°) about the given axis. */
export function rotateQuarter(v: Vec3, axis: Axis, sign: 1 | -1): Vec3 {
  switch (axis) {
    case 'x': {
      // (y, z) -> (z, -y) for sign -1; (y, z) -> (-z, y) for sign +1
      const y = sign === -1 ? v.z : -v.z;
      const z = sign === -1 ? -v.y : v.y;
      return { x: v.x, y, z };
    }
    case 'y': {
      // (z, x) -> (x, -z) for sign -1; (z, x) -> (-x, z) for sign +1
      const z = sign === -1 ? v.x : -v.x;
      const x = sign === -1 ? -v.z : v.z;
      return { x, y: v.y, z };
    }
    case 'z': {
      // (x, y) -> (y, -x) for sign -1; (x, y) -> (-y, x) for sign +1
      const x = sign === -1 ? v.y : -v.y;
      const y = sign === -1 ? -v.x : v.x;
      return { x, y, z: v.z };
    }
  }
}

export function vecEquals(a: Vec3, b: Vec3): boolean {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

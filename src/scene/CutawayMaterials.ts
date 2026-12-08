import * as THREE from 'three';
import { FLUID_META } from '../sim/catalog';
import { FluidType } from '../sim/types';

/** Shared Z-axis clipping plane for the subsurface geological cutaway slider */
export const strataClipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 22.5);

export const MAT_STEEL = new THREE.MeshStandardMaterial({
  color: '#dce3ec',
  metalness: 0.78,
  roughness: 0.24,
  envMapIntensity: 1.15,
});

export const MAT_CHROME = new THREE.MeshStandardMaterial({
  color: '#eef3f8',
  metalness: 0.92,
  roughness: 0.14,
  envMapIntensity: 1.35,
});

export const MAT_DARK_STEEL = new THREE.MeshStandardMaterial({
  color: '#343e4d',
  metalness: 0.68,
  roughness: 0.36,
  envMapIntensity: 0.95,
});

export const MAT_CHARCOAL = new THREE.MeshStandardMaterial({
  color: '#1e242d',
  metalness: 0.35,
  roughness: 0.56,
});

export const MAT_CONCRETE_PAD = new THREE.MeshStandardMaterial({
  color: '#9aa4b2',
  metalness: 0.04,
  roughness: 0.86,
});

export const MAT_CONCRETE_LIGHT = new THREE.MeshStandardMaterial({
  color: '#cbd5e1',
  metalness: 0.04,
  roughness: 0.82,
});

export const MAT_SAFETY_RED = new THREE.MeshStandardMaterial({
  color: '#d93829',
  metalness: 0.28,
  roughness: 0.32,
  envMapIntensity: 0.9,
});

export const MAT_SAFETY_YELLOW = new THREE.MeshStandardMaterial({
  color: '#f5b700',
  metalness: 0.22,
  roughness: 0.34,
  envMapIntensity: 0.85,
});

export const MAT_SULFUR_CRYSTAL = new THREE.MeshStandardMaterial({
  color: '#facc15',
  emissive: '#ca8a04',
  emissiveIntensity: 0.35,
  metalness: 0.12,
  roughness: 0.45,
});

export const MAT_WHITE_PANEL = new THREE.MeshStandardMaterial({
  color: '#f3f6fa',
  metalness: 0.16,
  roughness: 0.36,
  envMapIntensity: 0.8,
});

export const MAT_BLUE_BRAND = new THREE.MeshStandardMaterial({
  color: '#1b6ed6',
  metalness: 0.28,
  roughness: 0.3,
  envMapIntensity: 0.95,
});

export const MAT_GLASS_WINDOW = new THREE.MeshStandardMaterial({
  color: '#8ad4ff',
  emissive: '#38bdf8',
  emissiveIntensity: 0.28,
  metalness: 0.8,
  roughness: 0.1,
  envMapIntensity: 1.4,
});

export const MAT_COPPER = new THREE.MeshStandardMaterial({
  color: '#c87542',
  metalness: 0.82,
  roughness: 0.28,
  envMapIntensity: 1.1,
});

export const MAT_RUBBER = new THREE.MeshStandardMaterial({
  color: '#181c22',
  metalness: 0.05,
  roughness: 0.88,
});

export const MAT_CRUDE_DARK = new THREE.MeshStandardMaterial({
  color: '#0e1116',
  metalness: 0.55,
  roughness: 0.16,
  envMapIntensity: 1.1,
});

export const MAT_HEADLIGHT = new THREE.MeshStandardMaterial({
  color: '#fffbeb',
  emissive: '#fde68a',
  emissiveIntensity: 1.6,
  roughness: 0.2,
});

export const MAT_TAILLIGHT = new THREE.MeshStandardMaterial({
  color: '#ef4444',
  emissive: '#dc2626',
  emissiveIntensity: 1.4,
  roughness: 0.2,
});

/** Signature Exploded Works glowing orange cutaway rim */
export const MAT_CUTAWAY_RIM = new THREE.MeshStandardMaterial({
  color: '#ff851b',
  emissive: '#ff5e00',
  emissiveIntensity: 2.0,
  roughness: 0.22,
  metalness: 0.18,
  toneMapped: false,
});

export const MAT_CUTAWAY_INTERIOR_GLOW = new THREE.MeshStandardMaterial({
  color: '#4a3219',
  emissive: '#ff9d2e',
  emissiveIntensity: 0.42,
  roughness: 0.55,
  metalness: 0.25,
  side: THREE.DoubleSide,
});

export const MAT_CUTAWAY_SHELL_DOUBLE = new THREE.MeshStandardMaterial({
  color: '#d4dce7',
  metalness: 0.74,
  roughness: 0.26,
  envMapIntensity: 1.15,
  side: THREE.DoubleSide,
});

export const MAT_GLASS_PIPE = new THREE.MeshStandardMaterial({
  color: '#e0f2fe',
  transparent: true,
  opacity: 0.34,
  roughness: 0.1,
  metalness: 0.18,
  envMapIntensity: 1.35,
  depthWrite: false,
});

/** Translucent Blueprint Hologram Materials for Real-Model Build Ghost Preview */
export const MAT_GHOST_VALID = new THREE.MeshStandardMaterial({
  color: '#22c55e',
  emissive: '#10b981',
  emissiveIntensity: 0.55,
  transparent: true,
  opacity: 0.58,
  roughness: 0.25,
  metalness: 0.15,
  depthWrite: false,
  side: THREE.DoubleSide,
});

export const MAT_GHOST_INVALID = new THREE.MeshStandardMaterial({
  color: '#ef4444',
  emissive: '#dc2626',
  emissiveIntensity: 0.65,
  transparent: true,
  opacity: 0.55,
  roughness: 0.25,
  metalness: 0.15,
  depthWrite: false,
  side: THREE.DoubleSide,
});

/** Shared Pipe Port Highlight Materials */
export const MAT_PORT_ORIGIN = new THREE.MeshStandardMaterial({
  color: '#ffffff',
  emissive: '#ffae00',
  emissiveIntensity: 2.2,
  roughness: 0.15,
  toneMapped: false,
});

export const MAT_PORT_COMPATIBLE = new THREE.MeshStandardMaterial({
  color: '#00f59b',
  emissive: '#00e676',
  emissiveIntensity: 2.3,
  roughness: 0.15,
  toneMapped: false,
});

export const MAT_PORT_COMPATIBLE_BEAM = new THREE.MeshBasicMaterial({
  color: '#00f59b',
  transparent: true,
  opacity: 0.34,
  depthWrite: false,
  side: THREE.DoubleSide,
});

export const MAT_PORT_INCOMPATIBLE = new THREE.MeshStandardMaterial({
  color: '#64748b',
  transparent: true,
  opacity: 0.22,
  roughness: 0.8,
  depthWrite: false,
});

export const MAT_PREVIEW_PIPE = new THREE.MeshStandardMaterial({
  color: '#00f59b',
  emissive: '#00e676',
  emissiveIntensity: 1.6,
  transparent: true,
  opacity: 0.82,
  roughness: 0.2,
  toneMapped: false,
});

export const MAT_PIPE_STALLED = new THREE.MeshStandardMaterial({
  color: '#ef4444',
  emissive: '#b91c1c',
  emissiveIntensity: 0.9,
  roughness: 0.35,
});

/** Cached per-fluid materials so pipelines & tanks never recreate WebGL materials */
const fluidMatCache = new Map<string, THREE.MeshStandardMaterial>();

export function getFluidMaterial(fluid: FluidType, active = true): THREE.MeshStandardMaterial {
  const key = `${fluid}_${active ? '1' : '0'}`;
  let mat = fluidMatCache.get(key);
  if (!mat) {
    const meta = FLUID_META[fluid];
    mat = new THREE.MeshStandardMaterial({
      color: meta.color,
      emissive: meta.emissive,
      emissiveIntensity: active ? 0.62 : 0.22,
      roughness: 0.24,
      metalness: 0.22,
    });
    fluidMatCache.set(key, mat);
  }
  return mat;
}

export function updateStrataClipZ(worldZ: number): void {
  strataClipPlane.constant = worldZ;
}

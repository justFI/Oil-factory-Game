import * as THREE from 'three';

/** Shared Z-axis clipping plane for the subsurface geological cutaway slider */
export const strataClipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 22.5);

export const MAT_STEEL = new THREE.MeshStandardMaterial({
  color: '#d4dae2',
  metalness: 0.72,
  roughness: 0.28,
});

export const MAT_DARK_STEEL = new THREE.MeshStandardMaterial({
  color: '#2d3542',
  metalness: 0.65,
  roughness: 0.4,
});

export const MAT_CHARCOAL = new THREE.MeshStandardMaterial({
  color: '#1e242d',
  metalness: 0.38,
  roughness: 0.55,
});

export const MAT_SAFETY_RED = new THREE.MeshStandardMaterial({
  color: '#d93829',
  metalness: 0.35,
  roughness: 0.35,
});

export const MAT_SAFETY_YELLOW = new THREE.MeshStandardMaterial({
  color: '#f5b700',
  metalness: 0.22,
  roughness: 0.38,
});

export const MAT_WHITE_PANEL = new THREE.MeshStandardMaterial({
  color: '#f1f5f9',
  metalness: 0.18,
  roughness: 0.42,
});

export const MAT_BLUE_BRAND = new THREE.MeshStandardMaterial({
  color: '#1d6fd6',
  metalness: 0.25,
  roughness: 0.35,
});

/** Signature Exploded Works glowing orange cutaway rim */
export const MAT_CUTAWAY_RIM = new THREE.MeshStandardMaterial({
  color: '#ff7b00',
  emissive: '#ff5e00',
  emissiveIntensity: 1.9,
  roughness: 0.25,
  metalness: 0.2,
});

export const MAT_CUTAWAY_INTERIOR_GLOW = new THREE.MeshStandardMaterial({
  color: '#3b2c1d',
  emissive: '#ffb84d',
  emissiveIntensity: 0.28,
  roughness: 0.6,
  metalness: 0.3,
  side: THREE.DoubleSide,
});

export const MAT_CUTAWAY_SHELL_DOUBLE = new THREE.MeshStandardMaterial({
  color: '#cfd7e3',
  metalness: 0.68,
  roughness: 0.3,
  side: THREE.DoubleSide,
});

export const MAT_GLASS_PIPE = new THREE.MeshPhysicalMaterial({
  color: '#d8eefc',
  transparent: true,
  opacity: 0.38,
  roughness: 0.12,
  metalness: 0.05,
  depthWrite: false,
});

export function updateStrataClipZ(worldZ: number): void {
  strataClipPlane.constant = worldZ;
}

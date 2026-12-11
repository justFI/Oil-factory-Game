import * as THREE from 'three';
import { BUILDING_CATALOG, BUILDING_SPECS } from '../../sim/catalog';
import { BuildingInstance, FluidType } from '../../sim/types';
import {
  MAT_BLUE_BRAND,
  MAT_CHARCOAL,
  MAT_SAFETY_YELLOW,
  MAT_SKIN_TONE,
} from '../CutawayMaterials';

export const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

export interface FacilityVisual {
  group: THREE.Group;
  update?: (
    elapsed: number,
    delta: number,
    building: BuildingInstance,
    cameraPos?: THREE.Vector3
  ) => void;
  syncVisual?: (cutaway: boolean, building?: BuildingInstance) => void;
  dispose: () => void;
}

export interface MeshOpts {
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  noRaycast?: boolean;
}

const sharedGeometryCache = new Map<string, THREE.BufferGeometry>();

/** Returns a cached shared BufferGeometry keyed by its exact parameters */
export function getSharedGeo(
  key: string,
  factory: () => THREE.BufferGeometry
): THREE.BufferGeometry {
  let geo = sharedGeometryCache.get(key);
  if (!geo) {
    geo = factory();
    sharedGeometryCache.set(key, geo);
  }
  return geo;
}

export function boxGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  return getSharedGeo(`box:${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
}

export function cylGeo(
  rt: number,
  rb: number,
  h: number,
  radialSegs = 12,
  heightSegs = 1,
  openEnded = false,
  thetaStart = 0,
  thetaLen = Math.PI * 2
): THREE.BufferGeometry {
  const key = `cyl:${rt},${rb},${h},${radialSegs},${heightSegs},${openEnded ? 1 : 0},${thetaStart.toFixed(4)},${thetaLen.toFixed(4)}`;
  return getSharedGeo(
    key,
    () => new THREE.CylinderGeometry(rt, rb, h, radialSegs, heightSegs, openEnded, thetaStart, thetaLen)
  );
}

export function sphereGeo(
  r: number,
  wSegs = 14,
  hSegs = 12,
  phiStart = 0,
  phiLen = Math.PI * 2,
  thetaStart = 0,
  thetaLen = Math.PI
): THREE.BufferGeometry {
  const key = `sph:${r},${wSegs},${hSegs},${phiStart.toFixed(4)},${phiLen.toFixed(4)},${thetaStart.toFixed(4)},${thetaLen.toFixed(4)}`;
  return getSharedGeo(
    key,
    () => new THREE.SphereGeometry(r, wSegs, hSegs, phiStart, phiLen, thetaStart, thetaLen)
  );
}

export function coneGeo(r: number, h: number, segs = 12): THREE.BufferGeometry {
  return getSharedGeo(`cone:${r},${h},${segs}`, () => new THREE.ConeGeometry(r, h, segs));
}

export function torusGeo(
  r: number,
  tube: number,
  radSegs = 8,
  tubSegs = 22,
  arc = Math.PI * 2
): THREE.BufferGeometry {
  const key = `tor:${r},${tube},${radSegs},${tubSegs},${arc.toFixed(4)}`;
  return getSharedGeo(key, () => new THREE.TorusGeometry(r, tube, radSegs, tubSegs, arc));
}

export function ringGeo(
  inner: number,
  outer: number,
  thetaSegs = 24,
  phiSegs = 1,
  thetaStart = 0,
  thetaLen = Math.PI * 2
): THREE.BufferGeometry {
  const key = `ring:${inner},${outer},${thetaSegs},${phiSegs},${thetaStart.toFixed(4)},${thetaLen.toFixed(4)}`;
  return getSharedGeo(
    key,
    () => new THREE.RingGeometry(inner, outer, thetaSegs, phiSegs, thetaStart, thetaLen)
  );
}

export function planeGeo(w: number, h: number): THREE.BufferGeometry {
  return getSharedGeo(`plane:${w},${h}`, () => new THREE.PlaneGeometry(w, h));
}

export function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  opts?: MeshOpts
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  if (opts?.pos) mesh.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts?.rot) mesh.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts?.scale) mesh.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
  if (opts?.castShadow) mesh.castShadow = true;
  if (opts?.receiveShadow) mesh.receiveShadow = true;
  if (opts?.noRaycast) mesh.raycast = NOOP_RAYCAST;
  parent.add(mesh);
  return mesh;
}

export function disableRaycastRecursive(root: THREE.Object3D): void {
  root.traverse((obj) => {
    obj.raycast = NOOP_RAYCAST;
  });
}

export function getPrimaryFillRatio(b: BuildingInstance): { fluid?: FluidType; ratio: number } {
  const capMult = b.level >= 2 ? (b.specId ? BUILDING_SPECS[b.specId]?.capMult ?? 1.5 : 1.5) : 1;
  const cap = BUILDING_CATALOG[b.kind].tankCapacity * capMult;
  if (b.assignedFluid) {
    return { fluid: b.assignedFluid, ratio: (b.buffers[b.assignedFluid] ?? 0) / cap };
  }
  let bestF: FluidType | undefined;
  let bestAmt = 0;
  for (const key in b.buffers) {
    const f = key as FluidType;
    const amt = b.buffers[f] ?? 0;
    if (amt > bestAmt) {
      bestAmt = amt;
      bestF = f;
    }
  }
  return { fluid: bestF, ratio: bestAmt / cap };
}

/** Miniature blue-coverall & yellow-hardhat worker matching Exploded Works diorama scale */
export function createScaleWorker(
  position: [number, number, number],
  rotationY = 0
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(position[0], position[1], position[2]);
  group.rotation.y = rotationY;
  group.userData.lodDetail = true;

  // Boots
  addMesh(group, boxGeo(0.1, 0.18, 0.14), MAT_CHARCOAL, { pos: [-0.08, 0.09, 0] });
  addMesh(group, boxGeo(0.1, 0.18, 0.14), MAT_CHARCOAL, { pos: [0.08, 0.09, 0] });
  // Blue Coveralls Torso
  addMesh(group, boxGeo(0.3, 0.54, 0.18), MAT_BLUE_BRAND, { pos: [0, 0.44, 0], castShadow: true });
  // Head
  addMesh(group, sphereGeo(0.13, 12, 12), MAT_SKIN_TONE, { pos: [0, 0.82, 0], castShadow: true });
  // Yellow Hard Hat
  addMesh(
    group,
    sphereGeo(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    MAT_SAFETY_YELLOW,
    { pos: [0, 0.9, 0], castShadow: true }
  );
  addMesh(group, cylGeo(0.17, 0.17, 0.03, 12), MAT_SAFETY_YELLOW, { pos: [0, 0.88, 0.05] });

  return group;
}

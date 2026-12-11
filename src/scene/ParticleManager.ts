import * as THREE from 'three';
import { CELL_SIZE } from '../sim/catalog';
import { BuildingInstance, SimulationState } from '../sim/types';
import { getRotatedSize, gridToWorldX, gridToWorldZ } from '../sim/worldGen';
import { NOOP_RAYCAST } from './models/MeshHelpers';

interface ParticleSlot {
  active: boolean;
  age: number;
  ttl: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  baseScale: number;
  r: number;
  g: number;
  b: number;
}

const MAX_PARTICLES = 256;
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * #25 Object Pooling + #29 Particle System + #35 1-Draw-Call Instancing + #37 Low Overdraw:
 * Preallocates 256 particle slots rendered in a single opaque InstancedMesh draw call.
 */
export class ParticleManager {
  public readonly root = new THREE.Group();
  private readonly geo: THREE.IcosahedronGeometry;
  private readonly mat: THREE.MeshStandardMaterial;
  private readonly mesh: THREE.InstancedMesh;
  private readonly slots: ParticleSlot[] = [];
  private readonly emitterAccum = new Map<string, number>();
  private rngState = 1337;
  public activeCount = 0;

  constructor() {
    this.geo = new THREE.IcosahedronGeometry(1, 0);
    // Opaque faceted micro-puffs avoid transparent overdraw spikes (#37)
    this.mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.72,
      metalness: 0.05,
      emissive: '#332211',
      emissiveIntensity: 0.25,
    });

    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, MAX_PARTICLES);
    this.mesh.frustumCulled = false;
    this.mesh.raycast = NOOP_RAYCAST;
    this.mesh.count = 0;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.slots.push({
        active: false,
        age: 0,
        ttl: 1,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        drag: 0,
        baseScale: 0.1,
        r: 1,
        g: 1,
        b: 1,
      });
      this.mesh.setColorAt(i, _color.set('#ffffff'));
    }
    this.root.add(this.mesh);
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  private spawn(opts: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    ttl: number;
    baseScale: number;
    gravity?: number;
    drag?: number;
    hex: string;
  }): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const s = this.slots[i];
      if (!s.active) {
        s.active = true;
        s.age = 0;
        s.ttl = opts.ttl;
        s.x = opts.x;
        s.y = opts.y;
        s.z = opts.z;
        s.vx = opts.vx;
        s.vy = opts.vy;
        s.vz = opts.vz;
        s.gravity = opts.gravity ?? 0;
        s.drag = opts.drag ?? 0.8;
        s.baseScale = opts.baseScale;
        _color.set(opts.hex);
        s.r = _color.r;
        s.g = _color.g;
        s.b = _color.b;
        return;
      }
    }
  }

  public emitBuildDust(wx: number, wz: number, radius = 2.2): void {
    const count = 14;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (this.rand() - 0.5) * 0.4;
      const r = radius * (0.6 + this.rand() * 0.45);
      const spd = 1.4 + this.rand() * 1.6;
      this.spawn({
        x: wx + Math.cos(ang) * r,
        y: 0.25 + this.rand() * 0.25,
        z: wz + Math.sin(ang) * r,
        vx: Math.cos(ang) * spd,
        vy: 1.0 + this.rand() * 1.3,
        vz: Math.sin(ang) * spd,
        ttl: 0.55 + this.rand() * 0.35,
        baseScale: 0.16 + this.rand() * 0.12,
        gravity: -2.2,
        drag: 2.2,
        hex: this.rand() > 0.35 ? '#cbd5e1' : '#e2e8f0',
      });
    }
  }

  public emitSeismicBurst(wx: number, wz: number): void {
    // Tight radial ground-thumper dust ring + crisp micro-sparks (no chunky confetti!)
    const ringCount = 12;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2 + (this.rand() - 0.5) * 0.2;
      const spd = 2.6 + this.rand() * 1.4;
      this.spawn({
        x: wx + Math.cos(ang) * 0.35,
        y: 0.14,
        z: wz + Math.sin(ang) * 0.35,
        vx: Math.cos(ang) * spd,
        vy: 0.65 + this.rand() * 0.55,
        vz: Math.sin(ang) * spd,
        ttl: 0.36 + this.rand() * 0.18,
        baseScale: 0.09 + this.rand() * 0.05,
        gravity: -2.4,
        drag: 3.4,
        hex: this.rand() > 0.35 ? '#bae6fd' : '#e2e8f0',
      });
    }
    for (let i = 0; i < 6; i++) {
      const ang = this.rand() * Math.PI * 2;
      const spd = 0.6 + this.rand() * 1.2;
      this.spawn({
        x: wx + (this.rand() - 0.5) * 0.25,
        y: 0.2,
        z: wz + (this.rand() - 0.5) * 0.25,
        vx: Math.cos(ang) * spd,
        vy: 3.2 + this.rand() * 1.8,
        vz: Math.sin(ang) * spd,
        ttl: 0.42 + this.rand() * 0.2,
        baseScale: 0.065 + this.rand() * 0.035,
        gravity: -5.5,
        drag: 1.8,
        hex: '#38bdf8',
      });
    }
  }

  private getBuildingCenter(b: BuildingInstance): { wx: number; wz: number } {
    const size = getRotatedSize(b.kind, b.rotation);
    return {
      wx: gridToWorldX(b.gx) + ((size.w - 1) * CELL_SIZE) / 2,
      wz: gridToWorldZ(b.gz) + ((size.d - 1) * CELL_SIZE) / 2,
    };
  }

  public update(dt: number, sim: SimulationState): void {
    // 1. Time-budgeted industrial emitters (independent of frame rate!)
    for (let i = 0; i < sim.buildings.length; i++) {
      const b = sim.buildings[i];
      if (b.efficiency < 0.06) continue;

      if (b.kind === 'flare_stack') {
        const rate = 4 + b.efficiency * 11; // particles/sec
        const acc = (this.emitterAccum.get(b.id) ?? 0) + rate * dt;
        const count = Math.floor(acc);
        this.emitterAccum.set(b.id, acc - count);
        if (count > 0) {
          const { wx, wz } = this.getBuildingCenter(b);
          for (let k = 0; k < count; k++) {
            const isSpark = this.rand() > 0.52;
            this.spawn({
              x: wx + (this.rand() - 0.5) * 0.26,
              y: 7.45,
              z: wz + (this.rand() - 0.5) * 0.26,
              vx: (this.rand() - 0.5) * 0.9,
              vy: isSpark ? 2.4 + this.rand() * 1.6 : 1.5 + this.rand() * 1.1,
              vz: (this.rand() - 0.5) * 0.9,
              ttl: isSpark ? 0.55 + this.rand() * 0.35 : 1.15 + this.rand() * 0.55,
              baseScale: isSpark ? 0.08 + this.rand() * 0.05 : 0.2 + this.rand() * 0.14,
              gravity: isSpark ? -1.2 : 0.45,
              drag: 0.9,
              hex: isSpark ? (this.rand() > 0.5 ? '#ff9f1c' : '#fde047') : '#475569',
            });
          }
        }
      } else if (b.kind === 'distillation_tower' || b.kind === 'cat_cracker') {
        const rate = 2.2 + b.efficiency * 4.5;
        const acc = (this.emitterAccum.get(b.id) ?? 0) + rate * dt;
        const count = Math.floor(acc);
        this.emitterAccum.set(b.id, acc - count);
        if (count > 0) {
          const { wx, wz } = this.getBuildingCenter(b);
          const emitX = b.kind === 'distillation_tower' ? wx - 1.7 : wx + 1.2;
          const emitY = b.kind === 'distillation_tower' ? 3.55 : 5.95;
          const emitZ = b.kind === 'distillation_tower' ? wz + 0.65 : wz;
          for (let k = 0; k < count; k++) {
            this.spawn({
              x: emitX + (this.rand() - 0.5) * 0.22,
              y: emitY,
              z: emitZ + (this.rand() - 0.5) * 0.22,
              vx: (this.rand() - 0.5) * 0.45 + 0.25,
              vy: 1.1 + this.rand() * 0.9,
              vz: (this.rand() - 0.5) * 0.45,
              ttl: 1.0 + this.rand() * 0.6,
              baseScale: 0.15 + this.rand() * 0.1,
              gravity: 0.3,
              drag: 0.6,
              hex: '#e2e8f0',
            });
          }
        }
      }
    }

    // 2. Step active particles & pack matrices into InstancedMesh
    let drawIdx = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const s = this.slots[i];
      if (!s.active) continue;

      s.age += dt;
      if (s.age >= s.ttl) {
        s.active = false;
        continue;
      }

      const damp = Math.exp(-s.drag * dt);
      s.vx *= damp;
      s.vz *= damp;
      s.vy = (s.vy + s.gravity * dt) * damp;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;

      const frac = s.age / s.ttl;
      const env = frac < 0.2 ? frac / 0.2 : 1 - (frac - 0.2) / 0.8;
      const scale = Math.max(0.001, s.baseScale * env);

      _dummy.position.set(s.x, s.y, s.z);
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(drawIdx, _dummy.matrix);
      _color.setRGB(s.r, s.g, s.b);
      this.mesh.setColorAt(drawIdx, _color);
      drawIdx++;
    }

    this.activeCount = drawIdx;
    this.mesh.count = drawIdx;
    if (drawIdx > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.mesh.dispose();
    this.geo.dispose();
    this.mat.dispose();
    this.root.clear();
  }
}

import * as THREE from 'three';

/**
 * Frame-rate independent exponential damping factor (#15 Delta time):
 * Identical convergence regardless of 30fps, 60fps, or 144fps.
 */
export function expDampFactor(lambda: number, dt: number): number {
  if (dt <= 0 || lambda <= 0) return 0;
  return 1 - Math.exp(-lambda * dt);
}

/** #17 Easing functions */
export function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutBack(t: number, overshoot = 1.70158): number {
  const x = clamp01(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

export function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

/**
 * #19 Squash and stretch for facility placement / upgrade landing.
 * Volume-preserving XZ vs Y scale: briefly squashes on impact then settles via easeOutBack.
 */
export function computeSquashStretch(progress: number): { scaleXZ: number; scaleY: number } {
  const t = clamp01(progress);
  if (t >= 1) return { scaleXZ: 1, scaleY: 1 };

  if (t < 0.32) {
    // Initial drop-in pop from 0.25 -> 1.05 height
    const u = easeOutCubic(t / 0.32);
    const scaleY = 0.28 + 0.84 * u;
    const scaleXZ = 1 / Math.sqrt(Math.max(0.45, scaleY));
    return { scaleXZ, scaleY };
  }

  // Elastic squash-and-settle: 1.12 -> 0.88 -> 1.0
  const u = (t - 0.32) / 0.68;
  const damp = Math.exp(-5.2 * u);
  const wave = Math.sin(u * Math.PI * 2.1) * 0.14 * damp;
  const scaleY = Math.max(0.75, 1 + wave);
  const scaleXZ = 1 / Math.sqrt(scaleY);
  return { scaleXZ, scaleY };
}

/** Smooth 1D value noise for continuous trauma-driven camera shake */
export function smoothNoise1D(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const hash = (n: number) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return (s - Math.floor(s)) * 2 - 1;
  };
  return hash(i) * (1 - u) + hash(i + 1) * u;
}

/**
 * #18 Screen shake driven by trauma in [0, 1].
 * Uses trauma^2 * smooth 1D noise (not raw per-frame random jitter).
 */
export class CameraTraumaController {
  public trauma = 0;
  private readonly decayRate: number;
  private readonly maxOffsetPos: number;
  private readonly maxRollRad: number;

  constructor(decayRate = 1.55, maxOffsetPos = 0.55, maxRollRad = 0.012) {
    this.decayRate = decayRate;
    this.maxOffsetPos = maxOffsetPos;
    this.maxRollRad = maxRollRad;
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, Math.max(0, this.trauma + amount));
  }

  public clear(): void {
    this.trauma = 0;
  }

  public step(
    dt: number,
    elapsedSec: number
  ): { ox: number; oy: number; oz: number; roll: number } {
    if (this.trauma <= 0.0001) {
      this.trauma = 0;
      return { ox: 0, oy: 0, oz: 0, roll: 0 };
    }
    const shake = this.trauma * this.trauma;
    const t = elapsedSec * 19.0;
    const ox = this.maxOffsetPos * shake * smoothNoise1D(t + 1.3);
    const oy = this.maxOffsetPos * shake * smoothNoise1D(t + 17.7);
    const oz = this.maxOffsetPos * 0.5 * shake * smoothNoise1D(t + 43.1);
    const roll = this.maxRollRad * shake * smoothNoise1D(t + 71.9);

    this.trauma = Math.max(0, this.trauma - this.decayRate * dt);
    return { ox, oy, oz, roll };
  }
}

const _targetQuat = new THREE.Quaternion();
const _yAxis = new THREE.Vector3(0, 1, 0);

/**
 * #07 Quaternions: shortest-arc yaw interpolation via slerp with dot-product sign check.
 */
export function slerpYawShortest(
  current: THREE.Quaternion,
  targetYawRad: number,
  lambda: number,
  dt: number
): THREE.Quaternion {
  _targetQuat.setFromAxisAngle(_yAxis, targetYawRad);
  if (current.dot(_targetQuat) < 0) {
    _targetQuat.set(-_targetQuat.x, -_targetQuat.y, -_targetQuat.z, -_targetQuat.w);
  }
  const alpha = expDampFactor(lambda, dt);
  current.slerp(_targetQuat, alpha);
  return current;
}

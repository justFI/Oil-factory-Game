import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CameraTraumaController,
  computeSquashStretch,
  easeInOutQuad,
  easeOutBack,
  easeOutCubic,
  expDampFactor,
  slerpYawShortest,
} from '../src/scene/MathAndFeel';

describe('MathAndFeel — GameDev CheatSheet invariants', () => {
  it('#15 expDampFactor is frame-rate independent (1x dt vs 2x dt/2)', () => {
    const lambda = 12;
    const dt = 1 / 30;

    // Single 30fps step
    let v30 = 0;
    v30 += (100 - v30) * expDampFactor(lambda, dt);

    // Two 60fps steps
    let v60 = 0;
    v60 += (100 - v60) * expDampFactor(lambda, dt / 2);
    v60 += (100 - v60) * expDampFactor(lambda, dt / 2);

    expect(Math.abs(v30 - v60)).toBeLessThan(1e-9);
  });

  it('#17 & #19 easing curves and volume-preserving squash & stretch behave within bounds', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);

    expect(easeInOutQuad(0)).toBe(0);
    expect(easeInOutQuad(0.5)).toBe(0.5);
    expect(easeInOutQuad(1)).toBe(1);

    // easeOutBack slightly overshoots 1 around t=0.7 then settles to 1
    expect(easeOutBack(0.75)).toBeGreaterThan(1.0);
    expect(easeOutBack(1)).toBeCloseTo(1.0, 5);

    // Squash & stretch preserves approximate XZ^2 * Y volume and settles cleanly to (1, 1)
    const mid = computeSquashStretch(0.45);
    expect(mid.scaleXZ * mid.scaleXZ * mid.scaleY).toBeCloseTo(1.0, 5);
    const end = computeSquashStretch(1.0);
    expect(end.scaleXZ).toBe(1);
    expect(end.scaleY).toBe(1);
  });

  it('#18 CameraTraumaController uses trauma^2 nonlinear falloff and decays to zero', () => {
    const ctrl = new CameraTraumaController(2.0, 1.0, 0.02);
    ctrl.addTrauma(0.5);
    expect(ctrl.trauma).toBe(0.5);

    // Step until fully decayed
    for (let i = 0; i < 30; i++) {
      ctrl.step(0.05, i * 0.05);
    }
    expect(ctrl.trauma).toBe(0);
    const resting = ctrl.step(0.016, 2.0);
    expect(resting).toEqual({ ox: 0, oy: 0, oz: 0, roll: 0 });
  });

  it('#07 slerpYawShortest takes the short arc across +-PI boundary', () => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * 0.95);
    // Target is -0.95 * PI (only 0.1 * PI away across the +-PI seam!)
    const targetYaw = -Math.PI * 0.95;
    slerpYawShortest(q, targetYaw, 20, 0.05);

    const euler = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    // Should stay near +-PI, NOT swing through 0!
    expect(Math.abs(euler.y)).toBeGreaterThan(2.8);
  });
});

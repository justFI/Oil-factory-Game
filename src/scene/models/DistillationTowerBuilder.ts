import * as THREE from 'three';
import {
  MAT_BLUE_ACCENT,
  MAT_CHARCOAL,
  MAT_CHROME,
  MAT_CONCRETE_PAD,
  MAT_COPPER,
  MAT_CUTAWAY_INTERIOR_GLOW,
  MAT_CUTAWAY_RIM,
  MAT_CUTAWAY_SHELL_DOUBLE,
  MAT_DARK_STEEL,
  MAT_SAFETY_RED,
  MAT_SAFETY_YELLOW,
  MAT_STEEL,
} from '../CutawayMaterials';
import {
  addMesh,
  boxGeo,
  createScaleWorker,
  cylGeo,
  FacilityVisual,
  NOOP_RAYCAST,
  planeGeo,
  ringGeo,
  sphereGeo,
  torusGeo,
} from './MeshHelpers';

const TRAY_DEFS = [
  { color: '#6b2714', emissive: '#ff4d00' }, // Bottom: Heavy residual ~350°C
  { color: '#a84414', emissive: '#ff6a00' },
  { color: '#db7316', emissive: '#ff8c1a' }, // Mid: Diesel
  { color: '#f5a60b', emissive: '#ffb81c' }, // Upper-mid: Gasoline
  { color: '#fcc638', emissive: '#ffd24d' },
  { color: '#7dd3fc', emissive: '#38bdf8' }, // Top: LPG vapors
];

const TRAY_MATS = TRAY_DEFS.map(
  (t) =>
    new THREE.MeshStandardMaterial({
      color: t.color,
      emissive: t.emissive,
      emissiveIntensity: 0.95,
      metalness: 0.38,
      roughness: 0.28,
    })
);

const MAT_FURNACE_GLOW = new THREE.MeshStandardMaterial({
  color: '#ff6600',
  emissive: '#ff4800',
  emissiveIntensity: 1.8,
  toneMapped: false,
});

const MAT_BUBBLE = new THREE.MeshStandardMaterial({
  color: '#ffe082',
  emissive: '#ffb300',
  emissiveIntensity: 1.35,
  transparent: true,
  opacity: 0.85,
  toneMapped: false,
});

const BUBBLE_SEEDS = Array.from({ length: 24 }, (_, i) => ({
  angle: (i * 2.3999) % (Math.PI * 2),
  radius: 0.24 + ((i * 17) % 10) * 0.068,
  offset: (i * 0.37) % 1,
}));

const _dummy = new THREE.Object3D();

export function createDistillationTowerVisual(cutaway: boolean, isGhost = false): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // Heavy Beveled Foundation Slab with Anchor Pedestals
  addMesh(group, boxGeo(5.5, 0.36, 5.5), MAT_CONCRETE_PAD, {
    pos: [0, 0.18, 0],
    receiveShadow: true,
    castShadow: shadow,
  });
  addMesh(group, boxGeo(5.2, 0.06, 5.2), MAT_DARK_STEEL, { pos: [0, 0.38, 0] });

  // Industrial Preheater Furnace Box beside the Tower
  const furnace = new THREE.Group();
  furnace.position.set(-1.78, 0.36, 0.72);
  group.add(furnace);
  addMesh(furnace, boxGeo(1.42, 1.56, 1.65), MAT_DARK_STEEL, {
    pos: [0, 0.78, 0],
    castShadow: shadow,
  });
  for (const rz of [-0.5, 0, 0.5]) {
    addMesh(furnace, boxGeo(1.48, 1.58, 0.08), MAT_CHARCOAL, { pos: [0, 0.78, rz] });
  }
  addMesh(furnace, planeGeo(0.74, 0.52), MAT_FURNACE_GLOW, { pos: [0, 0.75, 0.84] });
  addMesh(furnace, boxGeo(0.84, 0.62, 0.02), MAT_SAFETY_RED, { pos: [0, 0.75, 0.835] });
  addMesh(furnace, cylGeo(0.18, 0.28, 1.7, 14), MAT_STEEL, {
    pos: [0, 2.35, -0.1],
    castShadow: shadow,
  });
  addMesh(furnace, cylGeo(0.195, 0.21, 0.22, 14), MAT_SAFETY_RED, { pos: [0, 2.95, -0.1] });
  addMesh(furnace, cylGeo(0.14, 0.14, 1.65, 10), MAT_COPPER, {
    pos: [1.05, 0.85, -0.55],
    rot: [0, 0.45, Math.PI / 2],
  });

  // Side Heat Exchanger Drum (Shell-and-Tube)
  const hx = new THREE.Group();
  hx.position.set(-1.55, 0.95, -1.55);
  group.add(hx);
  addMesh(hx, cylGeo(0.42, 0.42, 1.75, 16), MAT_STEEL, {
    rot: [0, 0, Math.PI / 2],
    castShadow: shadow,
  });
  addMesh(hx, sphereGeo(0.42, 14, 10), MAT_BLUE_ACCENT, { pos: [-0.88, 0, 0] });
  addMesh(hx, sphereGeo(0.42, 14, 10), MAT_DARK_STEEL, { pos: [0.88, 0, 0] });
  addMesh(hx, boxGeo(0.16, 0.42, 0.7), MAT_DARK_STEEL, { pos: [-0.55, -0.4, 0] });
  addMesh(hx, boxGeo(0.16, 0.42, 0.7), MAT_DARK_STEEL, { pos: [0.55, -0.4, 0] });

  // Main 12-Story Fractional Distillation Column
  const col = new THREE.Group();
  col.position.set(0.52, 0, -0.12);
  group.add(col);

  addMesh(col, cylGeo(1.28, 1.38, 0.56, 24), MAT_DARK_STEEL, {
    pos: [0, 0.62, 0],
    castShadow: shadow,
  });

  // 120° cutaway opening centered cleanly on local +Z (theta in [-PI/3, +PI/3])
  const shellThetaStart = Math.PI / 3;
  const shellThetaLen = (Math.PI * 4) / 3;
  const rimEdgeX = Math.sin(shellThetaStart) * 1.22;
  const rimEdgeZ = Math.cos(shellThetaStart) * 1.22;

  // Solid shell & rings group vs Cutaway shell & interior group
  const solidOnlyGroup = new THREE.Group();
  const cutawayOnlyGroup = new THREE.Group();
  col.add(solidOnlyGroup);
  col.add(cutawayOnlyGroup);

  // Solid shell
  addMesh(solidOnlyGroup, cylGeo(1.22, 1.22, 9.1, 28, 1, false, 0, Math.PI * 2), MAT_STEEL, {
    pos: [0, 4.95, 0],
    castShadow: shadow,
    receiveShadow: true,
  });
  for (const fy of [1.8, 3.8, 5.8, 7.8]) {
    addMesh(solidOnlyGroup, torusGeo(1.25, 0.045, 8, 28, Math.PI * 2), MAT_DARK_STEEL, {
      pos: [0, fy, 0],
      rot: [Math.PI / 2, 0, 0],
    });
  }
  for (const y of [2.5, 5.3, 8.0]) {
    addMesh(solidOnlyGroup, ringGeo(1.24, 1.68, 24, 1, 0, Math.PI * 2), MAT_DARK_STEEL, {
      pos: [0, y, 0],
      rot: [-Math.PI / 2, 0, 0],
    });
    addMesh(solidOnlyGroup, torusGeo(1.65, 0.028, 6, 24, Math.PI * 2), MAT_SAFETY_YELLOW, {
      pos: [0, y + 0.34, 0],
      rot: [Math.PI / 2, 0, 0],
    });
  }

  // Camera-facing cutaway shell pivot (keeps cutaway open toward viewer at every camera angle!)
  const cutawayShellPivot = new THREE.Group();
  cutawayOnlyGroup.add(cutawayShellPivot);

  addMesh(
    cutawayShellPivot,
    cylGeo(1.22, 1.22, 9.1, 28, 1, true, shellThetaStart, shellThetaLen),
    MAT_CUTAWAY_SHELL_DOUBLE,
    {
      pos: [0, 4.95, 0],
      castShadow: shadow,
      receiveShadow: true,
    }
  );
  // Flanges & handrails aligned strictly to the 240° back shell (never crossing the cutaway opening!)
  for (const fy of [1.8, 3.8, 5.8, 7.8]) {
    addMesh(cutawayShellPivot, torusGeo(1.25, 0.045, 8, 28, shellThetaLen), MAT_DARK_STEEL, {
      pos: [0, fy, 0],
      rot: [Math.PI / 2, (-5 * Math.PI) / 6, 0],
    });
  }
  for (const y of [2.5, 5.3, 8.0]) {
    addMesh(
      cutawayShellPivot,
      ringGeo(1.24, 1.68, 24, 1, -Math.PI / 6, shellThetaLen),
      MAT_DARK_STEEL,
      {
        pos: [0, y, 0],
        rot: [-Math.PI / 2, 0, 0],
      }
    );
    addMesh(cutawayShellPivot, torusGeo(1.65, 0.028, 6, 24, shellThetaLen), MAT_SAFETY_YELLOW, {
      pos: [0, y + 0.34, 0],
      rot: [Math.PI / 2, (-5 * Math.PI) / 6, 0],
    });
  }

  // Glowing Orange Cutaway Vertical Edge Strips & Top/Bottom Opening Arcs
  addMesh(cutawayShellPivot, boxGeo(0.075, 9.1, 0.075), MAT_CUTAWAY_RIM, {
    pos: [rimEdgeX, 4.95, rimEdgeZ],
  });
  addMesh(cutawayShellPivot, boxGeo(0.075, 9.1, 0.075), MAT_CUTAWAY_RIM, {
    pos: [-rimEdgeX, 4.95, rimEdgeZ],
  });
  addMesh(cutawayShellPivot, torusGeo(1.21, 0.05, 8, 24, (Math.PI * 2) / 3), MAT_CUTAWAY_RIM, {
    pos: [0, 9.48, 0],
    rot: [Math.PI / 2, -Math.PI / 6, 0],
  });
  addMesh(cutawayShellPivot, torusGeo(1.21, 0.05, 8, 24, (Math.PI * 2) / 3), MAT_CUTAWAY_RIM, {
    pos: [0, 0.42, 0],
    rot: [Math.PI / 2, -Math.PI / 6, 0],
  });

  // Warm Interior Backplate
  addMesh(
    cutawayShellPivot,
    cylGeo(1.12, 1.12, 8.8, 20, 1, true, shellThetaStart, shellThetaLen),
    MAT_CUTAWAY_INTERIOR_GLOW,
    { pos: [0, 4.95, 0] }
  );

  // 6 Stacked Bubble-Cap Perforated Trays
  TRAY_MATS.forEach((trayMat, i) => {
    const ty = 1.45 + i * 1.3;
    const trayGroup = new THREE.Group();
    trayGroup.position.set(0, ty, 0);
    cutawayOnlyGroup.add(trayGroup);
    addMesh(trayGroup, cylGeo(1.08, 1.08, 0.14, 20), trayMat);
    for (const cx of [-0.45, 0, 0.45]) {
      addMesh(trayGroup, cylGeo(0.1, 0.12, 0.15, 8), MAT_COPPER, { pos: [cx, 0.12, 0.25] });
    }
  });

  // Rising Vapor Bubbles (InstancedMesh)
  let bubblesMesh: THREE.InstancedMesh | null = null;
  if (!isGhost) {
    bubblesMesh = new THREE.InstancedMesh(sphereGeo(1, 7, 7), MAT_BUBBLE, BUBBLE_SEEDS.length);
    bubblesMesh.raycast = NOOP_RAYCAST;
    cutawayOnlyGroup.add(bubblesMesh);
  }

  // Top Hemispherical Dome Cap & Overhead Vapor Condenser Elbow
  addMesh(col, sphereGeo(1.22, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), MAT_CHROME, {
    pos: [0, 9.5, 0],
    castShadow: shadow,
  });
  addMesh(col, cylGeo(0.24, 0.28, 0.65, 12), MAT_STEEL, { pos: [0, 10.72, 0] });
  addMesh(col, cylGeo(0.2, 0.2, 1.2, 12), MAT_STEEL, {
    pos: [0.55, 10.95, 0],
    rot: [0, 0, Math.PI / 2],
  });
  addMesh(col, cylGeo(0.14, 0.14, 10.1, 10), MAT_STEEL, { pos: [1.38, 5.8, -0.3] });

  // Vertical Caged Service Ladder along Right-Rear
  addMesh(col, boxGeo(0.05, 8.8, 0.05), MAT_SAFETY_YELLOW, { pos: [1.55, 4.8, 0.22] });
  addMesh(col, boxGeo(0.05, 8.8, 0.05), MAT_SAFETY_YELLOW, { pos: [1.55, 4.8, -0.05] });

  if (!isGhost) {
    group.add(createScaleWorker([1.95, 0.36, 2.0], -0.4));
  }

  const _colWorld = new THREE.Vector3();
  let isCutawayNow = cutaway;
  const syncVisual = (nextCutaway: boolean) => {
    isCutawayNow = nextCutaway;
    solidOnlyGroup.visible = !nextCutaway;
    cutawayOnlyGroup.visible = nextCutaway;
  };
  syncVisual(cutaway);

  return {
    group,
    syncVisual,
    update: isGhost
      ? undefined
      : (elapsed, _delta, building, cameraPos) => {
          if (!isCutawayNow) return;
          if (cameraPos) {
            col.getWorldPosition(_colWorld);
            const worldYaw = Math.atan2(cameraPos.x - _colWorld.x, cameraPos.z - _colWorld.z);
            cutawayShellPivot.rotation.y = worldYaw + building.rotation * (Math.PI / 2);
          }
          if (!bubblesMesh) return;
          const t = elapsed * (0.28 + building.efficiency * 0.95);
          for (let i = 0; i < BUBBLE_SEEDS.length; i++) {
            const seed = BUBBLE_SEEDS[i];
            const h = ((t + seed.offset) % 1) * 7.6 + 1.0;
            _dummy.position.set(
              Math.cos(seed.angle) * seed.radius,
              h,
              Math.sin(seed.angle) * seed.radius
            );
            const s = building.efficiency > 0.05 ? 0.085 + Math.sin(t * 4 + i) * 0.025 : 0.03;
            _dummy.scale.setScalar(s);
            _dummy.updateMatrix();
            bubblesMesh.setMatrixAt(i, _dummy.matrix);
          }
          bubblesMesh.instanceMatrix.needsUpdate = true;
        },
    dispose: () => {
      bubblesMesh?.dispose();
    },
  };
}

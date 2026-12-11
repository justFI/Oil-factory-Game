import * as THREE from 'three';
import { BuildingInstance } from '../../sim/types';
import {
  getFluidMaterial,
  MAT_BLUE_BRAND,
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
  MAT_SULFUR_CRYSTAL,
  MAT_WHITE_PANEL,
} from '../CutawayMaterials';
import {
  addMesh,
  boxGeo,
  coneGeo,
  cylGeo,
  FacilityVisual,
  getPrimaryFillRatio,
  sphereGeo,
  torusGeo,
} from './MeshHelpers';

const MAT_CATALYST_BED = new THREE.MeshStandardMaterial({
  color: '#ff6600',
  emissive: '#ff4200',
  emissiveIntensity: 1.5,
  roughness: 0.35,
  toneMapped: false,
});

const MAT_CLEAN_RING = new THREE.MeshStandardMaterial({
  color: '#ffe04d',
  emissive: '#ffd000',
  emissiveIntensity: 1.3,
  toneMapped: false,
});

const MAT_FLAME_OUTER = new THREE.MeshStandardMaterial({
  color: '#ff8800',
  emissive: '#ff4500',
  emissiveIntensity: 2.3,
  transparent: true,
  opacity: 0.88,
  toneMapped: false,
});

const MAT_FLAME_CORE = new THREE.MeshStandardMaterial({
  color: '#fff6b0',
  emissive: '#ffd040',
  emissiveIntensity: 2.8,
  transparent: true,
  opacity: 0.95,
  toneMapped: false,
});

export function createStorageTankVisual(
  cutaway: boolean,
  building?: BuildingInstance,
  isGhost = false
): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // Concrete Containment Bund Pad + Low Perimeter Safety Wall
  addMesh(group, boxGeo(3.6, 0.2, 3.6), MAT_CONCRETE_PAD, {
    pos: [0, 0.1, 0],
    receiveShadow: true,
    castShadow: shadow,
  });
  addMesh(group, boxGeo(3.6, 0.2, 0.14), MAT_CONCRETE_PAD, { pos: [0, 0.26, -1.72] });
  addMesh(group, boxGeo(3.6, 0.2, 0.14), MAT_CONCRETE_PAD, { pos: [0, 0.26, 1.72] });
  addMesh(group, boxGeo(0.14, 0.2, 3.3), MAT_CONCRETE_PAD, { pos: [-1.72, 0.26, 0] });
  addMesh(group, boxGeo(0.14, 0.2, 3.3), MAT_CONCRETE_PAD, { pos: [1.72, 0.26, 0] });

  // External Access Stairway on Back-Left
  addMesh(group, boxGeo(0.24, 2.5, 0.12), MAT_DARK_STEEL, {
    pos: [-1.46, 1.4, -0.55],
    rot: [0.42, 0, 0],
  });

  const solidOnlyGroup = new THREE.Group();
  const cutawayOnlyGroup = new THREE.Group();
  group.add(solidOnlyGroup);
  group.add(cutawayOnlyGroup);

  const shellThetaStart = Math.PI / 3;
  const shellThetaLen = (Math.PI * 4) / 3;
  const tankEdgeX = Math.sin(shellThetaStart) * 1.4;
  const tankEdgeZ = Math.cos(shellThetaStart) * 1.4;

  // Solid tank shell + wind girders + handrail + roof
  addMesh(solidOnlyGroup, cylGeo(1.4, 1.4, 2.42, 26, 1, false, 0, Math.PI * 2), MAT_WHITE_PANEL, {
    pos: [0, 1.42, 0],
    castShadow: shadow,
    receiveShadow: true,
  });
  for (const ry of [0.7, 1.55, 2.58]) {
    addMesh(solidOnlyGroup, torusGeo(1.42, 0.035, 6, 26, Math.PI * 2), MAT_DARK_STEEL, {
      pos: [0, ry, 0],
      rot: [Math.PI / 2, 0, 0],
    });
  }
  addMesh(solidOnlyGroup, torusGeo(1.36, 0.025, 6, 26, Math.PI * 2), MAT_SAFETY_YELLOW, {
    pos: [0, 2.84, 0],
    rot: [Math.PI / 2, 0, 0],
  });
  addMesh(solidOnlyGroup, cylGeo(1.4, 1.4, 0.08, 24), MAT_STEEL, {
    pos: [0, 2.65, 0],
    castShadow: shadow,
  });
  addMesh(solidOnlyGroup, cylGeo(0.16, 0.2, 0.26, 10), MAT_SAFETY_RED, { pos: [0, 2.82, 0] });

  // Camera-facing cutaway shell pivot
  const shellPivot = new THREE.Group();
  cutawayOnlyGroup.add(shellPivot);
  addMesh(
    shellPivot,
    cylGeo(1.4, 1.4, 2.42, 26, 1, true, shellThetaStart, shellThetaLen),
    MAT_CUTAWAY_SHELL_DOUBLE,
    {
      pos: [0, 1.42, 0],
      castShadow: shadow,
      receiveShadow: true,
    }
  );
  for (const ry of [0.7, 1.55, 2.58]) {
    addMesh(shellPivot, torusGeo(1.42, 0.035, 6, 26, shellThetaLen), MAT_DARK_STEEL, {
      pos: [0, ry, 0],
      rot: [Math.PI / 2, (-5 * Math.PI) / 6, 0],
    });
  }
  addMesh(shellPivot, torusGeo(1.36, 0.025, 6, 26, shellThetaLen), MAT_SAFETY_YELLOW, {
    pos: [0, 2.84, 0],
    rot: [Math.PI / 2, (-5 * Math.PI) / 6, 0],
  });
  addMesh(shellPivot, boxGeo(0.065, 2.42, 0.065), MAT_CUTAWAY_RIM, {
    pos: [tankEdgeX, 1.42, tankEdgeZ],
  });
  addMesh(shellPivot, boxGeo(0.065, 2.42, 0.065), MAT_CUTAWAY_RIM, {
    pos: [-tankEdgeX, 1.42, tankEdgeZ],
  });

  // Unit-height fluid cylinder scaled dynamically via scale.y (ZERO geometry rebuild!)
  const liquidMesh = addMesh(
    cutawayOnlyGroup,
    cylGeo(1.28, 1.28, 1, 22),
    getFluidMaterial('crude', true)
  );
  const pontoonDisc = addMesh(cutawayOnlyGroup, cylGeo(1.27, 1.27, 0.1, 22), MAT_CHROME);
  const pontoonRing = addMesh(cutawayOnlyGroup, torusGeo(1.22, 0.04, 6, 22), MAT_SAFETY_YELLOW, {
    rot: [Math.PI / 2, 0, 0],
  });

  const applyFluidState = (b?: BuildingInstance) => {
    const fill = b ? getPrimaryFillRatio(b) : { fluid: undefined, ratio: 0.65 };
    const activeFluid = fill.fluid ?? 'crude';
    const clampedFill = Math.max(0.08, Math.min(0.92, fill.ratio));
    const liquidHeight = 2.05 * clampedFill;
    liquidMesh.material = getFluidMaterial(activeFluid, true);
    liquidMesh.scale.y = liquidHeight;
    liquidMesh.position.y = 0.24 + liquidHeight / 2;
    pontoonDisc.position.y = 0.28 + liquidHeight;
    pontoonRing.position.y = 0.36 + liquidHeight;
  };

  const _tankWorld = new THREE.Vector3();
  const syncVisual = (isCutaway: boolean, b?: BuildingInstance) => {
    solidOnlyGroup.visible = !isCutaway;
    cutawayOnlyGroup.visible = isCutaway;
    if (!isGhost) applyFluidState(b);
  };
  syncVisual(cutaway, building);

  return {
    group,
    syncVisual,
    update: isGhost
      ? undefined
      : (_elapsed, _delta, b, cameraPos) => {
          if (cutawayOnlyGroup.visible) {
            applyFluidState(b);
            if (cameraPos) {
              group.getWorldPosition(_tankWorld);
              const worldYaw = Math.atan2(cameraPos.x - _tankWorld.x, cameraPos.z - _tankWorld.z);
              shellPivot.rotation.y = worldYaw + b.rotation * (Math.PI / 2);
            }
          }
        },
    dispose: () => {},
  };
}

export function createBoosterPumpVisual(cutaway: boolean, isGhost = false): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // Heavy Skid Pad
  addMesh(group, boxGeo(1.76, 0.2, 1.76), MAT_CONCRETE_PAD, {
    pos: [0, 0.1, 0],
    receiveShadow: true,
    castShadow: shadow,
  });
  addMesh(group, boxGeo(1.55, 0.1, 1.25), MAT_DARK_STEEL, { pos: [0, 0.24, 0] });

  // Finned Industrial Electric Motor (Right)
  const motor = new THREE.Group();
  motor.position.set(0.38, 0.68, 0);
  group.add(motor);
  addMesh(motor, cylGeo(0.36, 0.36, 0.78, 16), MAT_BLUE_BRAND, {
    rot: [0, 0, Math.PI / 2],
    castShadow: shadow,
  });
  for (const rx of [-0.24, -0.08, 0.08, 0.24]) {
    addMesh(motor, cylGeo(0.39, 0.39, 0.04, 16), MAT_DARK_STEEL, {
      pos: [rx, 0, 0],
      rot: [0, 0, Math.PI / 2],
    });
  }
  addMesh(motor, boxGeo(0.26, 0.16, 0.26), MAT_DARK_STEEL, { pos: [0, 0.42, 0] });

  // Drive Shaft Coupling
  addMesh(group, cylGeo(0.14, 0.14, 0.24, 12), MAT_CHROME, {
    pos: [-0.08, 0.68, 0],
    rot: [0, 0, Math.PI / 2],
  });

  // Centrifugal Volute Casing (Solid vs Cutaway)
  const casingSolid = addMesh(
    group,
    cylGeo(0.52, 0.52, 0.44, 18, 1, false, 0, Math.PI * 2),
    MAT_DARK_STEEL,
    {
      pos: [-0.36, 0.68, 0],
      rot: [0, 0, Math.PI / 2],
      castShadow: shadow,
    }
  );
  const casingCut = addMesh(
    group,
    cylGeo(0.52, 0.52, 0.44, 18, 1, true, 0, Math.PI * 1.32),
    MAT_CUTAWAY_SHELL_DOUBLE,
    {
      pos: [-0.36, 0.68, 0],
      rot: [0, 0, Math.PI / 2],
      castShadow: shadow,
    }
  );
  const cutRim = addMesh(group, torusGeo(0.5, 0.04, 8, 22), MAT_CUTAWAY_RIM, {
    pos: [-0.36, 0.68, 0.23],
  });

  // Top Discharge Flanged Nozzle & Pressure Gauge
  addMesh(group, cylGeo(0.14, 0.16, 0.36, 12), MAT_STEEL, { pos: [-0.36, 1.22, 0] });
  addMesh(group, cylGeo(0.14, 0.14, 0.06, 12), MAT_WHITE_PANEL, { pos: [-0.36, 1.46, 0] });

  // High-Speed Centrifugal Impeller
  const impeller = new THREE.Group();
  impeller.position.set(-0.36, 0.68, 0);
  group.add(impeller);
  addMesh(impeller, cylGeo(0.12, 0.12, 0.24, 10), MAT_CHROME, { rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    addMesh(impeller, boxGeo(0.78, 0.08, 0.18), MAT_SAFETY_YELLOW, {
      rot: [0, 0, (i * Math.PI) / 3],
    });
  }

  const syncVisual = (isCutaway: boolean) => {
    casingSolid.visible = !isCutaway;
    casingCut.visible = isCutaway;
    cutRim.visible = isCutaway;
  };
  syncVisual(cutaway);

  return {
    group,
    syncVisual,
    update: isGhost
      ? undefined
      : (_elapsed, delta, building) => {
          impeller.rotation.z += Math.min(delta, 0.05) * (1.2 + building.efficiency * 12);
        },
    dispose: () => {},
  };
}

export function createCatCrackerVisual(cutaway: boolean, isGhost = false): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // Concrete Slab
  addMesh(group, boxGeo(5.6, 0.28, 3.65), MAT_CONCRETE_PAD, {
    pos: [0, 0.14, 0],
    receiveShadow: true,
    castShadow: shadow,
  });

  // Industrial Structural Steel Frame
  const columns: Array<[number, number]> = [
    [-2.2, -1.35],
    [-2.2, 1.35],
    [0.05, -1.35],
    [0.05, 1.35],
    [2.3, -1.35],
    [2.3, 1.35],
  ];
  for (const [sx, sz] of columns) {
    addMesh(group, boxGeo(0.12, 4.2, 0.12), MAT_DARK_STEEL, { pos: [sx, 2.25, sz] });
  }
  addMesh(group, boxGeo(4.6, 0.1, 0.65), MAT_DARK_STEEL, { pos: [0.05, 3.2, -1.15] });
  addMesh(group, boxGeo(4.6, 0.05, 0.05), MAT_SAFETY_YELLOW, { pos: [0.05, 3.55, -1.45] });

  // Reactor Column (Left)
  const reactor = new THREE.Group();
  reactor.position.set(-1.15, 0, 0);
  group.add(reactor);

  addMesh(reactor, cylGeo(0.98, 1.08, 0.5, 22), MAT_DARK_STEEL, { pos: [0, 0.52, 0] });

  const shellThetaStart = Math.PI / 3;
  const shellThetaLen = (Math.PI * 4) / 3;
  const rxEdgeX = Math.sin(shellThetaStart) * 0.94;
  const rxEdgeZ = Math.cos(shellThetaStart) * 0.94;

  const reactorSolid = addMesh(
    reactor,
    cylGeo(0.94, 0.94, 4.7, 24, 1, false, 0, Math.PI * 2),
    MAT_STEEL,
    { pos: [0, 2.75, 0], castShadow: shadow }
  );

  const reactorCutGroup = new THREE.Group();
  reactor.add(reactorCutGroup);
  const reactorShellPivot = new THREE.Group();
  reactorCutGroup.add(reactorShellPivot);
  addMesh(
    reactorShellPivot,
    cylGeo(0.94, 0.94, 4.7, 24, 1, true, shellThetaStart, shellThetaLen),
    MAT_CUTAWAY_SHELL_DOUBLE,
    { pos: [0, 2.75, 0], castShadow: shadow }
  );
  addMesh(reactorShellPivot, boxGeo(0.065, 4.7, 0.065), MAT_CUTAWAY_RIM, {
    pos: [rxEdgeX, 2.75, rxEdgeZ],
  });
  addMesh(reactorShellPivot, boxGeo(0.065, 4.7, 0.065), MAT_CUTAWAY_RIM, {
    pos: [-rxEdgeX, 2.75, rxEdgeZ],
  });
  addMesh(
    reactorShellPivot,
    cylGeo(0.85, 0.85, 4.5, 18, 1, true, shellThetaStart, shellThetaLen),
    MAT_CUTAWAY_INTERIOR_GLOW,
    { pos: [0, 2.75, 0] }
  );
  const bedMesh = addMesh(reactorCutGroup, cylGeo(0.8, 0.8, 2.25, 18), MAT_CATALYST_BED, {
    pos: [0, 1.9, 0],
  });
  addMesh(reactorCutGroup, cylGeo(0.22, 0.14, 1.5, 12), MAT_CHROME, { pos: [0, 3.85, 0] });

  addMesh(reactor, sphereGeo(0.94, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), MAT_CHROME, {
    pos: [0, 5.1, 0],
    castShadow: shadow,
  });
  addMesh(reactor, cylGeo(0.24, 0.3, 0.6, 12), MAT_STEEL, { pos: [0, 6.2, 0] });

  // Regenerator Vessel (Right)
  const regen = new THREE.Group();
  regen.position.set(1.22, 0, 0);
  group.add(regen);
  addMesh(regen, cylGeo(1.0, 1.0, 3.7, 22), MAT_DARK_STEEL, {
    pos: [0, 2.15, 0],
    castShadow: shadow,
  });
  addMesh(regen, coneGeo(1.0, 0.95, 22), MAT_STEEL, { pos: [0, 4.05, 0], castShadow: shadow });
  addMesh(regen, cylGeo(0.22, 0.28, 1.55, 12), MAT_CHARCOAL, {
    pos: [0, 5.15, 0],
    castShadow: shadow,
  });
  addMesh(regen, cylGeo(0.235, 0.245, 0.22, 12), MAT_SAFETY_RED, { pos: [0, 5.65, 0] });

  // Upper & Diagonal Catalyst Standpipe Loop
  addMesh(group, cylGeo(0.24, 0.24, 2.45, 12), MAT_STEEL, {
    pos: [0.05, 3.85, 0],
    rot: [0, 0, Math.PI / 2],
    castShadow: shadow,
  });
  addMesh(group, cylGeo(0.18, 0.18, 2.55, 12), MAT_COPPER, {
    pos: [0.05, 1.9, 0.45],
    rot: [0, 0, 0.92],
    castShadow: shadow,
  });

  const _rxWorld = new THREE.Vector3();
  const syncVisual = (isCutaway: boolean) => {
    reactorSolid.visible = !isCutaway;
    reactorCutGroup.visible = isCutaway;
  };
  syncVisual(cutaway);

  return {
    group,
    syncVisual,
    update: isGhost
      ? undefined
      : (elapsed, _delta, building, cameraPos) => {
          if (reactorCutGroup.visible) {
            bedMesh.scale.y = 1 + Math.sin(elapsed * 6.5) * 0.08 * (0.3 + building.efficiency);
            if (cameraPos) {
              reactor.getWorldPosition(_rxWorld);
              const worldYaw = Math.atan2(cameraPos.x - _rxWorld.x, cameraPos.z - _rxWorld.z);
              reactorShellPivot.rotation.y = worldYaw + building.rotation * (Math.PI / 2);
            }
          }
        },
    dispose: () => {},
  };
}

export function createDesulfurizerVisual(cutaway: boolean, isGhost = false): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // Concrete Foundation
  addMesh(group, boxGeo(3.65, 0.24, 3.65), MAT_CONCRETE_PAD, {
    pos: [0, 0.12, 0],
    receiveShadow: true,
    castShadow: shadow,
  });

  // High-Pressure Hydrotreating Reactor Vessel (Left-Back)
  const vessel = new THREE.Group();
  vessel.position.set(-0.72, 0, -0.45);
  group.add(vessel);
  addMesh(vessel, cylGeo(0.72, 0.72, 3.35, 20), MAT_STEEL, {
    pos: [0, 1.92, 0],
    castShadow: shadow,
  });
  addMesh(vessel, sphereGeo(0.72, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), MAT_CHROME, {
    pos: [0, 3.6, 0],
    castShadow: shadow,
  });
  for (const by of [1.1, 2.1, 3.1]) {
    addMesh(vessel, torusGeo(0.74, 0.04, 6, 20), MAT_DARK_STEEL, {
      pos: [0, by, 0],
      rot: [Math.PI / 2, 0, 0],
    });
  }
  addMesh(vessel, torusGeo(0.76, 0.055, 8, 22), MAT_CLEAN_RING, {
    pos: [0, 2.75, 0],
    rot: [Math.PI / 2, 0, 0],
  });

  // Hydrogen Compressor Skid (Left-Front)
  const skid = new THREE.Group();
  skid.position.set(-0.85, 0.56, 0.95);
  group.add(skid);
  addMesh(skid, boxGeo(1.15, 0.65, 0.85), MAT_BLUE_BRAND, { castShadow: shadow });
  addMesh(skid, cylGeo(0.18, 0.18, 0.85, 12), MAT_CHROME, {
    pos: [0, 0.42, 0],
    rot: [0, 0, Math.PI / 2],
  });

  // Overhead Gas Transfer Arch Pipe
  addMesh(group, cylGeo(0.13, 0.13, 1.95, 10), MAT_COPPER, {
    pos: [0.12, 3.25, 0.05],
    rot: [0, -0.45, Math.PI / 2],
  });

  // Bright Yellow Sulfur Recovery Hopper
  const hopper = new THREE.Group();
  hopper.position.set(0.88, 0, 0.45);
  group.add(hopper);
  for (const [lx, lz] of [
    [-0.42, -0.42],
    [0.42, -0.42],
    [-0.42, 0.42],
    [0.42, 0.42],
  ]) {
    addMesh(hopper, boxGeo(0.1, 0.72, 0.1), MAT_DARK_STEEL, { pos: [lx, 0.45, lz] });
  }
  addMesh(hopper, cylGeo(0.76, 0.48, 1.85, 18), MAT_SAFETY_YELLOW, {
    pos: [0, 1.48, 0],
    castShadow: shadow,
  });
  addMesh(hopper, coneGeo(0.68, 0.48, 14), MAT_SULFUR_CRYSTAL, { pos: [0, 2.45, 0] });

  const hopperCutGroup = new THREE.Group();
  hopper.add(hopperCutGroup);
  addMesh(hopperCutGroup, boxGeo(0.88, 1.25, 0.08), MAT_CUTAWAY_RIM, { pos: [0, 1.48, 0.68] });
  addMesh(hopperCutGroup, boxGeo(0.74, 1.05, 0.05), MAT_SULFUR_CRYSTAL, { pos: [0, 1.4, 0.73] });

  const syncVisual = (isCutaway: boolean) => {
    hopperCutGroup.visible = isCutaway;
  };
  syncVisual(cutaway);

  return {
    group,
    syncVisual,
    dispose: () => {},
  };
}

export function createFlareStackVisual(isGhost = false): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // Concrete Base Pad & Knockout Drum
  addMesh(group, boxGeo(1.76, 0.2, 1.76), MAT_CONCRETE_PAD, {
    pos: [0, 0.1, 0],
    receiveShadow: true,
    castShadow: shadow,
  });
  addMesh(group, cylGeo(0.24, 0.24, 0.75, 12), MAT_DARK_STEEL, {
    pos: [-0.42, 0.5, 0.32],
    rot: [0, 0, Math.PI / 2],
  });

  // Central Steel Flare Riser Pipe
  addMesh(group, cylGeo(0.13, 0.24, 6.4, 12), MAT_CHARCOAL, {
    pos: [0, 3.3, 0],
    castShadow: shadow,
  });

  // Tapered 4-Leg Lattice Derrick Support Frame
  const legs: Array<[number, number, number, number]> = [
    [-0.45, -0.45, 0.06, -0.06],
    [0.45, -0.45, 0.06, 0.06],
    [-0.45, 0.45, -0.06, -0.06],
    [0.45, 0.45, -0.06, 0.06],
  ];
  for (const [x, z, rx, rz] of legs) {
    addMesh(group, cylGeo(0.032, 0.048, 5.2, 6), MAT_STEEL, {
      pos: [x * 0.65, 2.8, z * 0.65],
      rot: [rx, 0, rz],
    });
  }
  [1.5, 3.0, 4.5, 5.6].forEach((y, i) => {
    const r = 0.42 - i * 0.06;
    addMesh(group, torusGeo(r, 0.025, 6, 4), MAT_SAFETY_RED, {
      pos: [0, y, 0],
      rot: [Math.PI / 2, 0, 0],
    });
  });

  // Flare Tip Wind Shield
  addMesh(group, cylGeo(0.22, 0.16, 0.36, 12), MAT_STEEL, { pos: [0, 6.45, 0] });

  // Dual-Layer Animated Flame Plume
  const flameOuter = addMesh(group, coneGeo(0.38, 1.3, 12), MAT_FLAME_OUTER, {
    pos: [0, 6.95, 0],
  });
  const flameCore = addMesh(group, coneGeo(0.26, 0.95, 10), MAT_FLAME_CORE, {
    pos: [0, 6.82, 0],
  });

  return {
    group,
    update: isGhost
      ? undefined
      : (elapsed, _delta, building) => {
          const active = building.efficiency > 0.04;
          const f1 = active ? 0.9 + Math.sin(elapsed * 17) * 0.24 : 0.25;
          const f2 = active ? 0.85 + Math.cos(elapsed * 23) * 0.22 : 0.2;
          flameOuter.scale.set(f1, f1 * (active ? 1.55 : 0.48), f1);
          flameCore.scale.set(f2 * 0.62, f2 * (active ? 1.15 : 0.35), f2 * 0.62);
        },
    dispose: () => {},
  };
}

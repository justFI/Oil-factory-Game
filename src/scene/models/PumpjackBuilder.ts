import * as THREE from 'three';
import {
  MAT_CHARCOAL,
  MAT_CHROME,
  MAT_CONCRETE_PAD,
  MAT_CRUDE_DARK,
  MAT_CUTAWAY_RIM,
  MAT_DARK_STEEL,
  MAT_SAFETY_RED,
  MAT_SAFETY_YELLOW,
  MAT_STEEL,
} from '../CutawayMaterials';
import { addMesh, boxGeo, cylGeo, FacilityVisual, torusGeo } from './MeshHelpers';

export function createPumpjackVisual(cutaway: boolean, isGhost = false): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // Reinforced Concrete Well Pad & Steel Base Skid
  addMesh(group, boxGeo(3.5, 0.2, 2.8), MAT_CONCRETE_PAD, {
    pos: [0, 0.1, 0],
    receiveShadow: true,
    castShadow: shadow,
  });
  addMesh(group, boxGeo(2.5, 0.1, 1.15), MAT_DARK_STEEL, {
    pos: [0.25, 0.24, 0],
    castShadow: shadow,
  });

  // Perimeter Safety Bollards (Yellow)
  const bollardCoords: Array<[number, number]> = [
    [-1.55, -1.2],
    [-1.55, 1.2],
    [1.55, -1.2],
    [1.55, 1.2],
  ];
  for (const [bx, bz] of bollardCoords) {
    addMesh(group, cylGeo(0.05, 0.05, 0.48, 8), MAT_SAFETY_YELLOW, { pos: [bx, 0.44, bz] });
  }

  // Subsurface Cased Wellbore Reaching Reservoir
  let wellSolidAnnulus: THREE.Mesh | null = null;
  let wellCutAnnulus: THREE.Mesh | null = null;
  let wellSolidCasing: THREE.Mesh | null = null;
  let wellCutCasing: THREE.Mesh | null = null;
  let wellCutRim: THREE.Mesh | null = null;

  if (!isGhost) {
    const wellGroup = new THREE.Group();
    wellGroup.position.set(-1.12, -1.75, 0);
    group.add(wellGroup);

    wellSolidAnnulus = addMesh(
      wellGroup,
      cylGeo(0.3, 0.3, 3.55, 16, 1, true, 0, Math.PI * 2),
      MAT_CONCRETE_PAD
    );
    wellCutAnnulus = addMesh(
      wellGroup,
      cylGeo(0.3, 0.3, 3.55, 16, 1, true, 0.95, Math.PI * 1.32),
      MAT_CONCRETE_PAD
    );
    wellSolidCasing = addMesh(
      wellGroup,
      cylGeo(0.22, 0.22, 3.6, 16, 1, true, 0, Math.PI * 2),
      MAT_STEEL
    );
    wellCutCasing = addMesh(
      wellGroup,
      cylGeo(0.22, 0.22, 3.6, 16, 1, true, 0.95, Math.PI * 1.32),
      MAT_STEEL
    );
    wellCutRim = addMesh(wellGroup, boxGeo(0.045, 3.6, 0.045), MAT_CUTAWAY_RIM, {
      pos: [0.2, 0, 0.2],
    });
    // Glossy Dark Crude Column Inside Casing
    addMesh(wellGroup, cylGeo(0.13, 0.13, 3.5, 12), MAT_CRUDE_DARK);
  }

  // Reciprocating Chrome Polished Rod & Bridle
  const rodMesh = addMesh(group, cylGeo(0.04, 0.04, 1.35, 10), MAT_CHROME, {
    pos: [-1.12, 0.72, 0],
    castShadow: shadow,
  });

  // Detailed Wellhead Christmas Tree with Side Valves & Flange
  const treeGroup = new THREE.Group();
  treeGroup.position.set(-1.12, 0.2, 0);
  group.add(treeGroup);
  addMesh(treeGroup, cylGeo(0.16, 0.22, 0.44, 12), MAT_SAFETY_RED, {
    pos: [0, 0.22, 0],
    castShadow: shadow,
  });
  addMesh(treeGroup, cylGeo(0.24, 0.24, 0.07, 12), MAT_DARK_STEEL, { pos: [0, 0.44, 0] });
  addMesh(treeGroup, cylGeo(0.07, 0.07, 0.34, 10), MAT_SAFETY_RED, {
    pos: [0.2, 0.28, 0],
    rot: [0, 0, Math.PI / 2],
  });
  addMesh(treeGroup, torusGeo(0.1, 0.022, 8, 12), MAT_SAFETY_YELLOW, {
    pos: [0.36, 0.28, 0],
    rot: [0, Math.PI / 2, 0],
  });

  // Steel Lattice A-Frame Samson Post with Cross-Bracing
  const samson = new THREE.Group();
  samson.position.set(0.06, 0.28, 0);
  group.add(samson);
  addMesh(samson, boxGeo(0.15, 1.9, 0.14), MAT_DARK_STEEL, {
    pos: [-0.22, 0.9, -0.36],
    rot: [0.14, 0, -0.14],
    castShadow: shadow,
  });
  addMesh(samson, boxGeo(0.15, 1.9, 0.14), MAT_DARK_STEEL, {
    pos: [0.24, 0.9, -0.36],
    rot: [0.14, 0, 0.15],
    castShadow: shadow,
  });
  addMesh(samson, boxGeo(0.15, 1.9, 0.14), MAT_DARK_STEEL, {
    pos: [-0.22, 0.9, 0.36],
    rot: [-0.14, 0, -0.14],
    castShadow: shadow,
  });
  addMesh(samson, boxGeo(0.15, 1.9, 0.14), MAT_DARK_STEEL, {
    pos: [0.24, 0.9, 0.36],
    rot: [-0.14, 0, 0.15],
    castShadow: shadow,
  });
  addMesh(samson, boxGeo(0.42, 0.22, 0.62), MAT_STEEL, { pos: [0, 1.8, 0], castShadow: shadow });
  addMesh(samson, boxGeo(0.52, 0.09, 0.09), MAT_DARK_STEEL, { pos: [0, 0.9, -0.34] });
  addMesh(samson, boxGeo(0.52, 0.09, 0.09), MAT_DARK_STEEL, { pos: [0, 0.9, 0.34] });

  // Walking Beam & Curved Arc Horsehead
  const beamGroup = new THREE.Group();
  beamGroup.position.set(0.06, 2.18, 0);
  group.add(beamGroup);
  addMesh(beamGroup, boxGeo(2.55, 0.24, 0.26), MAT_SAFETY_RED, { castShadow: shadow });
  addMesh(beamGroup, boxGeo(2.55, 0.04, 0.34), MAT_DARK_STEEL, { pos: [0, 0.13, 0] });
  addMesh(beamGroup, boxGeo(2.55, 0.04, 0.34), MAT_DARK_STEEL, { pos: [0, -0.13, 0] });

  const horsehead = new THREE.Group();
  horsehead.position.set(-1.18, -0.05, 0);
  beamGroup.add(horsehead);
  addMesh(horsehead, boxGeo(0.32, 0.42, 0.34), MAT_CHARCOAL, {
    pos: [0, 0.16, 0],
    rot: [0, 0, -0.22],
    castShadow: shadow,
  });
  addMesh(horsehead, boxGeo(0.3, 0.46, 0.34), MAT_CHARCOAL, {
    pos: [-0.08, -0.18, 0],
    rot: [0, 0, 0.08],
    castShadow: shadow,
  });
  addMesh(horsehead, boxGeo(0.28, 0.42, 0.34), MAT_CHARCOAL, {
    pos: [0.02, -0.5, 0],
    rot: [0, 0, 0.42],
    castShadow: shadow,
  });
  addMesh(horsehead, boxGeo(0.05, 0.85, 0.36), MAT_SAFETY_YELLOW, { pos: [-0.22, -0.16, 0] });
  addMesh(beamGroup, boxGeo(0.24, 0.18, 0.96), MAT_STEEL, { pos: [1.1, -0.12, 0] });

  // Pitman Connecting Rod
  const pitmanMesh = addMesh(group, cylGeo(0.055, 0.055, 1.35, 8), MAT_STEEL, {
    pos: [1.12, 1.32, 0.46],
  });

  // Electric Drive Motor & Gearbox Pedestal
  addMesh(group, cylGeo(0.22, 0.22, 0.55, 12), MAT_CHARCOAL, {
    pos: [0.45, 0.56, -0.02],
    rot: [Math.PI / 2, 0, 0],
    castShadow: shadow,
  });
  addMesh(group, boxGeo(0.78, 0.78, 0.84), MAT_DARK_STEEL, {
    pos: [1.1, 0.66, 0],
    castShadow: shadow,
  });
  addMesh(group, cylGeo(0.14, 0.14, 1.15, 12), MAT_STEEL, {
    pos: [1.1, 0.82, 0],
    rot: [Math.PI / 2, 0, 0],
  });

  // Front Counterweight Crank
  const crankFront = new THREE.Group();
  crankFront.position.set(1.1, 0.82, 0.54);
  group.add(crankFront);
  addMesh(crankFront, boxGeo(0.22, 0.82, 0.12), MAT_SAFETY_RED, {
    pos: [0, 0.24, 0],
    castShadow: shadow,
  });
  addMesh(crankFront, cylGeo(0.32, 0.32, 0.16, 14), MAT_CHARCOAL, {
    pos: [0, 0.56, 0],
    castShadow: shadow,
  });
  addMesh(crankFront, boxGeo(0.44, 0.08, 0.02), MAT_SAFETY_YELLOW, { pos: [0, 0.56, 0.09] });

  // Rear Counterweight Crank
  const crankBack = new THREE.Group();
  crankBack.position.set(1.1, 0.82, -0.54);
  group.add(crankBack);
  addMesh(crankBack, boxGeo(0.22, 0.82, 0.12), MAT_SAFETY_RED, { pos: [0, 0.24, 0] });
  addMesh(crankBack, cylGeo(0.32, 0.32, 0.16, 14), MAT_CHARCOAL, { pos: [0, 0.56, 0] });

  const syncVisual = (isCutaway: boolean) => {
    if (wellSolidAnnulus && wellCutAnnulus && wellSolidCasing && wellCutCasing && wellCutRim) {
      wellSolidAnnulus.visible = !isCutaway;
      wellCutAnnulus.visible = isCutaway;
      wellSolidCasing.visible = !isCutaway;
      wellCutCasing.visible = isCutaway;
      wellCutRim.visible = isCutaway;
    }
  };
  syncVisual(cutaway);

  let phase = 0;

  return {
    group,
    syncVisual,
    update: isGhost
      ? undefined
      : (_elapsed, delta, building) => {
          const rate = 0.25 + building.efficiency * 1.9;
          phase += Math.min(delta, 0.05) * rate * 2.2;
          const beamAngle = Math.sin(phase) * 0.24;
          beamGroup.rotation.z = beamAngle;
          crankFront.rotation.z = -phase;
          crankBack.rotation.z = -phase;
          pitmanMesh.position.y = 1.32 + Math.sin(phase) * 0.22;
          pitmanMesh.rotation.z = Math.cos(phase) * 0.14;
          rodMesh.position.y = 0.72 + Math.sin(phase) * 0.28;
        },
    dispose: () => {},
  };
}

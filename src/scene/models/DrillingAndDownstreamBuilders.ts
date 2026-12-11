import * as THREE from 'three';
import { BuildingInstance, FluidType } from '../../sim/types';
import {
  getFluidMaterial,
  MAT_BLUE_BRAND,
  MAT_CHARCOAL,
  MAT_CHROME,
  MAT_CONCRETE_LIGHT,
  MAT_CONCRETE_PAD,
  MAT_COPPER,
  MAT_CUTAWAY_RIM,
  MAT_CUTAWAY_SHELL_DOUBLE,
  MAT_DARK_STEEL,
  MAT_GLASS_WINDOW,
  MAT_GRAVEL_PAD,
  MAT_HELIPAD_RING,
  MAT_RUBBER,
  MAT_SAFETY_RED,
  MAT_SAFETY_YELLOW,
  MAT_STEEL,
  MAT_WHITE_PANEL,
} from '../CutawayMaterials';
import {
  addMesh,
  boxGeo,
  coneGeo,
  createScaleWorker,
  cylGeo,
  FacilityVisual,
  getPrimaryFillRatio,
  ringGeo,
  sphereGeo,
  torusGeo,
} from './MeshHelpers';

const MAT_FRAC_GLOW = new THREE.MeshStandardMaterial({
  color: '#ff7b00',
  emissive: '#ff5500',
  emissiveIntensity: 1.5,
  transparent: true,
  opacity: 0.72,
  toneMapped: false,
});

const MAT_SIGN_GLOW = new THREE.MeshStandardMaterial({
  color: '#fef08a',
  emissive: '#facc15',
  emissiveIntensity: 1.4,
  toneMapped: false,
});

export function createFrackingRigVisual(cutaway: boolean, isGhost = false): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // Gravel & Concrete Drilling Pad
  addMesh(group, boxGeo(5.55, 0.2, 3.6), MAT_GRAVEL_PAD, {
    pos: [0, 0.1, 0],
    receiveShadow: true,
    castShadow: shadow,
  });
  addMesh(group, boxGeo(1.6, 0.1, 1.5), MAT_CONCRETE_PAD, { pos: [1.45, 0.22, 0.35] });

  // 3 Detailed High-Pressure Frac Pump Trucks
  for (const x of [-1.75, -0.68, 0.38]) {
    const truck = new THREE.Group();
    truck.position.set(x, 0.2, -0.82);
    group.add(truck);
    addMesh(truck, boxGeo(0.74, 0.56, 1.38), MAT_SAFETY_RED, {
      pos: [0, 0.34, -0.15],
      castShadow: shadow,
    });
    addMesh(truck, cylGeo(0.16, 0.16, 0.95, 10), MAT_CHROME, { pos: [0, 0.68, -0.2] });
    addMesh(truck, boxGeo(0.68, 0.52, 0.44), MAT_WHITE_PANEL, {
      pos: [0, 0.34, 0.78],
      castShadow: shadow,
    });
    addMesh(truck, boxGeo(0.56, 0.22, 0.03), MAT_GLASS_WINDOW, { pos: [0, 0.44, 1.01] });
    for (const wz of [-0.55, 0.15, 0.78]) {
      addMesh(truck, cylGeo(0.14, 0.14, 0.09, 8), MAT_RUBBER, {
        pos: [-0.38, 0.14, wz],
        rot: [0, 0, Math.PI / 2],
      });
      addMesh(truck, cylGeo(0.14, 0.14, 0.09, 8), MAT_RUBBER, {
        pos: [0.38, 0.14, wz],
        rot: [0, 0, Math.PI / 2],
      });
    }
  }

  // Proppant Sand Silo & High-Pressure Manifold
  const silo = new THREE.Group();
  silo.position.set(-1.95, 0.2, 0.92);
  group.add(silo);
  addMesh(silo, cylGeo(0.46, 0.46, 1.65, 14), MAT_STEEL, { pos: [0, 0.92, 0], castShadow: shadow });
  addMesh(silo, coneGeo(0.46, 0.38, 14), MAT_SAFETY_YELLOW, { pos: [0, 1.85, 0] });
  addMesh(group, cylGeo(0.1, 0.1, 2.8, 10), MAT_COPPER, {
    pos: [-0.25, 0.42, 0.65],
    rot: [0, 0, Math.PI / 2],
  });

  // Workover Mast / Lattice Derrick with Crown Block
  const mast = new THREE.Group();
  mast.position.set(1.45, 0.25, 0.35);
  group.add(mast);
  addMesh(mast, cylGeo(0.18, 0.44, 3.8, 4), MAT_DARK_STEEL, {
    pos: [0, 1.95, 0],
    castShadow: shadow,
  });
  addMesh(mast, boxGeo(0.46, 0.22, 0.46), MAT_SAFETY_YELLOW, { pos: [0, 3.92, 0] });
  addMesh(mast, cylGeo(0.22, 0.26, 0.72, 12), MAT_SAFETY_RED, { pos: [0, 0.48, 0] });

  // Deep Vertical + 90-Degree Horizontal Shale Wellbore & Multi-Stage Fractures
  let pulseGroup: THREE.Group | null = null;
  let discScaleBase = cutaway ? 1.15 : 0.78;

  if (!isGhost) {
    const well = new THREE.Group();
    well.position.set(1.45, 0, 0.35);
    group.add(well);
    addMesh(well, cylGeo(0.16, 0.16, 6.8, 12), MAT_STEEL, { pos: [0, -3.4, 0] });
    addMesh(well, torusGeo(0.45, 0.15, 8, 12, Math.PI / 2), MAT_STEEL, {
      pos: [-0.45, -6.7, 0],
      rot: [0, 0, -Math.PI / 2],
    });
    addMesh(well, cylGeo(0.15, 0.15, 4.4, 12), MAT_STEEL, {
      pos: [-2.65, -7.15, 0],
      rot: [0, 0, Math.PI / 2],
    });

    pulseGroup = new THREE.Group();
    pulseGroup.position.set(-2.65, -7.15, 0);
    well.add(pulseGroup);
    // Unit-radius (1.0) discs scaled smoothly by discScaleBase * pulse
    for (const fx of [-1.7, -0.85, 0, 0.85, 1.7]) {
      addMesh(pulseGroup, cylGeo(1, 1, 0.16, 14), MAT_FRAC_GLOW, {
        pos: [fx, 0, 0],
        rot: [0, 0, Math.PI / 2],
      });
    }
    pulseGroup.scale.set(1, discScaleBase, discScaleBase);
  }

  const syncVisual = (isCutaway: boolean) => {
    discScaleBase = isCutaway ? 1.15 : 0.78;
    if (pulseGroup) {
      pulseGroup.scale.set(1, discScaleBase, discScaleBase);
    }
  };
  syncVisual(cutaway);

  return {
    group,
    syncVisual,
    update: isGhost
      ? undefined
      : (elapsed, _delta, building) => {
          if (!pulseGroup) return;
          const s = discScaleBase * (1 + Math.sin(elapsed * 5.2) * 0.12 * (0.4 + building.efficiency));
          pulseGroup.scale.set(1, s, s);
        },
    dispose: () => {},
  };
}

export function createOffshoreRigVisual(cutaway: boolean, isGhost = false): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // 4 Steel Jacket Legs Anchored to Seabed (-3.2) with Underwater X-Bracing
  for (const [lx, lz] of [
    [-1.85, -1.85],
    [1.85, -1.85],
    [-1.85, 1.85],
    [1.85, 1.85],
  ]) {
    addMesh(group, cylGeo(0.25, 0.34, 5.4, 12), MAT_DARK_STEEL, {
      pos: [lx, -0.55, lz],
      castShadow: shadow,
    });
  }
  addMesh(group, cylGeo(0.09, 0.09, 4.9, 8), MAT_DARK_STEEL, {
    pos: [0, -0.6, 1.85],
    rot: [0, 0, 0.72],
  });
  addMesh(group, cylGeo(0.09, 0.09, 4.9, 8), MAT_DARK_STEEL, {
    pos: [0, -0.6, 1.85],
    rot: [0, 0, -0.72],
  });
  addMesh(group, cylGeo(0.09, 0.09, 4.9, 8), MAT_DARK_STEEL, {
    pos: [0, -0.6, -1.85],
    rot: [0, 0, 0.72],
  });
  addMesh(group, cylGeo(0.09, 0.09, 4.9, 8), MAT_DARK_STEEL, {
    pos: [0, -0.6, -1.85],
    rot: [0, 0, -0.72],
  });

  // Main Lower & Upper Offshore Operations Decks
  addMesh(group, boxGeo(4.9, 0.24, 4.9), MAT_DARK_STEEL, { pos: [0, 1.65, 0], castShadow: shadow });
  addMesh(group, boxGeo(5.35, 0.4, 5.35), MAT_SAFETY_YELLOW, {
    pos: [0, 2.25, 0],
    castShadow: shadow,
    receiveShadow: true,
  });
  addMesh(group, boxGeo(5.3, 0.06, 0.06), MAT_WHITE_PANEL, { pos: [0, 2.66, 2.62] });
  addMesh(group, boxGeo(5.3, 0.06, 0.06), MAT_WHITE_PANEL, { pos: [0, 2.66, -2.62] });

  // Multi-Story Living Quarters & Control Bridge
  const quarters = new THREE.Group();
  quarters.position.set(1.28, 3.12, -1.15);
  group.add(quarters);
  addMesh(quarters, boxGeo(2.18, 1.38, 2.1), MAT_WHITE_PANEL, { castShadow: shadow });
  addMesh(quarters, boxGeo(1.65, 0.28, 0.03), MAT_GLASS_WINDOW, { pos: [0, 0.35, 1.07] });
  addMesh(quarters, boxGeo(1.65, 0.26, 0.03), MAT_GLASS_WINDOW, { pos: [0, -0.15, 1.07] });
  addMesh(quarters, boxGeo(0.03, 0.28, 1.4), MAT_GLASS_WINDOW, { pos: [-1.1, 0.35, 0] });

  // Cantilevered Helipad with Painted Yellow Circle & "H"
  const helipad = new THREE.Group();
  helipad.position.set(1.85, 3.9, -1.15);
  group.add(helipad);
  addMesh(helipad, cylGeo(1.25, 1.18, 0.14, 20), MAT_DARK_STEEL, { castShadow: shadow });
  addMesh(helipad, ringGeo(0.88, 1.02, 24), MAT_HELIPAD_RING, {
    pos: [0, 0.08, 0],
    rot: [-Math.PI / 2, 0, 0],
  });
  addMesh(helipad, boxGeo(0.12, 0.02, 0.85), MAT_WHITE_PANEL, { pos: [-0.26, 0.085, 0] });
  addMesh(helipad, boxGeo(0.12, 0.02, 0.85), MAT_WHITE_PANEL, { pos: [0.26, 0.085, 0] });
  addMesh(helipad, boxGeo(0.52, 0.02, 0.12), MAT_WHITE_PANEL, { pos: [0, 0.085, 0] });

  // Offshore Deck Pedestal Crane
  const crane = new THREE.Group();
  crane.position.set(1.75, 2.5, 1.55);
  group.add(crane);
  addMesh(crane, cylGeo(0.28, 0.34, 0.9, 10), MAT_SAFETY_YELLOW, { pos: [0, 0.45, 0] });
  addMesh(crane, boxGeo(0.14, 2.4, 0.14), MAT_SAFETY_YELLOW, {
    pos: [0.55, 1.35, 0.35],
    rot: [0.45, 0.4, -0.65],
  });

  // Tall Tapered Red Drilling Derrick with Crown Block
  const derrick = new THREE.Group();
  derrick.position.set(-0.85, 2.45, 0.35);
  group.add(derrick);
  addMesh(derrick, cylGeo(0.3, 0.8, 4.5, 4), MAT_SAFETY_RED, {
    pos: [0, 2.25, 0],
    castShadow: shadow,
  });
  addMesh(derrick, boxGeo(0.62, 0.24, 0.62), MAT_SAFETY_YELLOW, { pos: [0, 4.6, 0] });
  addMesh(derrick, cylGeo(0.07, 0.11, 2.6, 8), MAT_DARK_STEEL, {
    pos: [-1.4, 0.85, -1.35],
    rot: [0.45, 0, 0.85],
  });

  // Subsea Blowout Preventer (BOP) & Rotating Riser
  let drillMesh: THREE.Mesh | null = null;
  let riserCutRim: THREE.Mesh | null = null;

  if (!isGhost) {
    const subsea = new THREE.Group();
    subsea.position.set(-0.85, 0, 0.35);
    group.add(subsea);
    addMesh(subsea, cylGeo(0.48, 0.52, 0.85, 12), MAT_SAFETY_YELLOW, { pos: [0, -2.95, 0] });
    drillMesh = addMesh(subsea, cylGeo(0.2, 0.2, 9.2, 12), MAT_CHARCOAL, { pos: [0, -2.5, 0] });
    riserCutRim = addMesh(subsea, boxGeo(0.055, 9.0, 0.055), MAT_CUTAWAY_RIM, {
      pos: [0.22, -2.5, 0.22],
    });
  }

  const syncVisual = (isCutaway: boolean) => {
    if (riserCutRim) riserCutRim.visible = isCutaway;
  };
  syncVisual(cutaway);

  return {
    group,
    syncVisual,
    update: isGhost
      ? undefined
      : (_elapsed, delta, building) => {
          if (drillMesh) {
            drillMesh.rotation.y += Math.min(delta, 0.05) * (1.0 + building.efficiency * 6.5);
          }
        },
    dispose: () => {},
  };
}

export function createLoadingBayVisual(
  building?: BuildingInstance,
  isGhost = false
): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // Concrete Loading Apron & Bay Guide Stripes
  addMesh(group, boxGeo(3.7, 0.2, 3.7), MAT_CONCRETE_PAD, {
    pos: [0, 0.1, 0],
    receiveShadow: true,
    castShadow: shadow,
  });
  addMesh(group, boxGeo(2.1, 0.02, 0.1), MAT_SAFETY_YELLOW, { pos: [0.45, 0.21, -0.85] });
  addMesh(group, boxGeo(2.1, 0.02, 0.1), MAT_SAFETY_YELLOW, { pos: [0.45, 0.21, 0.85] });

  // 4 Steel Gantry Columns & Branded Canopy Roof
  for (const [cx, cz] of [
    [-1.3, -1.35],
    [1.3, -1.35],
    [-1.3, 1.35],
    [1.3, 1.35],
  ]) {
    addMesh(group, boxGeo(0.18, 2.3, 0.18), MAT_DARK_STEEL, {
      pos: [cx, 1.25, cz],
      castShadow: shadow,
    });
  }
  addMesh(group, boxGeo(3.4, 0.26, 3.15), MAT_BLUE_BRAND, { pos: [0, 2.45, 0], castShadow: shadow });
  addMesh(group, boxGeo(3.2, 0.08, 2.95), MAT_WHITE_PANEL, { pos: [0, 2.58, 0] });

  // Overhead Articulated Fuel Loading Gantry Arms
  for (const az of [-0.35, 0.45]) {
    const arm = new THREE.Group();
    arm.position.set(0.25, 1.95, az);
    group.add(arm);
    addMesh(arm, cylGeo(0.07, 0.07, 1.3, 10), MAT_CHROME, { rot: [0, 0, Math.PI / 2] });
    addMesh(arm, cylGeo(0.06, 0.06, 0.65, 10), MAT_SAFETY_YELLOW, { pos: [0.62, -0.32, 0] });
  }

  // Metering Island & Surge Buffer Tank with Live Fluid Sight-Glass
  const island = new THREE.Group();
  island.position.set(-0.95, 0.2, 0.55);
  group.add(island);
  addMesh(island, cylGeo(0.56, 0.56, 1.75, 18), MAT_STEEL, {
    pos: [0, 0.92, 0],
    castShadow: shadow,
  });
  const sightGlass = addMesh(
    island,
    cylGeo(0.59, 0.59, 1, 18),
    getFluidMaterial('gasoline', true)
  );
  addMesh(island, cylGeo(0.58, 0.58, 0.08, 18), MAT_DARK_STEEL, { pos: [0, 1.82, 0] });

  const applyFluidState = (b?: BuildingInstance) => {
    const fill = b ? getPrimaryFillRatio(b) : { fluid: undefined, ratio: 0.65 };
    const activeFluid = fill.fluid ?? 'gasoline';
    const ratio = fill.ratio;
    const h = Math.max(0.18, ratio * 1.3);
    sightGlass.material = getFluidMaterial(activeFluid, true);
    sightGlass.scale.y = h;
    sightGlass.position.y = 0.22 + Math.max(0.12, ratio) * 0.68;
  };
  applyFluidState(building);

  return {
    group,
    syncVisual: (_cutaway, b) => {
      if (!isGhost) applyFluidState(b);
    },
    update: isGhost
      ? undefined
      : (_elapsed, _delta, b) => {
          applyFluidState(b);
        },
    dispose: () => {},
  };
}

export function createGasStationVisual(
  cutaway: boolean,
  building?: BuildingInstance,
  isGhost = false
): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // Forecourt Clean Concrete Pad
  addMesh(group, boxGeo(7.5, 0.16, 7.5), MAT_CONCRETE_LIGHT, {
    pos: [0, 0.08, 0],
    receiveShadow: true,
  });

  // Modern Station Convenience Store Kiosk
  const kiosk = new THREE.Group();
  kiosk.position.set(1.95, 0.16, -1.85);
  group.add(kiosk);
  addMesh(kiosk, boxGeo(2.7, 1.56, 2.5), MAT_WHITE_PANEL, { pos: [0, 0.78, 0], castShadow: shadow });
  addMesh(kiosk, boxGeo(2.9, 0.34, 2.7), MAT_BLUE_BRAND, { pos: [0, 1.55, 0], castShadow: shadow });
  addMesh(kiosk, boxGeo(2.86, 0.08, 0.04), MAT_SAFETY_YELLOW, { pos: [0, 1.44, 1.37] });
  addMesh(kiosk, boxGeo(2.1, 0.92, 0.04), MAT_GLASS_WINDOW, { pos: [0, 0.68, 1.27] });
  addMesh(kiosk, boxGeo(0.04, 0.92, 1.5), MAT_GLASS_WINDOW, { pos: [-1.37, 0.68, 0.15] });

  // Roadside Fuel Price Pylon Sign
  const pylon = new THREE.Group();
  pylon.position.set(-3.05, 0.16, -2.8);
  group.add(pylon);
  addMesh(pylon, boxGeo(0.26, 2.9, 0.2), MAT_DARK_STEEL, { pos: [0, 1.45, 0] });
  addMesh(pylon, boxGeo(1.15, 1.35, 0.3), MAT_BLUE_BRAND, { pos: [0, 2.35, 0], castShadow: shadow });
  addMesh(pylon, boxGeo(0.88, 0.92, 0.02), MAT_SIGN_GLOW, { pos: [0, 2.35, 0.16] });

  // Fuel Canopy & Multi-Nozzle Dispenser Islands
  const canopy = new THREE.Group();
  canopy.position.set(-0.95, 0.16, 0.45);
  group.add(canopy);
  addMesh(canopy, boxGeo(2.55, 0.16, 0.85), MAT_CONCRETE_PAD, { pos: [0, 0.08, 0] });
  addMesh(canopy, boxGeo(0.26, 2.6, 0.26), MAT_WHITE_PANEL, {
    pos: [-1.45, 1.35, 0],
    castShadow: shadow,
  });
  addMesh(canopy, boxGeo(0.26, 2.6, 0.26), MAT_WHITE_PANEL, {
    pos: [1.45, 1.35, 0],
    castShadow: shadow,
  });
  addMesh(canopy, boxGeo(4.4, 0.36, 3.35), MAT_BLUE_BRAND, { pos: [0, 2.7, 0], castShadow: shadow });
  addMesh(canopy, boxGeo(4.42, 0.08, 0.04), MAT_SAFETY_YELLOW, { pos: [0, 2.55, 1.69] });

  for (const px of [-0.68, 0.68]) {
    const disp = new THREE.Group();
    disp.position.set(px, 0.78, 0);
    canopy.add(disp);
    addMesh(disp, boxGeo(0.56, 1.28, 0.44), MAT_WHITE_PANEL, { castShadow: shadow });
    addMesh(disp, boxGeo(0.6, 0.14, 0.48), MAT_BLUE_BRAND, { pos: [0, 0.66, 0] });
    addMesh(disp, boxGeo(0.4, 0.32, 0.03), MAT_CHARCOAL, { pos: [0, 0.28, 0.23] });
    addMesh(disp, boxGeo(0.08, 0.36, 0.14), MAT_SAFETY_RED, { pos: [0.3, 0.08, 0] });
  }

  // Underground Cutaway Storage Tank
  let tankSolid: THREE.Mesh | null = null;
  let tankCutGroup: THREE.Group | null = null;
  let fuelMesh: THREE.Mesh | null = null;

  if (!isGhost) {
    const ug = new THREE.Group();
    ug.position.set(0.2, -1.78, 1.5);
    group.add(ug);

    tankSolid = addMesh(
      ug,
      cylGeo(1.08, 1.08, 4.7, 24, 1, false, 0, Math.PI * 2),
      MAT_STEEL,
      { rot: [0, 0, Math.PI / 2] }
    );

    tankCutGroup = new THREE.Group();
    ug.add(tankCutGroup);
    addMesh(
      tankCutGroup,
      cylGeo(1.08, 1.08, 4.7, 24, 1, true, Math.PI * 0.65, Math.PI * 1.35),
      MAT_CUTAWAY_SHELL_DOUBLE,
      { rot: [0, 0, Math.PI / 2] }
    );
    addMesh(tankCutGroup, boxGeo(4.7, 0.07, 0.07), MAT_CUTAWAY_RIM, { pos: [0, 1.05, 0.46] });
    addMesh(tankCutGroup, boxGeo(4.7, 0.07, 0.07), MAT_CUTAWAY_RIM, { pos: [0, -1.05, 0.46] });
    fuelMesh = addMesh(
      tankCutGroup,
      cylGeo(0.94, 0.94, 4.45, 20),
      getFluidMaterial('gasoline', true),
      { rot: [0, 0, Math.PI / 2] }
    );

    // Domed End Caps
    addMesh(ug, sphereGeo(1.08, 18, 12), MAT_STEEL, { pos: [-2.35, 0, 0] });
    addMesh(ug, sphereGeo(1.08, 18, 12), MAT_STEEL, { pos: [2.35, 0, 0] });
    // Submerged Turbine Pump Riser & Manhole Access Collar
    addMesh(ug, cylGeo(0.1, 0.1, 1.9, 10), MAT_CHROME, { pos: [-1.15, 1.25, -1.0] });
    addMesh(ug, cylGeo(0.32, 0.36, 0.72, 12), MAT_SAFETY_YELLOW, { pos: [0.9, 1.38, 0] });

    group.add(createScaleWorker([1.95, 0.16, 0.72], -0.6));
  }

  const applyFuelLevel = (b?: BuildingInstance) => {
    if (!fuelMesh || !b) return;
    let dominant: FluidType = 'gasoline';
    let total = 0;
    let best = -1;
    for (const key in b.buffers) {
      const f = key as FluidType;
      const amt = b.buffers[f];
      if (!amt) continue;
      total += amt;
      if (amt > best) {
        best = amt;
        dominant = f;
      }
    }
    const fillRatio = Math.max(0.1, Math.min(0.94, total / 600));
    const rScale = Math.sqrt(fillRatio);
    fuelMesh.material = getFluidMaterial(dominant, true);
    fuelMesh.scale.set(rScale, 1, rScale);
    fuelMesh.position.y = -0.94 + fillRatio * 0.88;
  };

  const syncVisual = (isCutaway: boolean, b?: BuildingInstance) => {
    if (tankSolid) tankSolid.visible = !isCutaway;
    if (tankCutGroup) tankCutGroup.visible = isCutaway;
    if (!isGhost && isCutaway) applyFuelLevel(b);
  };
  syncVisual(cutaway, building);

  return {
    group,
    syncVisual,
    update: isGhost
      ? undefined
      : (_elapsed, _delta, b) => {
          if (tankCutGroup?.visible) {
            applyFuelLevel(b);
          }
        },
    dispose: () => {},
  };
}

export function createExportTerminalVisual(
  cutaway: boolean,
  building?: BuildingInstance,
  isGhost = false
): FacilityVisual {
  const group = new THREE.Group();
  const shadow = !isGhost;

  // 4 Seabed Concrete/Steel Piling Legs Anchoring the Marine Jetty (-3.2 to +1.0)
  for (const [px, pz] of [
    [-2.0, -2.0],
    [-2.0, 2.0],
    [-0.4, -2.0],
    [-0.4, 2.0],
  ]) {
    addMesh(group, cylGeo(0.24, 0.3, 4.4, 10), MAT_DARK_STEEL, {
      pos: [px, -1.0, pz],
      castShadow: shadow,
    });
  }

  // Jetty Operations Platform Deck (West side where pipelines arrive)
  addMesh(group, boxGeo(2.4, 0.34, 5.2), MAT_CONCRETE_PAD, {
    pos: [-1.25, 1.15, 0],
    castShadow: shadow,
    receiveShadow: true,
  });
  addMesh(group, boxGeo(2.46, 0.08, 0.08), MAT_SAFETY_YELLOW, { pos: [-1.25, 1.55, 2.55] });
  addMesh(group, boxGeo(2.46, 0.08, 0.08), MAT_SAFETY_YELLOW, { pos: [-1.25, 1.55, -2.55] });

  // Control House & Marine Manifold
  addMesh(group, boxGeo(1.15, 1.25, 1.45), MAT_WHITE_PANEL, {
    pos: [-1.45, 1.92, -1.55],
    castShadow: shadow,
  });
  addMesh(group, boxGeo(1.22, 0.22, 1.52), MAT_BLUE_BRAND, { pos: [-1.45, 2.58, -1.55] });
  addMesh(group, boxGeo(0.03, 0.36, 0.95), MAT_GLASS_WINDOW, { pos: [-0.86, 2.05, -1.55] });

  // Articulated Red Marine Loading Arms reaching toward moored tanker
  for (const az of [-0.55, 0.75]) {
    const arm = new THREE.Group();
    arm.position.set(-0.35, 1.35, az);
    group.add(arm);
    addMesh(arm, cylGeo(0.11, 0.14, 1.55, 10), MAT_SAFETY_RED, { pos: [0, 0.78, 0], castShadow: shadow });
    addMesh(arm, cylGeo(0.08, 0.08, 1.55, 10), MAT_CHROME, {
      pos: [0.68, 1.48, 0],
      rot: [0, 0, Math.PI / 2],
    });
    addMesh(arm, cylGeo(0.07, 0.07, 0.95, 10), MAT_SAFETY_YELLOW, { pos: [1.38, 1.02, 0] });
  }

  // Moored Coastal Oil Tanker Ship (animated gentle bob & sail-out pulse!)
  const shipGroup = new THREE.Group();
  shipGroup.position.set(1.38, -0.02, 0.15);
  group.add(shipGroup);

  // Lower Red Anti-Fouling Hull + Dark Upper Hull
  addMesh(shipGroup, boxGeo(1.78, 0.55, 4.9), MAT_SAFETY_RED, {
    pos: [0, 0.05, 0],
    castShadow: shadow,
  });
  addMesh(shipGroup, boxGeo(1.86, 0.52, 4.95), MAT_DARK_STEEL, {
    pos: [0, 0.52, 0],
    castShadow: shadow,
  });
  // Tapered Bow Nose
  addMesh(shipGroup, coneGeo(1.02, 1.25, 4), MAT_DARK_STEEL, {
    pos: [0, 0.44, 2.95],
    rot: [Math.PI / 2, Math.PI / 4, 0],
  });

  // Stern Superstructure Bridge
  addMesh(shipGroup, boxGeo(1.55, 1.35, 1.18), MAT_WHITE_PANEL, {
    pos: [0, 1.32, -1.78],
    castShadow: shadow,
  });
  addMesh(shipGroup, boxGeo(1.66, 0.28, 0.95), MAT_BLUE_BRAND, { pos: [0, 2.02, -1.75] });
  addMesh(shipGroup, boxGeo(1.38, 0.28, 0.04), MAT_GLASS_WINDOW, { pos: [0, 1.68, -1.18] });
  // Exhaust Funnel
  addMesh(shipGroup, cylGeo(0.22, 0.28, 0.85, 10), MAT_SAFETY_RED, { pos: [0, 2.38, -2.02] });
  addMesh(shipGroup, cylGeo(0.23, 0.24, 0.16, 10), MAT_CHARCOAL, { pos: [0, 2.75, -2.02] });

  // Solid Deck vs Cutaway Cargo Hold with Glowing Orange Rim + Live Fluid Level!
  const cargoSolid = addMesh(shipGroup, boxGeo(1.65, 0.12, 3.15), MAT_STEEL, {
    pos: [0, 0.82, 0.45],
  });
  const cargoCutGroup = new THREE.Group();
  shipGroup.add(cargoCutGroup);
  addMesh(cargoCutGroup, boxGeo(1.68, 0.07, 0.07), MAT_CUTAWAY_RIM, { pos: [0, 0.84, 2.02] });
  addMesh(cargoCutGroup, boxGeo(1.68, 0.07, 0.07), MAT_CUTAWAY_RIM, { pos: [0, 0.84, -1.1] });
  addMesh(cargoCutGroup, boxGeo(0.07, 0.07, 3.15), MAT_CUTAWAY_RIM, { pos: [0.84, 0.84, 0.46] });
  addMesh(cargoCutGroup, boxGeo(0.07, 0.07, 3.15), MAT_CUTAWAY_RIM, { pos: [-0.84, 0.84, 0.46] });

  const cargoLiquid = addMesh(
    cargoCutGroup,
    boxGeo(1.48, 1.0, 2.9),
    getFluidMaterial('premium_gasoline', true),
    { pos: [0, 0.45, 0.46] }
  );

  const applyFluidState = (b?: BuildingInstance) => {
    const fill = b ? getPrimaryFillRatio(b) : { fluid: undefined, ratio: 0.65 };
    const fluidKey = fill.fluid ?? 'premium_gasoline';
    const ratio = Math.max(0.12, Math.min(0.95, fill.ratio));
    cargoLiquid.material = getFluidMaterial(fluidKey, true);
    cargoLiquid.scale.y = ratio * 0.72;
    cargoLiquid.position.y = 0.14 + (ratio * 0.72) * 0.5;
  };

  const syncVisual = (isCutaway: boolean, b?: BuildingInstance) => {
    cargoSolid.visible = !isCutaway;
    cargoCutGroup.visible = isCutaway;
    if (!isGhost) applyFluidState(b);
  };
  syncVisual(cutaway, building);

  return {
    group,
    syncVisual,
    update: isGhost
      ? undefined
      : (elapsed, _delta, b) => {
          const p = b.exportShipProgress ?? 0;
          // Gentle wave heave when moored, smooth sail-out & return loop when shipping!
          const sailZ = p > 0 ? Math.sin(p * Math.PI) * 5.8 : 0;
          shipGroup.position.z = 0.15 + sailZ;
          shipGroup.position.y = -0.02 + Math.sin(elapsed * 1.9 + b.gx) * 0.06;
          shipGroup.rotation.z = Math.sin(elapsed * 1.35) * 0.025;
          if (cargoCutGroup.visible) {
            applyFluidState(b);
          }
        },
    dispose: () => {},
  };
}


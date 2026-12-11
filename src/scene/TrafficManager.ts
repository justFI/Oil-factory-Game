import * as THREE from 'three';
import { CustomerCar, SimulationState, TankerTruck } from '../sim/types';
import { getRotatedSize, gridToWorldX, gridToWorldZ } from '../sim/worldGen';
import {
  getCarBodyMaterial,
  getFluidMaterial,
  MAT_BLUE_BRAND,
  MAT_CHROME,
  MAT_CUTAWAY_RIM,
  MAT_CUTAWAY_SHELL_DOUBLE,
  MAT_DARK_STEEL,
  MAT_GLASS_WINDOW,
  MAT_HEADLIGHT,
  MAT_RUBBER,
  MAT_SAFETY_YELLOW,
  MAT_TAILLIGHT,
  MAT_WHITE_PANEL,
} from './CutawayMaterials';
import { addMesh, boxGeo, cylGeo, disableRaycastRecursive, sphereGeo } from './models/MeshHelpers';
import { easeInOutQuad, expDampFactor, slerpYawShortest } from './MathAndFeel';

interface TruckVisual {
  group: THREE.Group;
  trailerSolid: THREE.Mesh;
  trailerCutGroup: THREE.Group;
  cargoMesh: THREE.Mesh;
  smoothPos: THREE.Vector3 | null;
  currentQuat: THREE.Quaternion;
}

interface CarVisual {
  group: THREE.Group;
  smoothX: number | null;
  currentQuat: THREE.Quaternion;
}

export class TrafficManager {
  public readonly root = new THREE.Group();
  private readonly trucks = new Map<string, TruckVisual>();
  private readonly cars = new Map<string, CarVisual>();
  private readonly activeTruckIds = new Set<string>();
  private readonly activeCarIds = new Set<string>();

  private createTruckVisual(truck: TankerTruck, cutaway: boolean): TruckVisual {
    const group = new THREE.Group();
    group.position.set(13.2, 0.25, 0);

    addMesh(group, boxGeo(0.92, 0.14, 3.6), MAT_DARK_STEEL, { pos: [0, 0.22, 0.1] });
    addMesh(group, boxGeo(1.08, 0.96, 1.02), MAT_WHITE_PANEL, {
      pos: [0, 0.65, 1.38],
      castShadow: true,
    });
    addMesh(group, boxGeo(0.98, 0.56, 0.32), MAT_BLUE_BRAND, { pos: [0, 0.45, 1.98] });
    addMesh(group, boxGeo(0.94, 0.36, 0.04), MAT_GLASS_WINDOW, { pos: [0, 0.82, 1.9] });
    addMesh(group, boxGeo(0.64, 0.32, 0.03), MAT_CHROME, { pos: [0, 0.44, 2.15] });
    addMesh(group, boxGeo(0.16, 0.12, 0.03), MAT_HEADLIGHT, { pos: [-0.36, 0.36, 2.15] });
    addMesh(group, boxGeo(0.16, 0.12, 0.03), MAT_HEADLIGHT, { pos: [0.36, 0.36, 2.15] });
    addMesh(group, cylGeo(0.045, 0.045, 1.1, 8), MAT_CHROME, { pos: [-0.56, 0.96, 0.92] });
    addMesh(group, cylGeo(0.045, 0.045, 1.1, 8), MAT_CHROME, { pos: [0.56, 0.96, 0.92] });

    const trailerSolid = addMesh(
      group,
      cylGeo(0.58, 0.58, 2.65, 18, 1, false, 0, Math.PI * 2),
      MAT_CHROME,
      { pos: [0, 0.72, -0.52], rot: [Math.PI / 2, 0, 0], castShadow: true }
    );

    const trailerCutGroup = new THREE.Group();
    group.add(trailerCutGroup);
    addMesh(
      trailerCutGroup,
      cylGeo(0.58, 0.58, 2.65, 18, 1, true, 0.5, Math.PI * 1.45),
      MAT_CUTAWAY_SHELL_DOUBLE,
      { pos: [0, 0.72, -0.52], rot: [Math.PI / 2, 0, 0], castShadow: true }
    );
    addMesh(trailerCutGroup, boxGeo(0.045, 0.96, 2.65), MAT_CUTAWAY_RIM, {
      pos: [0.48, 0.72, -0.52],
    });
    const cargoMesh = addMesh(
      trailerCutGroup,
      cylGeo(0.48, 0.48, 2.45, 14),
      getFluidMaterial(truck.fluid, true),
      { pos: [0, 0.66, -0.52], rot: [Math.PI / 2, 0, 0] }
    );

    addMesh(group, sphereGeo(0.58, 14, 10), MAT_CHROME, { pos: [0, 0.72, -1.84] });
    addMesh(group, sphereGeo(0.58, 14, 10), MAT_CHROME, { pos: [0, 0.72, 0.8] });

    addMesh(group, boxGeo(0.18, 0.1, 0.04), MAT_TAILLIGHT, { pos: [-0.36, 0.28, -1.78] });
    addMesh(group, boxGeo(0.18, 0.1, 0.04), MAT_TAILLIGHT, { pos: [0.36, 0.28, -1.78] });

    for (const wzWheel of [-1.42, -0.68, 1.38]) {
      addMesh(group, cylGeo(0.25, 0.25, 0.15, 10), MAT_RUBBER, {
        pos: [-0.55, 0.02, wzWheel],
        rot: [0, 0, Math.PI / 2],
      });
      addMesh(group, cylGeo(0.13, 0.13, 0.02, 8), MAT_CHROME, {
        pos: [-0.63, 0.02, wzWheel],
        rot: [0, 0, Math.PI / 2],
      });
      addMesh(group, cylGeo(0.25, 0.25, 0.15, 10), MAT_RUBBER, {
        pos: [0.55, 0.02, wzWheel],
        rot: [0, 0, Math.PI / 2],
      });
      addMesh(group, cylGeo(0.13, 0.13, 0.02, 8), MAT_CHROME, {
        pos: [0.63, 0.02, wzWheel],
        rot: [0, 0, Math.PI / 2],
      });
    }

    trailerSolid.visible = !cutaway;
    trailerCutGroup.visible = cutaway;
    disableRaycastRecursive(group);

    return {
      group,
      trailerSolid,
      trailerCutGroup,
      cargoMesh,
      smoothPos: null,
      currentQuat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2),
    };
  }

  private createCarVisual(car: CustomerCar): CarVisual {
    const group = new THREE.Group();
    const bodyMat = getCarBodyMaterial(car.color);

    if (car.vehicleType === 'truck') {
      // Diesel Box Freight Truck
      addMesh(group, boxGeo(1.02, 0.72, 0.82), bodyMat, { pos: [0, 0.48, 0.78], castShadow: true });
      addMesh(group, boxGeo(0.88, 0.3, 0.04), MAT_GLASS_WINDOW, { pos: [0, 0.62, 1.2] });
      addMesh(group, boxGeo(1.08, 0.92, 1.65), MAT_WHITE_PANEL, { pos: [0, 0.62, -0.45], castShadow: true });
      addMesh(group, boxGeo(1.1, 0.14, 1.66), MAT_SAFETY_YELLOW, { pos: [0, 0.56, -0.45] });
      addMesh(group, boxGeo(0.2, 0.1, 0.03), MAT_HEADLIGHT, { pos: [-0.32, 0.32, 1.2] });
      addMesh(group, boxGeo(0.2, 0.1, 0.03), MAT_HEADLIGHT, { pos: [0.32, 0.32, 1.2] });
    } else if (car.vehicleType === 'lpg_van') {
      // Clean Autogas Commercial Van with Sky-Blue LPG Tank Accent
      addMesh(group, boxGeo(0.96, 0.74, 1.92), MAT_WHITE_PANEL, { pos: [0, 0.46, 0], castShadow: true });
      addMesh(group, cylGeo(0.22, 0.22, 1.2, 10), getFluidMaterial('lpg', true), {
        pos: [0, 0.95, -0.15],
        rot: [Math.PI / 2, 0, 0],
      });
      addMesh(group, boxGeo(0.82, 0.28, 0.03), MAT_GLASS_WINDOW, { pos: [0, 0.58, 0.97] });
      addMesh(group, boxGeo(0.2, 0.1, 0.03), MAT_HEADLIGHT, { pos: [-0.3, 0.3, 0.97] });
      addMesh(group, boxGeo(0.2, 0.1, 0.03), MAT_HEADLIGHT, { pos: [0.3, 0.3, 0.97] });
    } else if (car.vehicleType === 'suv') {
      // Premium Tall SUV
      addMesh(group, boxGeo(0.98, 0.46, 1.98), bodyMat, { pos: [0, 0.32, 0], castShadow: true });
      addMesh(group, boxGeo(0.88, 0.38, 1.24), bodyMat, { pos: [0, 0.68, -0.12], castShadow: true });
      addMesh(group, boxGeo(0.8, 0.28, 0.03), MAT_GLASS_WINDOW, { pos: [0, 0.68, 0.51] });
      addMesh(group, boxGeo(0.8, 0.28, 0.03), MAT_GLASS_WINDOW, { pos: [0, 0.68, -0.75] });
      addMesh(group, boxGeo(0.22, 0.1, 0.03), MAT_HEADLIGHT, { pos: [-0.32, 0.34, 1.0] });
      addMesh(group, boxGeo(0.22, 0.1, 0.03), MAT_HEADLIGHT, { pos: [0.32, 0.34, 1.0] });
    } else {
      // Standard Sedan
      addMesh(group, boxGeo(0.9, 0.4, 1.82), bodyMat, { pos: [0, 0.28, 0], castShadow: true });
      addMesh(group, boxGeo(0.78, 0.3, 0.98), bodyMat, { pos: [0, 0.56, -0.08], castShadow: true });
      addMesh(group, boxGeo(0.72, 0.24, 0.03), MAT_GLASS_WINDOW, { pos: [0, 0.55, 0.42] });
      addMesh(group, boxGeo(0.72, 0.24, 0.03), MAT_GLASS_WINDOW, { pos: [0, 0.55, -0.58] });
      addMesh(group, boxGeo(0.2, 0.1, 0.03), MAT_HEADLIGHT, { pos: [-0.3, 0.3, 0.92] });
      addMesh(group, boxGeo(0.2, 0.1, 0.03), MAT_HEADLIGHT, { pos: [0.3, 0.3, 0.92] });
      addMesh(group, boxGeo(0.2, 0.1, 0.03), MAT_TAILLIGHT, { pos: [-0.3, 0.3, -0.92] });
      addMesh(group, boxGeo(0.2, 0.1, 0.03), MAT_TAILLIGHT, { pos: [0.3, 0.3, -0.92] });
    }

    for (const wz of [-0.62, 0.62]) {
      addMesh(group, cylGeo(0.19, 0.19, 0.12, 10), MAT_RUBBER, {
        pos: [-0.47, 0.06, wz],
        rot: [0, 0, Math.PI / 2],
      });
      addMesh(group, cylGeo(0.19, 0.19, 0.12, 10), MAT_RUBBER, {
        pos: [0.47, 0.06, wz],
        rot: [0, 0, Math.PI / 2],
      });
    }

    disableRaycastRecursive(group);
    return {
      group,
      smoothX: null,
      currentQuat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2),
    };
  }

  public setCutaway(cutaway: boolean): void {
    for (const tv of this.trucks.values()) {
      tv.trailerSolid.visible = !cutaway;
      tv.trailerCutGroup.visible = cutaway;
    }
  }

  public update(delta: number, sim: SimulationState, cutaway: boolean): void {
    const gasStation = sim.buildings.find((b) => b.kind === 'gas_station');
    const gsX = gasStation
      ? gridToWorldX(gasStation.gx) +
        ((getRotatedSize(gasStation.kind, gasStation.rotation).w - 1) * 2) / 2
      : 18;
    const gsZ = gasStation
      ? gridToWorldZ(gasStation.gz) +
        ((getRotatedSize(gasStation.kind, gasStation.rotation).d - 1) * 2) / 2
      : 0;

    // 1. Sync & animate Tanker Trucks along highway & refinery east service corridor (no clipping!)
    this.activeTruckIds.clear();
    const alpha = expDampFactor(14, delta);

    for (const truck of sim.trucks) {
      this.activeTruckIds.add(truck.id);
      let tv = this.trucks.get(truck.id);
      if (!tv) {
        tv = this.createTruckVisual(truck, cutaway);
        this.trucks.set(truck.id, tv);
        this.root.add(tv.group);
      }

      const bay = sim.buildings.find((b) => b.id === truck.fromBuildingId);
      const bayZ = bay ? gridToWorldZ(bay.gz) + 1.0 : 4;
      const rawBayX = bay ? gridToWorldX(bay.gx) + 2.4 : 10.5;
      const startX = Math.max(9.6, Math.min(11.6, rawBayX));
      const t = truck.progress;

      let wx = 13.2;
      let wz = bayZ;
      let rotY = 0;

      if (t < 0.28) {
        const u = easeInOutQuad(t / 0.28);
        const laneX = truck.phase === 'returning' ? 14.8 : 13.2;
        wx = startX + (laneX - startX) * u;
        wz = bayZ;
        rotY = truck.phase === 'returning' ? -Math.PI / 2 : Math.PI / 2;
      } else {
        const u = easeInOutQuad((t - 0.28) / 0.72);
        wx = truck.phase === 'returning' ? 14.8 : 13.2;
        wz = bayZ + (gsZ - bayZ) * u;
        const dirSign = gsZ >= bayZ ? 1 : -1;
        rotY =
          truck.phase === 'returning'
            ? dirSign >= 0
              ? Math.PI
              : 0
            : dirSign >= 0
              ? 0
              : Math.PI;
      }

      if (!tv.smoothPos) {
        tv.smoothPos = new THREE.Vector3(wx, 0.25, wz);
        tv.group.position.copy(tv.smoothPos);
        tv.currentQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      } else {
        tv.smoothPos.x += (wx - tv.smoothPos.x) * alpha;
        tv.smoothPos.z += (wz - tv.smoothPos.z) * alpha;
        tv.group.position.set(tv.smoothPos.x, 0.25, tv.smoothPos.z);
        slerpYawShortest(tv.currentQuat, rotY, 11, delta);
      }
      tv.group.quaternion.copy(tv.currentQuat);
      tv.cargoMesh.visible = truck.cargo > 1;
    }

    for (const [id, tv] of this.trucks) {
      if (!this.activeTruckIds.has(id)) {
        this.root.remove(tv.group);
        this.trucks.delete(id);
      }
    }

    // 2. Sync & animate Customer Vehicles across up to 3 forecourt pump lanes
    this.activeCarIds.clear();
    const startX = 14.8;
    const stopX = gsX - 0.95;
    const laneOffsets = [-0.75, 0.25, 1.25];

    for (let idx = 0; idx < sim.cars.length; idx++) {
      const car = sim.cars[idx];
      this.activeCarIds.add(car.id);
      let cv = this.cars.get(car.id);
      if (!cv) {
        cv = this.createCarVisual(car);
        this.cars.set(car.id, cv);
        this.root.add(cv.group);
      }

      const laneZ = gsZ + laneOffsets[idx % laneOffsets.length];
      let wx = stopX;
      if (car.phase === 'arriving') {
        wx = startX + (stopX - startX) * easeInOutQuad(car.progress);
      } else if (car.phase === 'leaving') {
        const u = easeInOutQuad(car.progress - 1);
        wx = stopX - (stopX - 13.2) * u;
      }

      if (cv.smoothX === null) {
        cv.smoothX = wx;
      } else {
        cv.smoothX += (wx - cv.smoothX) * alpha;
      }

      const targetYaw = car.phase === 'leaving' ? -Math.PI / 2 : Math.PI / 2;
      slerpYawShortest(cv.currentQuat, targetYaw, 12, delta);
      cv.group.position.set(cv.smoothX, 0.22, laneZ);
      cv.group.quaternion.copy(cv.currentQuat);
    }

    for (const [id, cv] of this.cars) {
      if (!this.activeCarIds.has(id)) {
        this.root.remove(cv.group);
        this.cars.delete(id);
      }
    }
  }

  public dispose(): void {
    this.trucks.clear();
    this.cars.clear();
    this.root.clear();
  }
}

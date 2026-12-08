import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CustomerCar, TankerTruck } from '../sim/types';
import { getRotatedSize, gridToWorldX, gridToWorldZ } from '../sim/worldGen';
import { useGameStore } from '../store/useGameStore';
import {
  getFluidMaterial,
  MAT_BLUE_BRAND,
  MAT_CHARCOAL,
  MAT_CHROME,
  MAT_CUTAWAY_RIM,
  MAT_CUTAWAY_SHELL_DOUBLE,
  MAT_DARK_STEEL,
  MAT_GLASS_WINDOW,
  MAT_HEADLIGHT,
  MAT_RUBBER,
  MAT_STEEL,
  MAT_TAILLIGHT,
  MAT_WHITE_PANEL,
} from './CutawayMaterials';

/** Silky 60fps interpolated Tanker Semi-Truck with detailed cab, chrome cutaway tank & wheels */
const AnimatedTankerTruck: React.FC<{
  truckId: string;
  fluid: TankerTruck['fluid'];
  cutaway: boolean;
  gsZ: number;
}> = React.memo(({ truckId, fluid, cutaway, gsZ }) => {
  const groupRef = useRef<THREE.Group>(null);
  const cargoRef = useRef<THREE.Mesh>(null);
  const smoothPos = useRef<THREE.Vector3 | null>(null);
  const fluidMat = getFluidMaterial(fluid, true);

  useFrame((_, delta) => {
    const state = useGameStore.getState().sim;
    const truck = state.trucks.find((t) => t.id === truckId);
    if (!truck || !groupRef.current) return;

    const bay = state.buildings.find((b) => b.id === truck.fromBuildingId);
    const bayZ = bay ? gridToWorldZ(bay.gz) : 4;
    const t = truck.progress;

    let wx = 13.2;
    let wz = bayZ;
    let rotY = 0;

    if (t < 0.35) {
      const u = t / 0.35;
      const startX = bay ? gridToWorldX(bay.gx) + 2 : 8;
      wx = startX + (13.2 - startX) * u;
      wz = bayZ;
      rotY = truck.phase === 'returning' ? -Math.PI / 2 : Math.PI / 2;
    } else {
      const u = (t - 0.35) / 0.65;
      wx = truck.phase === 'returning' ? 14.8 : 13.2;
      wz = bayZ + (gsZ - bayZ) * u;
      rotY = truck.phase === 'returning' ? Math.PI : 0;
    }

    if (!smoothPos.current) {
      smoothPos.current = new THREE.Vector3(wx, 0.25, wz);
      groupRef.current.position.copy(smoothPos.current);
    } else {
      const alpha = Math.min(1, delta * 14);
      smoothPos.current.x += (wx - smoothPos.current.x) * alpha;
      smoothPos.current.z += (wz - smoothPos.current.z) * alpha;
      groupRef.current.position.set(smoothPos.current.x, 0.25, smoothPos.current.z);
    }
    groupRef.current.rotation.y = rotY;

    if (cargoRef.current) {
      cargoRef.current.visible = truck.cargo > 1;
    }
  });

  return (
    <group ref={groupRef} position={[13.2, 0.25, 0]}>
      {/* Chassis Frame */}
      <mesh position={[0, 0.22, 0.1]} material={MAT_DARK_STEEL}>
        <boxGeometry args={[0.92, 0.14, 3.6]} />
      </mesh>
      {/* Tractor Cab with Sleeper & Chrome Grille */}
      <mesh position={[0, 0.65, 1.38]} material={MAT_WHITE_PANEL} castShadow>
        <boxGeometry args={[1.08, 0.96, 1.02]} />
      </mesh>
      <mesh position={[0, 0.45, 1.98]} material={MAT_BLUE_BRAND}>
        <boxGeometry args={[0.98, 0.56, 0.32]} />
      </mesh>
      {/* Windshield & Chrome Grille */}
      <mesh position={[0, 0.82, 1.9]} material={MAT_GLASS_WINDOW}>
        <boxGeometry args={[0.94, 0.36, 0.04]} />
      </mesh>
      <mesh position={[0, 0.44, 2.15]} material={MAT_CHROME}>
        <boxGeometry args={[0.64, 0.32, 0.03]} />
      </mesh>
      {/* Headlights */}
      <mesh position={[-0.36, 0.36, 2.15]} material={MAT_HEADLIGHT}>
        <boxGeometry args={[0.16, 0.12, 0.03]} />
      </mesh>
      <mesh position={[0.36, 0.36, 2.15]} material={MAT_HEADLIGHT}>
        <boxGeometry args={[0.16, 0.12, 0.03]} />
      </mesh>
      {/* Dual Chrome Exhaust Stacks */}
      <mesh position={[-0.56, 0.96, 0.92]} material={MAT_CHROME}>
        <cylinderGeometry args={[0.045, 0.045, 1.1, 8]} />
      </mesh>
      <mesh position={[0.56, 0.96, 0.92]} material={MAT_CHROME}>
        <cylinderGeometry args={[0.045, 0.045, 1.1, 8]} />
      </mesh>

      {/* Cylindrical Chrome Tanker Trailer with Domed End Caps */}
      <mesh
        position={[0, 0.72, -0.52]}
        rotation={[Math.PI / 2, 0, 0]}
        material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_CHROME}
        castShadow
      >
        <cylinderGeometry
          args={[
            0.58,
            0.58,
            2.65,
            18,
            1,
            cutaway,
            cutaway ? 0.5 : 0,
            cutaway ? Math.PI * 1.45 : Math.PI * 2,
          ]}
        />
      </mesh>
      <mesh position={[0, 0.72, -1.84]} material={MAT_CHROME}>
        <sphereGeometry args={[0.58, 14, 10]} />
      </mesh>
      <mesh position={[0, 0.72, 0.8]} material={MAT_CHROME}>
        <sphereGeometry args={[0.58, 14, 10]} />
      </mesh>

      {/* Cutaway Glowing Rim & Live Cargo Level */}
      {cutaway && (
        <>
          <mesh position={[0.48, 0.72, -0.52]} material={MAT_CUTAWAY_RIM}>
            <boxGeometry args={[0.045, 0.96, 2.65]} />
          </mesh>
          <mesh
            ref={cargoRef}
            position={[0, 0.66, -0.52]}
            rotation={[Math.PI / 2, 0, 0]}
            material={fluidMat}
          >
            <cylinderGeometry args={[0.48, 0.48, 2.45, 14]} />
          </mesh>
        </>
      )}

      {/* Rear Taillights */}
      <mesh position={[-0.36, 0.28, -1.78]} material={MAT_TAILLIGHT}>
        <boxGeometry args={[0.18, 0.1, 0.04]} />
      </mesh>
      <mesh position={[0.36, 0.28, -1.78]} material={MAT_TAILLIGHT}>
        <boxGeometry args={[0.18, 0.1, 0.04]} />
      </mesh>

      {/* Multi-Axle Wheels with Chrome Hubcaps */}
      {[-1.42, -0.68, 1.38].map((wzWheel, wi) => (
        <React.Fragment key={wi}>
          <mesh position={[-0.55, 0.02, wzWheel]} rotation={[0, 0, Math.PI / 2]} material={MAT_RUBBER}>
            <cylinderGeometry args={[0.25, 0.25, 0.15, 10]} />
          </mesh>
          <mesh position={[-0.63, 0.02, wzWheel]} rotation={[0, 0, Math.PI / 2]} material={MAT_CHROME}>
            <cylinderGeometry args={[0.13, 0.13, 0.02, 8]} />
          </mesh>
          <mesh position={[0.55, 0.02, wzWheel]} rotation={[0, 0, Math.PI / 2]} material={MAT_RUBBER}>
            <cylinderGeometry args={[0.25, 0.25, 0.15, 10]} />
          </mesh>
          <mesh position={[0.63, 0.02, wzWheel]} rotation={[0, 0, Math.PI / 2]} material={MAT_CHROME}>
            <cylinderGeometry args={[0.13, 0.13, 0.02, 8]} />
          </mesh>
        </React.Fragment>
      ))}
    </group>
  );
});

/** Silky 60fps interpolated Customer Car with cabin glass, lights & wheels */
const AnimatedCustomerCar: React.FC<{
  carId: string;
  color: string;
  laneIndex: number;
  gsX: number;
  gsZ: number;
}> = React.memo(({ carId, color, laneIndex, gsX, gsZ }) => {
  const groupRef = useRef<THREE.Group>(null);
  const smoothX = useRef<number | null>(null);

  const bodyMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color,
        metalness: 0.42,
        roughness: 0.26,
        envMapIntensity: 1.1,
      }),
    [color]
  );

  const laneZ = gsZ + (laneIndex % 2 === 0 ? -0.35 : 0.85);

  useFrame((_, delta) => {
    const state = useGameStore.getState().sim;
    const car = state.cars.find((c) => c.id === carId);
    if (!car || !groupRef.current) return;

    const startX = 14.8;
    const stopX = gsX - 0.95;
    let wx = stopX;
    if (car.phase === 'arriving') {
      wx = startX + (stopX - startX) * car.progress;
    } else if (car.phase === 'leaving') {
      const u = car.progress - 1;
      wx = stopX - (stopX - 13.2) * u;
    }

    if (smoothX.current === null) {
      smoothX.current = wx;
    } else {
      smoothX.current += (wx - smoothX.current) * Math.min(1, delta * 14);
    }

    groupRef.current.position.set(smoothX.current, 0.22, laneZ);
    groupRef.current.rotation.y = car.phase === 'leaving' ? -Math.PI / 2 : Math.PI / 2;
  });

  return (
    <group ref={groupRef} position={[14.8, 0.22, laneZ]}>
      {/* Main Sleek Body */}
      <mesh position={[0, 0.28, 0]} material={bodyMat} castShadow>
        <boxGeometry args={[0.9, 0.4, 1.82]} />
      </mesh>
      {/* Cabin Roof */}
      <mesh position={[0, 0.56, -0.08]} material={bodyMat} castShadow>
        <boxGeometry args={[0.78, 0.3, 0.98]} />
      </mesh>
      {/* Front & Rear Windshields */}
      <mesh position={[0, 0.55, 0.42]} material={MAT_GLASS_WINDOW}>
        <boxGeometry args={[0.72, 0.24, 0.03]} />
      </mesh>
      <mesh position={[0, 0.55, -0.58]} material={MAT_GLASS_WINDOW}>
        <boxGeometry args={[0.72, 0.24, 0.03]} />
      </mesh>
      {/* Headlights & Taillights */}
      <mesh position={[-0.3, 0.3, 0.92]} material={MAT_HEADLIGHT}>
        <boxGeometry args={[0.2, 0.1, 0.03]} />
      </mesh>
      <mesh position={[0.3, 0.3, 0.92]} material={MAT_HEADLIGHT}>
        <boxGeometry args={[0.2, 0.1, 0.03]} />
      </mesh>
      <mesh position={[-0.3, 0.3, -0.92]} material={MAT_TAILLIGHT}>
        <boxGeometry args={[0.2, 0.1, 0.03]} />
      </mesh>
      <mesh position={[0.3, 0.3, -0.92]} material={MAT_TAILLIGHT}>
        <boxGeometry args={[0.2, 0.1, 0.03]} />
      </mesh>
      {/* Wheels */}
      {[-0.55, 0.58].map((wz, wi) => (
        <React.Fragment key={wi}>
          <mesh position={[-0.45, 0.06, wz]} rotation={[0, 0, Math.PI / 2]} material={MAT_RUBBER}>
            <cylinderGeometry args={[0.18, 0.18, 0.12, 10]} />
          </mesh>
          <mesh position={[0.45, 0.06, wz]} rotation={[0, 0, Math.PI / 2]} material={MAT_RUBBER}>
            <cylinderGeometry args={[0.18, 0.18, 0.12, 10]} />
          </mesh>
        </React.Fragment>
      ))}
    </group>
  );
});

export const TrafficSystem: React.FC = React.memo(() => {
  // Only re-render React when the SET of active truck/car IDs changes — NOT on every 0.1s progress update!
  const truckRosterKey = useGameStore((s) =>
    s.sim.trucks.map((t) => `${t.id}:${t.fluid}`).join(',')
  );
  const carRosterKey = useGameStore((s) =>
    s.sim.cars.map((c) => `${c.id}:${c.color}`).join(',')
  );
  const cutaway = useGameStore((s) => s.cutawayEnabled);
  const structureVersion = useGameStore((s) => s.structureVersion);

  const { trucks, cars, gsPos } = useMemo(() => {
    const sim = useGameStore.getState().sim;
    const gasStation = sim.buildings.find((b) => b.kind === 'gas_station');
    const pos = gasStation
      ? {
          x:
            gridToWorldX(gasStation.gx) +
            ((getRotatedSize(gasStation.kind, gasStation.rotation).w - 1) * 2) / 2,
          z:
            gridToWorldZ(gasStation.gz) +
            ((getRotatedSize(gasStation.kind, gasStation.rotation).d - 1) * 2) / 2,
        }
      : { x: 18, z: 0 };

    const tList: Array<{ id: string; fluid: TankerTruck['fluid'] }> = sim.trucks.map((t) => ({
      id: t.id,
      fluid: t.fluid,
    }));
    const cList: Array<{ id: string; color: CustomerCar['color'] }> = sim.cars.map((c) => ({
      id: c.id,
      color: c.color,
    }));
    return { trucks: tList, cars: cList, gsPos: pos };
  }, [truckRosterKey, carRosterKey, structureVersion]);

  void MAT_CHARCOAL;
  void MAT_STEEL;

  return (
    <group>
      {trucks.map((truck) => (
        <AnimatedTankerTruck
          key={truck.id}
          truckId={truck.id}
          fluid={truck.fluid}
          cutaway={cutaway}
          gsZ={gsPos.z}
        />
      ))}

      {cars.map((car, idx) => (
        <AnimatedCustomerCar
          key={car.id}
          carId={car.id}
          color={car.color}
          laneIndex={idx}
          gsX={gsPos.x}
          gsZ={gsPos.z}
        />
      ))}
    </group>
  );
});

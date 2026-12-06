import React from 'react';
import { FLUID_META } from '../sim/catalog';
import { getRotatedSize, gridToWorldX, gridToWorldZ } from '../sim/worldGen';
import { useGameStore } from '../store/useGameStore';
import {
  MAT_BLUE_BRAND,
  MAT_CHARCOAL,
  MAT_CUTAWAY_RIM,
  MAT_CUTAWAY_SHELL_DOUBLE,
  MAT_STEEL,
  MAT_WHITE_PANEL,
} from './CutawayMaterials';

export const TrafficSystem: React.FC = () => {
  const trucks = useGameStore((s) => s.sim.trucks);
  const cars = useGameStore((s) => s.sim.cars);
  const buildings = useGameStore((s) => s.sim.buildings);
  const cutaway = useGameStore((s) => s.cutawayEnabled);

  const gasStation = buildings.find((b) => b.kind === 'gas_station');
  const gsPos = gasStation
    ? {
        x:
          gridToWorldX(gasStation.gx) +
          ((getRotatedSize(gasStation.kind, gasStation.rotation).w - 1) * 2) / 2,
        z:
          gridToWorldZ(gasStation.gz) +
          ((getRotatedSize(gasStation.kind, gasStation.rotation).d - 1) * 2) / 2,
      }
    : { x: 18, z: 0 };

  return (
    <group>
      {/* 3D Tanker Semi-Trucks along Highway (x ~ 13.2 outbound / 14.8 inbound) */}
      {trucks.map((truck) => {
        const bay = buildings.find((b) => b.id === truck.fromBuildingId);
        const bayZ = bay ? gridToWorldZ(bay.gz) : 4;
        const t = truck.progress;
        // Two-segment path: bay -> highway -> gas station
        let wx = 13.2;
        let wz = bayZ;
        let rotY = 0;

        if (t < 0.35) {
          const u = t / 0.35;
          const startX = bay ? gridToWorldX(bay.gx) + 2 : 8;
          wx = startX + (13.2 - startX) * u;
          wz = bayZ;
          rotY = Math.PI / 2;
        } else {
          const u = (t - 0.35) / 0.65;
          wx = truck.phase === 'returning' ? 14.8 : 13.2;
          wz = bayZ + (gsPos.z - bayZ) * u;
          rotY = truck.phase === 'returning' ? Math.PI : 0;
        }

        const meta = FLUID_META[truck.fluid];
        const hasCargo = truck.cargo > 1;

        return (
          <group key={truck.id} position={[wx, 0.25, wz]} rotation={[0, rotY, 0]}>
            {/* Tractor Cab */}
            <mesh position={[0, 0.55, 1.35]} material={MAT_WHITE_PANEL} castShadow>
              <boxGeometry args={[1.05, 0.95, 0.95]} />
            </mesh>
            <mesh position={[0, 0.62, 1.84]} material={MAT_BLUE_BRAND}>
              <boxGeometry args={[0.92, 0.42, 0.05]} />
            </mesh>
            {/* Cylindrical Chrome Tanker Trailer (Cutaway shows golden fuel!) */}
            <mesh
              position={[0, 0.68, -0.45]}
              rotation={[Math.PI / 2, 0, 0]}
              material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_STEEL}
              castShadow
            >
              <cylinderGeometry
                args={[0.56, 0.56, 2.55, 16, 1, cutaway, cutaway ? 0.5 : 0, cutaway ? Math.PI * 1.45 : Math.PI * 2]}
              />
            </mesh>
            {cutaway && (
              <>
                <mesh position={[0.45, 0.68, -0.45]} material={MAT_CUTAWAY_RIM}>
                  <boxGeometry args={[0.04, 0.95, 2.55]} />
                </mesh>
                {hasCargo && (
                  <mesh position={[0, 0.62, -0.45]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.48, 0.48, 2.35, 14]} />
                    <meshStandardMaterial color={meta.color} emissive={meta.emissive} emissiveIntensity={0.65} />
                  </mesh>
                )}
              </>
            )}
            {/* Wheels */}
            {[-1.3, -0.4, 1.25].map((wzWheel, wi) => (
              <React.Fragment key={wi}>
                <mesh position={[-0.54, 0, wzWheel]} rotation={[0, 0, Math.PI / 2]} material={MAT_CHARCOAL}>
                  <cylinderGeometry args={[0.24, 0.24, 0.14, 10]} />
                </mesh>
                <mesh position={[0.54, 0, wzWheel]} rotation={[0, 0, Math.PI / 2]} material={MAT_CHARCOAL}>
                  <cylinderGeometry args={[0.24, 0.24, 0.14, 10]} />
                </mesh>
              </React.Fragment>
            ))}
          </group>
        );
      })}

      {/* Customer Cars Fueling at Gas Station */}
      {cars.map((car, idx) => {
        const laneZ = gsPos.z + (idx % 2 === 0 ? -0.35 : 0.85);
        const startX = 14.8;
        const stopX = gsPos.x - 0.95;
        let wx = stopX;
        if (car.phase === 'arriving') {
          wx = startX + (stopX - startX) * car.progress;
        } else if (car.phase === 'leaving') {
          const u = car.progress - 1;
          wx = stopX - (stopX - 13.2) * u;
        }

        return (
          <group key={car.id} position={[wx, 0.28, laneZ]} rotation={[0, car.phase === 'leaving' ? -Math.PI / 2 : Math.PI / 2, 0]}>
            <mesh position={[0, 0.28, 0]} castShadow>
              <boxGeometry args={[0.85, 0.42, 1.75]} />
              <meshStandardMaterial color={car.color} metalness={0.35} roughness={0.28} />
            </mesh>
            <mesh position={[0, 0.56, -0.1]} castShadow>
              <boxGeometry args={[0.74, 0.3, 0.95]} />
              <meshStandardMaterial color={car.color} metalness={0.35} roughness={0.28} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

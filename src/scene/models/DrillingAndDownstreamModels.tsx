import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLUID_META } from '../../sim/catalog';
import { BuildingInstance, FluidType } from '../../sim/types';
import {
  MAT_BLUE_BRAND,
  MAT_CHARCOAL,
  MAT_CUTAWAY_RIM,
  MAT_CUTAWAY_SHELL_DOUBLE,
  MAT_DARK_STEEL,
  MAT_SAFETY_RED,
  MAT_SAFETY_YELLOW,
  MAT_STEEL,
  MAT_WHITE_PANEL,
} from '../CutawayMaterials';
import { ScaleWorker } from '../ScaleWorker';

export const FrackingRigModel: React.FC<{ efficiency: number; cutaway: boolean }> = ({
  efficiency,
  cutaway,
}) => {
  const pulseRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (pulseRef.current) {
      const s = 1 + Math.sin(clock.elapsedTime * 5) * 0.12 * (0.4 + efficiency);
      pulseRef.current.scale.set(s, 1, s);
    }
  });

  return (
    <group>
      {/* Pad */}
      <mesh position={[0, 0.1, 0]} receiveShadow>
        <boxGeometry args={[5.4, 0.2, 3.5]} />
        <meshStandardMaterial color="#b9ad99" roughness={0.9} />
      </mesh>
      {/* Frack Pump Trucks */}
      {[-1.5, -0.5, 0.5].map((x, idx) => (
        <group key={idx} position={[x, 0.52, -0.9]}>
          <mesh material={MAT_SAFETY_RED} castShadow>
            <boxGeometry args={[0.72, 0.58, 1.3]} />
          </mesh>
          <mesh position={[0, 0.05, 0.78]} material={MAT_WHITE_PANEL}>
            <boxGeometry args={[0.66, 0.45, 0.36]} />
          </mesh>
        </group>
      ))}
      {/* Wellhead & Workover Derrick */}
      <mesh position={[1.45, 1.75, 0.35]} material={MAT_DARK_STEEL} castShadow>
        <cylinderGeometry args={[0.16, 0.32, 3.3, 8]} />
      </mesh>

      {/* Deep Vertical + 90-Degree Horizontal Shale Wellbore */}
      <group position={[1.45, 0, 0.35]}>
        {/* Vertical Section Down to -7.2 */}
        <mesh position={[0, -3.6, 0]} material={MAT_STEEL}>
          <cylinderGeometry args={[0.16, 0.16, 7.2, 12]} />
        </mesh>
        {/* 90° Horizontal Leg Inside Shale Layer */}
        <mesh position={[-2.4, -7.15, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT_STEEL}>
          <cylinderGeometry args={[0.15, 0.15, 4.8, 12]} />
        </mesh>
        {/* Glowing Hydraulic Fracturing Micro-Fissures */}
        <mesh ref={pulseRef} position={[-2.6, -7.15, 0]}>
          <boxGeometry args={[4.4, 0.35, cutaway ? 2.6 : 1.6]} />
          <meshStandardMaterial
            color="#ff7b00"
            emissive="#ff5500"
            emissiveIntensity={0.6 + efficiency * 1.2}
            transparent
            opacity={0.72}
          />
        </mesh>
      </group>
    </group>
  );
};

export const OffshoreRigModel: React.FC<{ efficiency: number; cutaway: boolean }> = ({
  efficiency,
  cutaway,
}) => {
  const drillRef = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (drillRef.current) {
      drillRef.current.rotation.y += delta * (1.0 + efficiency * 6);
    }
  });

  return (
    <group>
      {/* 4 Steel Jacket Legs Anchored to Seabed (-3.2) */}
      {[
        [-1.8, -1.8],
        [1.8, -1.8],
        [-1.8, 1.8],
        [1.8, 1.8],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, -0.55, lz]} material={MAT_DARK_STEEL} castShadow>
          <cylinderGeometry args={[0.24, 0.32, 5.3, 10]} />
        </mesh>
      ))}
      {/* Main Offshore Operations Deck */}
      <mesh position={[0, 2.15, 0]} material={MAT_SAFETY_YELLOW} castShadow receiveShadow>
        <boxGeometry args={[5.2, 0.42, 5.2]} />
      </mesh>
      {/* Living Quarters & Control Module */}
      <mesh position={[1.2, 3.0, -1.1]} material={MAT_WHITE_PANEL} castShadow>
        <boxGeometry args={[2.1, 1.3, 2.0]} />
      </mesh>
      {/* Helipad with "H" */}
      <group position={[1.55, 3.72, -1.1]}>
        <mesh material={MAT_DARK_STEEL}>
          <cylinderGeometry args={[1.15, 1.15, 0.12, 18]} />
        </mesh>
        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.85, 0.98, 24]} />
          <meshBasicMaterial color="#facc15" />
        </mesh>
      </group>
      {/* Tall Drilling Derrick */}
      <mesh position={[-0.85, 4.45, 0.35]} material={MAT_SAFETY_RED} castShadow>
        <cylinderGeometry args={[0.28, 0.72, 4.3, 4]} />
      </mesh>
      {/* Subsea Riser Reaching Seabed Reservoir */}
      <mesh ref={drillRef} position={[-0.85, -2.5, 0.35]} material={MAT_CHARCOAL}>
        <cylinderGeometry args={[0.2, 0.2, 9.2, 12]} />
      </mesh>
      {cutaway && (
        <mesh position={[-0.65, -2.5, 0.55]} material={MAT_CUTAWAY_RIM}>
          <boxGeometry args={[0.05, 9.0, 0.05]} />
        </mesh>
      )}
    </group>
  );
};

export const LoadingBayModel: React.FC<{ fluid?: FluidType; fillRatio: number }> = ({
  fluid,
  fillRatio,
}) => {
  const meta = fluid ? FLUID_META[fluid] : FLUID_META.gasoline;
  return (
    <group>
      <mesh position={[0, 0.1, 0]} receiveShadow>
        <boxGeometry args={[3.6, 0.2, 3.6]} />
        <meshStandardMaterial color="#8b95a2" roughness={0.85} />
      </mesh>
      {/* Gantry Columns & Canopy */}
      <mesh position={[-1.2, 1.2, -1.2]} material={MAT_DARK_STEEL} castShadow>
        <boxGeometry args={[0.2, 2.2, 0.2]} />
      </mesh>
      <mesh position={[1.2, 1.2, -1.2]} material={MAT_DARK_STEEL} castShadow>
        <boxGeometry args={[0.2, 2.2, 0.2]} />
      </mesh>
      <mesh position={[0, 2.35, 0]} material={MAT_BLUE_BRAND} castShadow>
        <boxGeometry args={[3.2, 0.2, 2.9]} />
      </mesh>
      {/* Buffer Header Tank with Color Indicator */}
      <mesh position={[-0.95, 1.05, 0.8]} material={MAT_STEEL} castShadow>
        <cylinderGeometry args={[0.55, 0.55, 1.65, 16]} />
      </mesh>
      <mesh position={[-0.95, 0.4 + Math.max(0.1, fillRatio) * 0.65, 0.8]}>
        <cylinderGeometry args={[0.58, 0.58, Math.max(0.15, fillRatio * 1.2), 16]} />
        <meshStandardMaterial color={meta.color} emissive={meta.emissive} emissiveIntensity={0.5} />
      </mesh>
    </group>
  );
};

export const GasStationModel: React.FC<{
  building: BuildingInstance;
  cutaway: boolean;
}> = ({ building, cutaway }) => {
  // Determine dominant stocked fuel color for the signature underground cutaway tank
  const entries = Object.entries(building.buffers) as Array<[FluidType, number]>;
  let dominant: FluidType = 'gasoline';
  let total = 0;
  let best = -1;
  for (const [f, amt] of entries) {
    if (!amt) continue;
    total += amt;
    if (amt > best) {
      best = amt;
      dominant = f;
    }
  }
  const fillRatio = Math.max(0.08, Math.min(0.95, total / 600));
  const meta = FLUID_META[dominant];

  return (
    <group>
      {/* Forecourt Concrete Pad */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[7.4, 0.16, 7.4]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.8} />
      </mesh>

      {/* Station Convenience Kiosk */}
      <group position={[1.9, 0.85, -1.8]}>
        <mesh material={MAT_WHITE_PANEL} castShadow>
          <boxGeometry args={[2.6, 1.45, 2.4]} />
        </mesh>
        <mesh position={[0, 0.62, 0]} material={MAT_BLUE_BRAND}>
          <boxGeometry args={[2.75, 0.28, 2.55]} />
        </mesh>
      </group>

      {/* Fuel Canopy & Dispensers */}
      <group position={[-0.95, 0, 0.45]}>
        <mesh position={[-1.4, 1.35, 0]} material={MAT_WHITE_PANEL} castShadow>
          <boxGeometry args={[0.25, 2.5, 0.25]} />
        </mesh>
        <mesh position={[1.4, 1.35, 0]} material={MAT_WHITE_PANEL} castShadow>
          <boxGeometry args={[0.25, 2.5, 0.25]} />
        </mesh>
        <mesh position={[0, 2.65, 0]} material={MAT_BLUE_BRAND} castShadow>
          <boxGeometry args={[4.2, 0.3, 3.2]} />
        </mesh>
        {/* Two Dispenser Pumps */}
        {[-0.65, 0.65].map((px, i) => (
          <group key={i} position={[px, 0.72, 0]}>
            <mesh material={MAT_WHITE_PANEL} castShadow>
              <boxGeometry args={[0.52, 1.25, 0.42]} />
            </mesh>
            <mesh position={[0, 0.35, 0.22]} material={MAT_BLUE_BRAND}>
              <boxGeometry args={[0.42, 0.35, 0.04]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* SIGNATURE EXPLODED WORKS UNDERGROUND CUTAWAY STORAGE TANK */}
      <group position={[0.2, -1.75, 1.45]}>
        <mesh
          rotation={[0, 0, Math.PI / 2]}
          material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_STEEL}
        >
          <cylinderGeometry
            args={[1.05, 1.05, 4.6, 22, 1, cutaway, cutaway ? Math.PI * 0.65 : 0, cutaway ? Math.PI * 1.35 : Math.PI * 2]}
          />
        </mesh>
        {/* Glowing Orange Cutaway Rim */}
        {cutaway && (
          <group>
            <mesh position={[0, 1.02, 0.45]} material={MAT_CUTAWAY_RIM}>
              <boxGeometry args={[4.6, 0.06, 0.06]} />
            </mesh>
            <mesh position={[0, -1.02, 0.45]} material={MAT_CUTAWAY_RIM}>
              <boxGeometry args={[4.6, 0.06, 0.06]} />
            </mesh>
            {/* Dynamic Golden Fuel Level Inside Underground Tank */}
            <mesh position={[0, -0.95 + fillRatio * 0.9, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.92 * Math.sqrt(fillRatio), 0.92 * Math.sqrt(fillRatio), 4.35, 18]} />
              <meshStandardMaterial
                color={meta.color}
                emissive={meta.emissive}
                emissiveIntensity={0.65}
              />
            </mesh>
          </group>
        )}
        {/* Vertical Feed Riser Up to Pumps */}
        <mesh position={[-1.15, 1.2, -1.0]} material={MAT_STEEL}>
          <cylinderGeometry args={[0.1, 0.1, 1.8, 10]} />
        </mesh>
      </group>

      <ScaleWorker position={[1.9, 0.16, 0.65]} rotationY={-0.6} />
    </group>
  );
};

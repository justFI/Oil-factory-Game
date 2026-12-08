import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FluidType } from '../../sim/types';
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

export const StorageTankModel: React.FC<{
  cutaway: boolean;
  fluid?: FluidType;
  fillRatio: number;
  isGhost?: boolean;
}> = React.memo(({ cutaway, fluid, fillRatio, isGhost = false }) => {
  const activeFluid = fluid ?? 'crude';
  const fluidMat = getFluidMaterial(activeFluid, true);
  const clampedFill = Math.max(0.08, Math.min(0.92, fillRatio));
  const liquidHeight = 2.05 * clampedFill;
  const shellThetaStart = cutaway ? Math.PI * 0.68 : 0;
  const shellThetaLen = cutaway ? Math.PI * 1.38 : Math.PI * 2;

  return (
    <group>
      {/* Concrete Containment Bund Pad + Low Perimeter Safety Wall */}
      <mesh position={[0, 0.1, 0]} material={MAT_CONCRETE_PAD} receiveShadow castShadow={!isGhost}>
        <boxGeometry args={[3.6, 0.2, 3.6]} />
      </mesh>
      <mesh position={[0, 0.26, -1.72]} material={MAT_CONCRETE_PAD}>
        <boxGeometry args={[3.6, 0.2, 0.14]} />
      </mesh>
      <mesh position={[0, 0.26, 1.72]} material={MAT_CONCRETE_PAD}>
        <boxGeometry args={[3.6, 0.2, 0.14]} />
      </mesh>
      <mesh position={[-1.72, 0.26, 0]} material={MAT_CONCRETE_PAD}>
        <boxGeometry args={[0.14, 0.2, 3.3]} />
      </mesh>
      <mesh position={[1.72, 0.26, 0]} material={MAT_CONCRETE_PAD}>
        <boxGeometry args={[0.14, 0.2, 3.3]} />
      </mesh>

      {/* Main Vertical Steel Tank Shell */}
      <mesh
        position={[0, 1.42, 0]}
        material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_WHITE_PANEL}
        castShadow={!isGhost}
        receiveShadow
      >
        <cylinderGeometry
          args={[1.4, 1.4, 2.42, 26, 1, cutaway, shellThetaStart, shellThetaLen]}
        />
      </mesh>

      {/* Structural Wind Girder Rings */}
      {[0.7, 1.55, 2.58].map((ry, idx) => (
        <mesh key={idx} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_DARK_STEEL}>
          <torusGeometry
            args={[1.42, 0.035, 6, 26, cutaway ? Math.PI * 1.36 : Math.PI * 2]}
          />
        </mesh>
      ))}

      {/* Exterior Safety Handrail Around Top Rim */}
      <mesh position={[0, 2.84, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_SAFETY_YELLOW}>
        <torusGeometry args={[1.36, 0.025, 6, 26, cutaway ? Math.PI * 1.32 : Math.PI * 2]} />
      </mesh>

      {/* External Access Stairway on Back-Left */}
      <mesh
        position={[-1.46, 1.4, -0.55]}
        rotation={[0.42, 0, 0]}
        material={MAT_DARK_STEEL}
      >
        <boxGeometry args={[0.24, 2.5, 0.12]} />
      </mesh>

      {/* Roof (Solid mode) vs Floating Pontoon Roof + Liquid Level (Cutaway mode) */}
      {!cutaway ? (
        <group>
          <mesh position={[0, 2.65, 0]} material={MAT_STEEL} castShadow={!isGhost}>
            <cylinderGeometry args={[1.4, 1.4, 0.08, 24]} />
          </mesh>
          {/* Roof Breather Vent */}
          <mesh position={[0, 2.82, 0]} material={MAT_SAFETY_RED}>
            <cylinderGeometry args={[0.16, 0.2, 0.26, 10]} />
          </mesh>
        </group>
      ) : (
        <group>
          {/* Glowing Orange Cutaway Seam Edges */}
          <mesh
            position={[Math.sin(shellThetaStart) * 1.4, 1.42, Math.cos(shellThetaStart) * 1.4]}
            material={MAT_CUTAWAY_RIM}
          >
            <boxGeometry args={[0.065, 2.42, 0.065]} />
          </mesh>
          <mesh
            position={[
              Math.sin(shellThetaStart + shellThetaLen) * 1.4,
              1.42,
              Math.cos(shellThetaStart + shellThetaLen) * 1.4,
            ]}
            material={MAT_CUTAWAY_RIM}
          >
            <boxGeometry args={[0.065, 2.42, 0.065]} />
          </mesh>
          {/* Dynamic Stored Fluid Column */}
          <mesh position={[0, 0.24 + liquidHeight / 2, 0]} material={fluidMat}>
            <cylinderGeometry args={[1.28, 1.28, liquidHeight, 22]} />
          </mesh>
          {/* Internal Floating-Roof Pontoon Disc riding on top of liquid! */}
          <mesh position={[0, 0.28 + liquidHeight, 0]} material={MAT_CHROME}>
            <cylinderGeometry args={[1.27, 1.27, 0.1, 22]} />
          </mesh>
          <mesh position={[0, 0.36 + liquidHeight, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_SAFETY_YELLOW}>
            <torusGeometry args={[1.22, 0.04, 6, 22]} />
          </mesh>
        </group>
      )}
    </group>
  );
});

export const BoosterPumpModel: React.FC<{
  efficiency: number;
  cutaway: boolean;
  isGhost?: boolean;
}> = React.memo(({ efficiency, cutaway, isGhost = false }) => {
  const impellerRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (isGhost || !impellerRef.current) return;
    impellerRef.current.rotation.z += Math.min(delta, 0.05) * (1.2 + efficiency * 12);
  });

  return (
    <group>
      {/* Heavy Skid Pad */}
      <mesh position={[0, 0.1, 0]} material={MAT_CONCRETE_PAD} receiveShadow castShadow={!isGhost}>
        <boxGeometry args={[1.76, 0.2, 1.76]} />
      </mesh>
      <mesh position={[0, 0.24, 0]} material={MAT_DARK_STEEL}>
        <boxGeometry args={[1.55, 0.1, 1.25]} />
      </mesh>

      {/* Finned Industrial Electric Motor (Right) */}
      <group position={[0.38, 0.68, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={MAT_BLUE_BRAND} castShadow={!isGhost}>
          <cylinderGeometry args={[0.36, 0.36, 0.78, 16]} />
        </mesh>
        {/* Motor Cooling Ribs */}
        {[-0.24, -0.08, 0.08, 0.24].map((rx, i) => (
          <mesh key={i} position={[rx, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT_DARK_STEEL}>
            <cylinderGeometry args={[0.39, 0.39, 0.04, 16]} />
          </mesh>
        ))}
        {/* Terminal Junction Box on Top */}
        <mesh position={[0, 0.42, 0]} material={MAT_DARK_STEEL}>
          <boxGeometry args={[0.26, 0.16, 0.26]} />
        </mesh>
      </group>

      {/* Drive Shaft Coupling */}
      <mesh position={[-0.08, 0.68, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT_CHROME}>
        <cylinderGeometry args={[0.14, 0.14, 0.24, 12]} />
      </mesh>

      {/* Centrifugal Volute Casing (Left) */}
      <mesh
        position={[-0.36, 0.68, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_DARK_STEEL}
        castShadow={!isGhost}
      >
        <cylinderGeometry
          args={[0.52, 0.52, 0.44, 18, 1, cutaway, 0, cutaway ? Math.PI * 1.32 : Math.PI * 2]}
        />
      </mesh>
      {/* Top Discharge Flanged Nozzle & Pressure Gauge */}
      <mesh position={[-0.36, 1.22, 0]} material={MAT_STEEL}>
        <cylinderGeometry args={[0.14, 0.16, 0.36, 12]} />
      </mesh>
      <mesh position={[-0.36, 1.46, 0]} material={MAT_WHITE_PANEL}>
        <cylinderGeometry args={[0.14, 0.14, 0.06, 12]} />
      </mesh>

      {/* High-Speed Centrifugal Impeller */}
      <group ref={impellerRef} position={[-0.36, 0.68, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={MAT_CHROME}>
          <cylinderGeometry args={[0.12, 0.12, 0.24, 10]} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 3]} material={MAT_SAFETY_YELLOW}>
            <boxGeometry args={[0.78, 0.08, 0.18]} />
          </mesh>
        ))}
      </group>

      {cutaway && (
        <mesh position={[-0.36, 0.68, 0.23]} material={MAT_CUTAWAY_RIM}>
          <torusGeometry args={[0.5, 0.04, 8, 22]} />
        </mesh>
      )}
    </group>
  );
});

export const CatCrackerModel: React.FC<{
  efficiency: number;
  cutaway: boolean;
  isGhost?: boolean;
}> = React.memo(({ efficiency, cutaway, isGhost = false }) => {
  const bedRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (isGhost || !bedRef.current) return;
    bedRef.current.scale.y = 1 + Math.sin(clock.elapsedTime * 6.5) * 0.08 * (0.3 + efficiency);
  });

  const shellThetaStart = cutaway ? Math.PI * 0.68 : 0;
  const shellThetaLen = cutaway ? Math.PI * 1.38 : Math.PI * 2;

  return (
    <group>
      {/* Concrete Slab */}
      <mesh position={[0, 0.14, 0]} material={MAT_CONCRETE_PAD} receiveShadow castShadow={!isGhost}>
        <boxGeometry args={[5.6, 0.28, 3.65]} />
      </mesh>

      {/* Industrial Structural Steel Frame Around Reactor & Regenerator */}
      {[
        [-2.2, -1.35],
        [-2.2, 1.35],
        [0.05, -1.35],
        [0.05, 1.35],
        [2.3, -1.35],
        [2.3, 1.35],
      ].map(([sx, sz], i) => (
        <mesh key={i} position={[sx, 2.25, sz]} material={MAT_DARK_STEEL}>
          <boxGeometry args={[0.12, 4.2, 0.12]} />
        </mesh>
      ))}
      {/* Elevated Catwalk Deck Connecting Twin Vessels */}
      <mesh position={[0.05, 3.2, -1.15]} material={MAT_DARK_STEEL}>
        <boxGeometry args={[4.6, 0.1, 0.65]} />
      </mesh>
      <mesh position={[0.05, 3.55, -1.45]} material={MAT_SAFETY_YELLOW}>
        <boxGeometry args={[4.6, 0.05, 0.05]} />
      </mesh>

      {/* Reactor Column (Left) */}
      <group position={[-1.15, 0, 0]}>
        <mesh position={[0, 0.52, 0]} material={MAT_DARK_STEEL}>
          <cylinderGeometry args={[0.98, 1.08, 0.5, 22]} />
        </mesh>
        <mesh
          position={[0, 2.75, 0]}
          material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_STEEL}
          castShadow={!isGhost}
        >
          <cylinderGeometry
            args={[0.94, 0.94, 4.7, 24, 1, cutaway, shellThetaStart, shellThetaLen]}
          />
        </mesh>
        <mesh position={[0, 5.1, 0]} material={MAT_CHROME} castShadow={!isGhost}>
          <sphereGeometry args={[0.94, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        </mesh>
        {/* Top Cyclone Vent Stack */}
        <mesh position={[0, 6.2, 0]} material={MAT_STEEL}>
          <cylinderGeometry args={[0.24, 0.3, 0.6, 12]} />
        </mesh>
        {cutaway && (
          <group>
            <mesh
              position={[Math.sin(shellThetaStart) * 0.94, 2.75, Math.cos(shellThetaStart) * 0.94]}
              material={MAT_CUTAWAY_RIM}
            >
              <boxGeometry args={[0.065, 4.7, 0.065]} />
            </mesh>
            <mesh
              position={[
                Math.sin(shellThetaStart + shellThetaLen) * 0.94,
                2.75,
                Math.cos(shellThetaStart + shellThetaLen) * 0.94,
              ]}
              material={MAT_CUTAWAY_RIM}
            >
              <boxGeometry args={[0.065, 4.7, 0.065]} />
            </mesh>
            <mesh position={[0, 2.75, 0]} material={MAT_CUTAWAY_INTERIOR_GLOW}>
              <cylinderGeometry
                args={[0.85, 0.85, 4.5, 18, 1, true, shellThetaStart, shellThetaLen]}
              />
            </mesh>
            {/* Glowing Catalytic Fluidized Bed */}
            <mesh ref={bedRef} position={[0, 1.9, 0]} material={MAT_CATALYST_BED}>
              <cylinderGeometry args={[0.8, 0.8, 2.25, 18]} />
            </mesh>
            {/* Internal Cyclone Dipleg */}
            <mesh position={[0, 3.85, 0]} material={MAT_CHROME}>
              <cylinderGeometry args={[0.22, 0.14, 1.5, 12]} />
            </mesh>
          </group>
        )}
      </group>

      {/* Regenerator Vessel (Right) */}
      <group position={[1.22, 0, 0]}>
        <mesh position={[0, 2.15, 0]} material={MAT_DARK_STEEL} castShadow={!isGhost}>
          <cylinderGeometry args={[1.0, 1.0, 3.7, 22]} />
        </mesh>
        <mesh position={[0, 4.05, 0]} material={MAT_STEEL} castShadow={!isGhost}>
          <coneGeometry args={[1.0, 0.95, 22]} />
        </mesh>
        {/* Regenerator Flue Gas Stack with Red Warning Band */}
        <mesh position={[0, 5.15, 0]} material={MAT_CHARCOAL} castShadow={!isGhost}>
          <cylinderGeometry args={[0.22, 0.28, 1.55, 12]} />
        </mesh>
        <mesh position={[0, 5.65, 0]} material={MAT_SAFETY_RED}>
          <cylinderGeometry args={[0.235, 0.245, 0.22, 12]} />
        </mesh>
      </group>

      {/* Upper & Diagonal Catalyst Standpipe Loop */}
      <mesh position={[0.05, 3.85, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT_STEEL} castShadow={!isGhost}>
        <cylinderGeometry args={[0.24, 0.24, 2.45, 12]} />
      </mesh>
      <mesh position={[0.05, 1.9, 0.45]} rotation={[0, 0, 0.92]} material={MAT_COPPER} castShadow={!isGhost}>
        <cylinderGeometry args={[0.18, 0.18, 2.55, 12]} />
      </mesh>
    </group>
  );
});

export const DesulfurizerModel: React.FC<{
  efficiency: number;
  cutaway: boolean;
  isGhost?: boolean;
}> = React.memo(({ cutaway, isGhost = false }) => {
  return (
    <group>
      {/* Concrete Foundation */}
      <mesh position={[0, 0.12, 0]} material={MAT_CONCRETE_PAD} receiveShadow castShadow={!isGhost}>
        <boxGeometry args={[3.65, 0.24, 3.65]} />
      </mesh>

      {/* High-Pressure Hydrotreating Reactor Vessel (Left-Back) */}
      <group position={[-0.72, 0, -0.45]}>
        <mesh position={[0, 1.92, 0]} material={MAT_STEEL} castShadow={!isGhost}>
          <cylinderGeometry args={[0.72, 0.72, 3.35, 20]} />
        </mesh>
        <mesh position={[0, 3.6, 0]} material={MAT_CHROME} castShadow={!isGhost}>
          <sphereGeometry args={[0.72, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        </mesh>
        {/* Bolted Pressure Collar Bands */}
        {[1.1, 2.1, 3.1].map((by, i) => (
          <mesh key={i} position={[0, by, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_DARK_STEEL}>
            <torusGeometry args={[0.74, 0.04, 6, 20]} />
          </mesh>
        ))}
        {/* Glowing Ultra-Low Sulfur Clean Fuel Ring */}
        <mesh position={[0, 2.75, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_CLEAN_RING}>
          <torusGeometry args={[0.76, 0.055, 8, 22]} />
        </mesh>
      </group>

      {/* Hydrogen Compressor Skid (Left-Front) */}
      <group position={[-0.85, 0.56, 0.95]}>
        <mesh material={MAT_BLUE_BRAND} castShadow={!isGhost}>
          <boxGeometry args={[1.15, 0.65, 0.85]} />
        </mesh>
        <mesh position={[0, 0.42, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT_CHROME}>
          <cylinderGeometry args={[0.18, 0.18, 0.85, 12]} />
        </mesh>
      </group>

      {/* Overhead Gas Transfer Arch Pipe */}
      <mesh position={[0.12, 3.25, 0.05]} rotation={[0, -0.45, Math.PI / 2]} material={MAT_COPPER}>
        <cylinderGeometry args={[0.13, 0.13, 1.95, 10]} />
      </mesh>

      {/* Bright Yellow Sulfur Recovery Hopper (Signature Video Reference!) */}
      <group position={[0.88, 0, 0.45]}>
        {/* Support Legs */}
        {[
          [-0.42, -0.42],
          [0.42, -0.42],
          [-0.42, 0.42],
          [0.42, 0.42],
        ].map(([lx, lz], i) => (
          <mesh key={i} position={[lx, 0.45, lz]} material={MAT_DARK_STEEL}>
            <boxGeometry args={[0.1, 0.72, 0.1]} />
          </mesh>
        ))}
        {/* Tapered Hopper Body */}
        <mesh position={[0, 1.48, 0]} material={MAT_SAFETY_YELLOW} castShadow={!isGhost}>
          <cylinderGeometry args={[0.76, 0.48, 1.85, 18]} />
        </mesh>
        {/* Top Crystalline Yellow Sulfur Mound */}
        <mesh position={[0, 2.45, 0]} material={MAT_SULFUR_CRYSTAL}>
          <coneGeometry args={[0.68, 0.48, 14]} />
        </mesh>
        {cutaway && (
          <group>
            <mesh position={[0, 1.48, 0.68]} material={MAT_CUTAWAY_RIM}>
              <boxGeometry args={[0.88, 1.25, 0.08]} />
            </mesh>
            <mesh position={[0, 1.4, 0.73]} material={MAT_SULFUR_CRYSTAL}>
              <boxGeometry args={[0.74, 1.05, 0.05]} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
});

export const FlareStackModel: React.FC<{
  efficiency: number;
  isGhost?: boolean;
}> = React.memo(({ efficiency, isGhost = false }) => {
  const flameOuterRef = useRef<THREE.Mesh>(null);
  const flameCoreRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (isGhost) return;
    const active = efficiency > 0.04;
    const t = clock.elapsedTime;
    const f1 = active ? 0.9 + Math.sin(t * 17) * 0.24 : 0.25;
    const f2 = active ? 0.85 + Math.cos(t * 23) * 0.22 : 0.2;
    if (flameOuterRef.current) {
      flameOuterRef.current.scale.set(f1, f1 * (active ? 1.55 : 0.48), f1);
    }
    if (flameCoreRef.current) {
      flameCoreRef.current.scale.set(f2 * 0.62, f2 * (active ? 1.15 : 0.35), f2 * 0.62);
    }
  });

  return (
    <group>
      {/* Concrete Base Pad & Knockout Drum */}
      <mesh position={[0, 0.1, 0]} material={MAT_CONCRETE_PAD} receiveShadow castShadow={!isGhost}>
        <boxGeometry args={[1.76, 0.2, 1.76]} />
      </mesh>
      <mesh position={[-0.42, 0.5, 0.32]} rotation={[0, 0, Math.PI / 2]} material={MAT_DARK_STEEL}>
        <cylinderGeometry args={[0.24, 0.24, 0.75, 12]} />
      </mesh>

      {/* Central Steel Flare Riser Pipe */}
      <mesh position={[0, 3.3, 0]} material={MAT_CHARCOAL} castShadow={!isGhost}>
        <cylinderGeometry args={[0.13, 0.24, 6.4, 12]} />
      </mesh>

      {/* Tapered 4-Leg Lattice Derrick Support Frame */}
      {[
        [-0.45, -0.45, 0.06, -0.06],
        [0.45, -0.45, 0.06, 0.06],
        [-0.45, 0.45, -0.06, -0.06],
        [0.45, 0.45, -0.06, 0.06],
      ].map(([x, z, rx, rz], i) => (
        <mesh key={i} position={[x * 0.65, 2.8, z * 0.65]} rotation={[rx, 0, rz]} material={MAT_STEEL}>
          <cylinderGeometry args={[0.032, 0.048, 5.2, 6]} />
        </mesh>
      ))}
      {/* Horizontal Lattice Rings */}
      {[1.5, 3.0, 4.5, 5.6].map((y, i) => {
        const r = 0.42 - i * 0.06;
        return (
          <mesh key={i} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_SAFETY_RED}>
            <torusGeometry args={[r, 0.025, 6, 4]} />
          </mesh>
        );
      })}

      {/* Flare Tip Wind Shield */}
      <mesh position={[0, 6.45, 0]} material={MAT_STEEL}>
        <cylinderGeometry args={[0.22, 0.16, 0.36, 12]} />
      </mesh>

      {/* Dual-Layer Animated Flame Plume */}
      <mesh ref={flameOuterRef} position={[0, 6.95, 0]} material={MAT_FLAME_OUTER}>
        <coneGeometry args={[0.38, 1.3, 12]} />
      </mesh>
      <mesh ref={flameCoreRef} position={[0, 6.82, 0]} material={MAT_FLAME_CORE}>
        <coneGeometry args={[0.26, 0.95, 10]} />
      </mesh>
    </group>
  );
});

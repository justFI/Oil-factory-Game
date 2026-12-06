import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLUID_META } from '../../sim/catalog';
import { FluidType } from '../../sim/types';
import {
  MAT_BLUE_BRAND,
  MAT_CHARCOAL,
  MAT_CUTAWAY_RIM,
  MAT_CUTAWAY_SHELL_DOUBLE,
  MAT_DARK_STEEL,
  MAT_SAFETY_YELLOW,
  MAT_STEEL,
} from '../CutawayMaterials';

export const StorageTankModel: React.FC<{
  cutaway: boolean;
  fluid?: FluidType;
  fillRatio: number;
}> = ({ cutaway, fluid, fillRatio }) => {
  const meta = fluid ? FLUID_META[fluid] : FLUID_META.crude;
  const clampedFill = Math.max(0.06, Math.min(0.95, fillRatio));
  const shellThetaStart = cutaway ? Math.PI * 0.68 : 0;
  const shellThetaLen = cutaway ? Math.PI * 1.38 : Math.PI * 2;

  return (
    <group>
      <mesh position={[0, 0.1, 0]} receiveShadow>
        <boxGeometry args={[3.5, 0.2, 3.5]} />
        <meshStandardMaterial color="#8f9aa6" roughness={0.85} />
      </mesh>
      <mesh
        position={[0, 1.35, 0]}
        material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_STEEL}
        castShadow
      >
        <cylinderGeometry args={[1.38, 1.38, 2.3, 24, 1, cutaway, shellThetaStart, shellThetaLen]} />
      </mesh>
      {!cutaway && (
        <mesh position={[0, 2.5, 0]} material={MAT_STEEL} castShadow>
          <cylinderGeometry args={[1.38, 1.38, 0.08, 24]} />
        </mesh>
      )}
      {cutaway && (
        <group>
          <mesh
            position={[Math.sin(shellThetaStart) * 1.38, 1.35, Math.cos(shellThetaStart) * 1.38]}
            material={MAT_CUTAWAY_RIM}
          >
            <boxGeometry args={[0.06, 2.3, 0.06]} />
          </mesh>
          <mesh
            position={[
              Math.sin(shellThetaStart + shellThetaLen) * 1.38,
              1.35,
              Math.cos(shellThetaStart + shellThetaLen) * 1.38,
            ]}
            material={MAT_CUTAWAY_RIM}
          >
            <boxGeometry args={[0.06, 2.3, 0.06]} />
          </mesh>
          <mesh position={[0, 0.25 + (2.0 * clampedFill) / 2, 0]}>
            <cylinderGeometry args={[1.26, 1.26, 2.0 * clampedFill, 20]} />
            <meshStandardMaterial
              color={meta.color}
              emissive={meta.emissive}
              emissiveIntensity={0.45}
              roughness={0.22}
              metalness={0.3}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};

export const BoosterPumpModel: React.FC<{ efficiency: number; cutaway: boolean }> = ({
  efficiency,
  cutaway,
}) => {
  const impellerRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (impellerRef.current) {
      impellerRef.current.rotation.z += delta * (1.2 + efficiency * 11);
    }
  });

  return (
    <group>
      <mesh position={[0, 0.1, 0]} receiveShadow>
        <boxGeometry args={[1.7, 0.2, 1.7]} />
        <meshStandardMaterial color="#88929e" roughness={0.85} />
      </mesh>
      <mesh position={[0.32, 0.62, 0]} material={MAT_BLUE_BRAND} castShadow>
        <cylinderGeometry args={[0.38, 0.38, 0.72, 14]} />
      </mesh>
      <mesh
        position={[-0.28, 0.62, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_DARK_STEEL}
        castShadow
      >
        <cylinderGeometry args={[0.48, 0.48, 0.42, 16, 1, cutaway, 0, cutaway ? Math.PI * 1.3 : Math.PI * 2]} />
      </mesh>
      <group ref={impellerRef} position={[-0.28, 0.62, 0]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 4]} material={MAT_SAFETY_YELLOW}>
            <boxGeometry args={[0.68, 0.1, 0.18]} />
          </mesh>
        ))}
      </group>
      {cutaway && (
        <mesh position={[-0.28, 0.62, 0.22]} material={MAT_CUTAWAY_RIM}>
          <torusGeometry args={[0.46, 0.035, 8, 20]} />
        </mesh>
      )}
    </group>
  );
};

export const CatCrackerModel: React.FC<{ efficiency: number; cutaway: boolean }> = ({
  efficiency,
  cutaway,
}) => {
  const bedRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (bedRef.current) {
      bedRef.current.scale.y = 1 + Math.sin(clock.elapsedTime * 6) * 0.08 * (0.3 + efficiency);
    }
  });

  const shellThetaStart = cutaway ? Math.PI * 0.68 : 0;
  const shellThetaLen = cutaway ? Math.PI * 1.38 : Math.PI * 2;

  return (
    <group>
      <mesh position={[0, 0.14, 0]} receiveShadow>
        <boxGeometry args={[5.5, 0.28, 3.6]} />
        <meshStandardMaterial color="#8d97a4" roughness={0.85} />
      </mesh>
      {/* Reactor Column (Left) */}
      <group position={[-1.15, 0, 0]}>
        <mesh
          position={[0, 2.6, 0]}
          material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_STEEL}
          castShadow
        >
          <cylinderGeometry args={[0.92, 0.92, 4.8, 22, 1, cutaway, shellThetaStart, shellThetaLen]} />
        </mesh>
        <mesh position={[0, 5.0, 0]} material={MAT_STEEL} castShadow>
          <sphereGeometry args={[0.92, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        </mesh>
        {cutaway && (
          <group>
            <mesh
              position={[Math.sin(shellThetaStart) * 0.92, 2.6, Math.cos(shellThetaStart) * 0.92]}
              material={MAT_CUTAWAY_RIM}
            >
              <boxGeometry args={[0.06, 4.8, 0.06]} />
            </mesh>
            {/* Glowing Catalytic Fluidized Bed */}
            <mesh ref={bedRef} position={[0, 1.85, 0]}>
              <cylinderGeometry args={[0.8, 0.8, 2.2, 18]} />
              <meshStandardMaterial
                color="#ff5e00"
                emissive="#ff4500"
                emissiveIntensity={0.7 + efficiency * 1.4}
              />
            </mesh>
          </group>
        )}
      </group>

      {/* Regenerator Vessel (Right) */}
      <group position={[1.2, 0, 0]}>
        <mesh position={[0, 2.1, 0]} material={MAT_DARK_STEEL} castShadow>
          <cylinderGeometry args={[0.98, 0.98, 3.7, 20]} />
        </mesh>
        <mesh position={[0, 4.0, 0]} material={MAT_DARK_STEEL} castShadow>
          <coneGeometry args={[0.98, 0.9, 20]} />
        </mesh>
      </group>

      {/* Overhead Catalyst Transfer Riser */}
      <mesh position={[0, 3.7, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT_STEEL} castShadow>
        <cylinderGeometry args={[0.24, 0.24, 2.4, 12]} />
      </mesh>
    </group>
  );
};

export const DesulfurizerModel: React.FC<{ efficiency: number; cutaway: boolean }> = ({
  efficiency,
  cutaway,
}) => {
  return (
    <group>
      <mesh position={[0, 0.12, 0]} receiveShadow>
        <boxGeometry args={[3.6, 0.24, 3.6]} />
        <meshStandardMaterial color="#8f9aa6" roughness={0.85} />
      </mesh>
      {/* Hydrotreating Reactor Tower */}
      <mesh position={[-0.7, 1.85, -0.4]} material={MAT_STEEL} castShadow>
        <cylinderGeometry args={[0.68, 0.68, 3.3, 18]} />
      </mesh>
      {/* Yellow Sulfur Recovery Hopper (Video Reference!) */}
      <group position={[0.85, 0, 0.45]}>
        <mesh position={[0, 1.1, 0]} material={MAT_SAFETY_YELLOW} castShadow>
          <cylinderGeometry args={[0.72, 0.55, 1.9, 16]} />
        </mesh>
        {cutaway && (
          <mesh position={[0, 1.15, 0.48]} material={MAT_CUTAWAY_RIM}>
            <boxGeometry args={[0.85, 1.2, 0.08]} />
          </mesh>
        )}
      </group>
      {/* Glowing Clean Fuel Indicator Ring */}
      <mesh position={[-0.7, 2.7, -0.4]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.7, 0.05, 8, 20]} />
        <meshStandardMaterial
          color="#ffe04d"
          emissive="#ffd000"
          emissiveIntensity={0.4 + efficiency * 1.3}
        />
      </mesh>
    </group>
  );
};

export const FlareStackModel: React.FC<{ efficiency: number }> = ({ efficiency }) => {
  const flameRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (flameRef.current) {
      const active = efficiency > 0.04;
      const flicker = active ? 0.85 + Math.sin(clock.elapsedTime * 18) * 0.25 : 0.18;
      flameRef.current.scale.set(flicker, flicker * (active ? 1.45 : 0.4), flicker);
    }
  });

  return (
    <group>
      <mesh position={[0, 0.1, 0]} receiveShadow>
        <boxGeometry args={[1.7, 0.2, 1.7]} />
        <meshStandardMaterial color="#858f9b" roughness={0.85} />
      </mesh>
      <mesh position={[0, 3.1, 0]} material={MAT_CHARCOAL} castShadow>
        <cylinderGeometry args={[0.14, 0.26, 6.0, 12]} />
      </mesh>
      <mesh ref={flameRef} position={[0, 6.35, 0]}>
        <coneGeometry args={[0.35, 1.15, 12]} />
        <meshStandardMaterial
          color="#ff9100"
          emissive="#ff5500"
          emissiveIntensity={2.2}
          transparent
          opacity={0.9}
        />
      </mesh>
    </group>
  );
};

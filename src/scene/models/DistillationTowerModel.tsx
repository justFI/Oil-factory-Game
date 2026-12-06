import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  MAT_CUTAWAY_INTERIOR_GLOW,
  MAT_CUTAWAY_RIM,
  MAT_CUTAWAY_SHELL_DOUBLE,
  MAT_DARK_STEEL,
  MAT_STEEL,
} from '../CutawayMaterials';
import { ScaleWorker } from '../ScaleWorker';

interface DistillationTowerModelProps {
  efficiency: number;
  cutaway: boolean;
}

const TRAY_COLORS = [
  { color: '#5c2614', emissive: '#ff4d00' }, // Bottom: Heavy oil ~350°C
  { color: '#9c3e12', emissive: '#ff6a00' },
  { color: '#d46b14', emissive: '#ff8c1a' }, // Middle: Diesel
  { color: '#f59e0b', emissive: '#ffb81c' }, // Upper-mid: Gasoline
  { color: '#fbbf24', emissive: '#ffd24d' },
  { color: '#7dd3fc', emissive: '#38bdf8' }, // Top: LPG vapors
];

export const DistillationTowerModel: React.FC<DistillationTowerModelProps> = ({
  efficiency,
  cutaway,
}) => {
  const bubblesRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const bubbleSeeds = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => ({
        angle: (i * 2.3999) % (Math.PI * 2),
        radius: 0.25 + ((i * 17) % 10) * 0.065,
        offset: (i * 0.37) % 1,
      })),
    []
  );

  useFrame(({ clock }) => {
    if (!bubblesRef.current) return;
    const t = clock.elapsedTime * (0.25 + efficiency * 0.9);
    for (let i = 0; i < bubbleSeeds.length; i++) {
      const seed = bubbleSeeds[i];
      const h = ((t + seed.offset) % 1) * 7.6 + 1.0;
      dummy.position.set(
        Math.cos(seed.angle) * seed.radius,
        h,
        Math.sin(seed.angle) * seed.radius
      );
      const s = efficiency > 0.05 ? 0.09 + Math.sin(t * 4 + i) * 0.03 : 0.001;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      bubblesRef.current.setMatrixAt(i, dummy.matrix);
    }
    bubblesRef.current.instanceMatrix.needsUpdate = true;
  });

  // Cut out the front-facing 115 degrees (approx PI*0.05 .. PI*0.68) when cutaway is enabled
  const shellThetaStart = cutaway ? Math.PI * 0.68 : 0;
  const shellThetaLen = cutaway ? Math.PI * 1.38 : Math.PI * 2;

  return (
    <group>
      {/* Heavy Foundation Slab */}
      <mesh position={[0, 0.18, 0]} receiveShadow castShadow>
        <boxGeometry args={[5.4, 0.36, 5.4]} />
        <meshStandardMaterial color="#8e97a3" roughness={0.85} />
      </mesh>

      {/* Preheater Furnace Box beside the Tower */}
      <group position={[-1.75, 0.95, 0.7]}>
        <mesh material={MAT_DARK_STEEL} castShadow>
          <boxGeometry args={[1.35, 1.4, 1.55]} />
        </mesh>
        {/* Glowing Furnace Window */}
        <mesh position={[0, 0, 0.79]}>
          <planeGeometry args={[0.7, 0.5]} />
          <meshStandardMaterial
            color="#ff5500"
            emissive="#ff4400"
            emissiveIntensity={0.4 + efficiency * 1.8}
          />
        </mesh>
        {/* Furnace Chimney */}
        <mesh position={[0, 1.35, 0]} material={MAT_STEEL} castShadow>
          <cylinderGeometry args={[0.2, 0.25, 1.4, 12]} />
        </mesh>
      </group>

      {/* Main 12-Story Fractional Distillation Column */}
      <group position={[0.45, 0, -0.15]}>
        {/* Outer Steel Cylinder (Sliced in Cutaway Mode) */}
        <mesh
          position={[0, 4.9, 0]}
          material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_STEEL}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[1.22, 1.22, 9.2, 28, 1, cutaway, shellThetaStart, shellThetaLen]} />
        </mesh>

        {/* Top Dome Cap */}
        <mesh position={[0, 9.5, 0]} material={MAT_STEEL} castShadow>
          <sphereGeometry args={[1.22, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        </mesh>

        {/* Exterior Steel Maintenance Platforms & Guardrails */}
        {[2.4, 5.2, 7.8].map((y, idx) => (
          <group key={idx} position={[0, y, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} material={MAT_DARK_STEEL}>
              <ringGeometry
                args={[
                  1.24,
                  1.62,
                  24,
                  1,
                  cutaway ? Math.PI * 0.18 : 0,
                  cutaway ? Math.PI * 1.4 : Math.PI * 2,
                ]}
              />
            </mesh>
          </group>
        ))}

        {/* CUTAWAY INTERNAL VISUALIZATION */}
        {cutaway && (
          <group>
            {/* Glowing Orange Cutaway Vertical Edge Strips */}
            <mesh
              position={[
                Math.sin(shellThetaStart) * 1.22,
                4.9,
                Math.cos(shellThetaStart) * 1.22,
              ]}
              material={MAT_CUTAWAY_RIM}
            >
              <boxGeometry args={[0.07, 9.2, 0.07]} />
            </mesh>
            <mesh
              position={[
                Math.sin(shellThetaStart + shellThetaLen) * 1.22,
                4.9,
                Math.cos(shellThetaStart + shellThetaLen) * 1.22,
              ]}
              material={MAT_CUTAWAY_RIM}
            >
              <boxGeometry args={[0.07, 9.2, 0.07]} />
            </mesh>
            {/* Top & Bottom Orange Cutaway Arcs */}
            <mesh position={[0, 9.48, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_CUTAWAY_RIM}>
              <torusGeometry args={[1.21, 0.045, 8, 28, Math.PI * 0.65]} />
            </mesh>
            <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_CUTAWAY_RIM}>
              <torusGeometry args={[1.21, 0.045, 8, 28, Math.PI * 0.65]} />
            </mesh>

            {/* Warm Interior Backplate & Glow */}
            <mesh position={[0, 4.9, 0]} material={MAT_CUTAWAY_INTERIOR_GLOW}>
              <cylinderGeometry args={[1.12, 1.12, 8.9, 20, 1, true, shellThetaStart, shellThetaLen]} />
            </mesh>
            <pointLight position={[0, 4.8, 0.6]} color="#ffaa33" intensity={3.2 + efficiency * 3} distance={8} />

            {/* 6 Stacked Bubble-Cap Perforated Trays (Hot Red-Orange Bottom -> Golden Middle -> Cyan Top) */}
            {TRAY_COLORS.map((tray, i) => {
              const ty = 1.4 + i * 1.32;
              return (
                <group key={i} position={[0, ty, 0]}>
                  <mesh>
                    <cylinderGeometry args={[1.08, 1.08, 0.14, 20]} />
                    <meshStandardMaterial
                      color={tray.color}
                      emissive={tray.emissive}
                      emissiveIntensity={0.45 + efficiency * 0.9}
                      metalness={0.35}
                      roughness={0.3}
                    />
                  </mesh>
                  {/* Bubble Caps */}
                  {[-0.45, 0, 0.45].map((cx, ci) => (
                    <mesh key={ci} position={[cx, 0.12, 0.25]}>
                      <cylinderGeometry args={[0.1, 0.12, 0.14, 8]} />
                      <meshStandardMaterial color="#f59e0b" metalness={0.6} roughness={0.25} />
                    </mesh>
                  ))}
                </group>
              );
            })}

            {/* Rising Vapor Bubbles */}
            <instancedMesh ref={bubblesRef} args={[undefined, undefined, 24]}>
              <sphereGeometry args={[1, 8, 8]} />
              <meshStandardMaterial
                color="#ffe082"
                emissive="#ffb300"
                emissiveIntensity={1.2}
                transparent
                opacity={0.85}
              />
            </instancedMesh>
          </group>
        )}
      </group>

      {/* Exploded Works Scale Worker at Base of Tower */}
      <ScaleWorker position={[1.85, 0.36, 1.95]} rotationY={-0.4} />
    </group>
  );
};

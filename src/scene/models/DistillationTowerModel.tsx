import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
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
} from '../CutawayMaterials';
import { ScaleWorker } from '../ScaleWorker';

interface DistillationTowerModelProps {
  efficiency: number;
  cutaway: boolean;
  isGhost?: boolean;
}

const TRAY_DEFS = [
  { color: '#6b2714', emissive: '#ff4d00' }, // Bottom: Heavy residual ~350°C
  { color: '#a84414', emissive: '#ff6a00' },
  { color: '#db7316', emissive: '#ff8c1a' }, // Mid: Diesel
  { color: '#f5a60b', emissive: '#ffb81c' }, // Upper-mid: Gasoline
  { color: '#fcc638', emissive: '#ffd24d' },
  { color: '#7dd3fc', emissive: '#38bdf8' }, // Top: LPG vapors
];

// Shared cached tray materials (no per-instance shader recompilation!)
const TRAY_MATS = TRAY_DEFS.map(
  (t) =>
    new THREE.MeshStandardMaterial({
      color: t.color,
      emissive: t.emissive,
      emissiveIntensity: 0.95,
      metalness: 0.38,
      roughness: 0.28,
    })
);

const MAT_FURNACE_GLOW = new THREE.MeshStandardMaterial({
  color: '#ff6600',
  emissive: '#ff4800',
  emissiveIntensity: 1.8,
  toneMapped: false,
});

const MAT_BUBBLE = new THREE.MeshStandardMaterial({
  color: '#ffe082',
  emissive: '#ffb300',
  emissiveIntensity: 1.35,
  transparent: true,
  opacity: 0.85,
  toneMapped: false,
});

const _dummy = new THREE.Object3D();

export const DistillationTowerModel: React.FC<DistillationTowerModelProps> = React.memo(
  ({ efficiency, cutaway, isGhost = false }) => {
    const bubblesRef = useRef<THREE.InstancedMesh>(null);
    const bubbleSeeds = useMemo(
      () =>
        Array.from({ length: 24 }, (_, i) => ({
          angle: (i * 2.3999) % (Math.PI * 2),
          radius: 0.24 + ((i * 17) % 10) * 0.068,
          offset: (i * 0.37) % 1,
        })),
      []
    );

    useFrame(({ clock }) => {
      if (isGhost || !bubblesRef.current || !cutaway) return;
      const t = clock.elapsedTime * (0.28 + efficiency * 0.95);
      for (let i = 0; i < bubbleSeeds.length; i++) {
        const seed = bubbleSeeds[i];
        const h = ((t + seed.offset) % 1) * 7.6 + 1.0;
        _dummy.position.set(
          Math.cos(seed.angle) * seed.radius,
          h,
          Math.sin(seed.angle) * seed.radius
        );
        const s = efficiency > 0.05 ? 0.085 + Math.sin(t * 4 + i) * 0.025 : 0.03;
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        bubblesRef.current.setMatrixAt(i, _dummy.matrix);
      }
      bubblesRef.current.instanceMatrix.needsUpdate = true;
    });

    const shellThetaStart = cutaway ? Math.PI * 0.68 : 0;
    const shellThetaLen = cutaway ? Math.PI * 1.38 : Math.PI * 2;

    return (
      <group>
        {/* Heavy Beveled Foundation Slab with Anchor Pedestals */}
        <mesh position={[0, 0.18, 0]} material={MAT_CONCRETE_PAD} receiveShadow castShadow={!isGhost}>
          <boxGeometry args={[5.5, 0.36, 5.5]} />
        </mesh>
        <mesh position={[0, 0.38, 0]} material={MAT_DARK_STEEL}>
          <boxGeometry args={[5.2, 0.06, 5.2]} />
        </mesh>

        {/* Industrial Preheater Furnace Box beside the Tower */}
        <group position={[-1.78, 0.36, 0.72]}>
          <mesh position={[0, 0.78, 0]} material={MAT_DARK_STEEL} castShadow={!isGhost}>
            <boxGeometry args={[1.42, 1.56, 1.65]} />
          </mesh>
          {/* Furnace Steel Stiffener Ribs */}
          {[-0.5, 0, 0.5].map((rz, idx) => (
            <mesh key={idx} position={[0, 0.78, rz]} material={MAT_CHARCOAL}>
              <boxGeometry args={[1.48, 1.58, 0.08]} />
            </mesh>
          ))}
          {/* Glowing Firebox Window + Frame */}
          <mesh position={[0, 0.75, 0.84]} material={MAT_FURNACE_GLOW}>
            <planeGeometry args={[0.74, 0.52]} />
          </mesh>
          <mesh position={[0, 0.75, 0.835]} material={MAT_SAFETY_RED}>
            <boxGeometry args={[0.84, 0.62, 0.02]} />
          </mesh>
          {/* Tapered Exhaust Stack with Safety Bands */}
          <mesh position={[0, 2.35, -0.1]} material={MAT_STEEL} castShadow={!isGhost}>
            <cylinderGeometry args={[0.18, 0.28, 1.7, 14]} />
          </mesh>
          <mesh position={[0, 2.95, -0.1]} material={MAT_SAFETY_RED}>
            <cylinderGeometry args={[0.195, 0.21, 0.22, 14]} />
          </mesh>
          {/* Insulated Hot Crude Transfer Pipe into Column Base */}
          <mesh
            position={[1.05, 0.85, -0.55]}
            rotation={[0, 0.45, Math.PI / 2]}
            material={MAT_COPPER}
          >
            <cylinderGeometry args={[0.14, 0.14, 1.65, 10]} />
          </mesh>
        </group>

        {/* Side Heat Exchanger Drum (Shell-and-Tube) */}
        <group position={[-1.55, 0.95, -1.55]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={MAT_STEEL} castShadow={!isGhost}>
            <cylinderGeometry args={[0.42, 0.42, 1.75, 16]} />
          </mesh>
          <mesh position={[-0.88, 0, 0]} material={MAT_BLUE_ACCENT}>
            <sphereGeometry args={[0.42, 14, 10]} />
          </mesh>
          <mesh position={[0.88, 0, 0]} material={MAT_DARK_STEEL}>
            <sphereGeometry args={[0.42, 14, 10]} />
          </mesh>
          {/* Saddle Supports */}
          <mesh position={[-0.55, -0.4, 0]} material={MAT_DARK_STEEL}>
            <boxGeometry args={[0.16, 0.42, 0.7]} />
          </mesh>
          <mesh position={[0.55, -0.4, 0]} material={MAT_DARK_STEEL}>
            <boxGeometry args={[0.16, 0.42, 0.7]} />
          </mesh>
        </group>

        {/* Main 12-Story Fractional Distillation Column */}
        <group position={[0.52, 0, -0.12]}>
          {/* Structural Column Skirt Base */}
          <mesh position={[0, 0.62, 0]} material={MAT_DARK_STEEL} castShadow={!isGhost}>
            <cylinderGeometry args={[1.28, 1.38, 0.56, 24]} />
          </mesh>

          {/* Outer Brushed Steel Cylinder (Sliced in Cutaway Mode) */}
          <mesh
            position={[0, 4.95, 0]}
            material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_STEEL}
            castShadow={!isGhost}
            receiveShadow
          >
            <cylinderGeometry
              args={[1.22, 1.22, 9.1, 28, 1, cutaway, shellThetaStart, shellThetaLen]}
            />
          </mesh>

          {/* Exterior Welded Structural Flange Rings */}
          {[1.8, 3.8, 5.8, 7.8].map((fy, fi) => (
            <mesh key={fi} position={[0, fy, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_DARK_STEEL}>
              <torusGeometry
                args={[1.25, 0.045, 8, 28, cutaway ? Math.PI * 1.36 : Math.PI * 2]}
              />
            </mesh>
          ))}

          {/* Top Hemispherical Dome Cap & Overhead Vapor Condenser Elbow */}
          <mesh position={[0, 9.5, 0]} material={MAT_CHROME} castShadow={!isGhost}>
            <sphereGeometry args={[1.22, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          </mesh>
          <mesh position={[0, 10.72, 0]} material={MAT_STEEL}>
            <cylinderGeometry args={[0.24, 0.28, 0.65, 12]} />
          </mesh>
          <mesh position={[0.55, 10.95, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT_STEEL}>
            <cylinderGeometry args={[0.2, 0.2, 1.2, 12]} />
          </mesh>
          {/* External Overhead Downcomer Pipe running down back-right side */}
          <mesh position={[1.38, 5.8, -0.3]} material={MAT_STEEL}>
            <cylinderGeometry args={[0.14, 0.14, 10.1, 10]} />
          </mesh>

          {/* Exterior Maintenance Catwalk Platforms + Safety Yellow Handrail Rings */}
          {[2.5, 5.3, 8.0].map((y, idx) => (
            <group key={idx} position={[0, y, 0]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} material={MAT_DARK_STEEL}>
                <ringGeometry
                  args={[
                    1.24,
                    1.68,
                    24,
                    1,
                    cutaway ? Math.PI * 0.22 : 0,
                    cutaway ? Math.PI * 1.36 : Math.PI * 2,
                  ]}
                />
              </mesh>
              {/* Yellow Safety Handrail Ring */}
              <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_SAFETY_YELLOW}>
                <torusGeometry
                  args={[1.65, 0.028, 6, 24, cutaway ? Math.PI * 1.32 : Math.PI * 2]}
                />
              </mesh>
            </group>
          ))}

          {/* Vertical Caged Service Ladder along Right-Rear */}
          <mesh position={[1.55, 4.8, 0.22]} material={MAT_SAFETY_YELLOW}>
            <boxGeometry args={[0.05, 8.8, 0.05]} />
          </mesh>
          <mesh position={[1.55, 4.8, -0.05]} material={MAT_SAFETY_YELLOW}>
            <boxGeometry args={[0.05, 8.8, 0.05]} />
          </mesh>

          {/* CUTAWAY INTERNAL VISUALIZATION (Zero pointLight — pure crisp emissive glow for 3x perf!) */}
          {cutaway && (
            <group>
              {/* Glowing Orange Cutaway Vertical Edge Strips */}
              <mesh
                position={[
                  Math.sin(shellThetaStart) * 1.22,
                  4.95,
                  Math.cos(shellThetaStart) * 1.22,
                ]}
                material={MAT_CUTAWAY_RIM}
              >
                <boxGeometry args={[0.075, 9.1, 0.075]} />
              </mesh>
              <mesh
                position={[
                  Math.sin(shellThetaStart + shellThetaLen) * 1.22,
                  4.95,
                  Math.cos(shellThetaStart + shellThetaLen) * 1.22,
                ]}
                material={MAT_CUTAWAY_RIM}
              >
                <boxGeometry args={[0.075, 9.1, 0.075]} />
              </mesh>
              {/* Top & Bottom Orange Cutaway Arcs */}
              <mesh position={[0, 9.48, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_CUTAWAY_RIM}>
                <torusGeometry args={[1.21, 0.05, 8, 28, Math.PI * 0.65]} />
              </mesh>
              <mesh position={[0, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_CUTAWAY_RIM}>
                <torusGeometry args={[1.21, 0.05, 8, 28, Math.PI * 0.65]} />
              </mesh>

              {/* Warm Interior Backplate */}
              <mesh position={[0, 4.95, 0]} material={MAT_CUTAWAY_INTERIOR_GLOW}>
                <cylinderGeometry
                  args={[1.12, 1.12, 8.8, 20, 1, true, shellThetaStart, shellThetaLen]}
                />
              </mesh>

              {/* 6 Stacked Bubble-Cap Perforated Trays (Hot Red-Orange -> Golden -> Cyan) */}
              {TRAY_MATS.map((trayMat, i) => {
                const ty = 1.45 + i * 1.3;
                return (
                  <group key={i} position={[0, ty, 0]}>
                    <mesh material={trayMat}>
                      <cylinderGeometry args={[1.08, 1.08, 0.14, 20]} />
                    </mesh>
                    {/* Bubble Cap Risers */}
                    {[-0.45, 0, 0.45].map((cx, ci) => (
                      <mesh key={ci} position={[cx, 0.12, 0.25]} material={MAT_COPPER}>
                        <cylinderGeometry args={[0.1, 0.12, 0.15, 8]} />
                      </mesh>
                    ))}
                  </group>
                );
              })}

              {/* Rising Vapor Bubbles */}
              {!isGhost && (
                <instancedMesh
                  ref={bubblesRef}
                  args={[undefined, undefined, 24]}
                  material={MAT_BUBBLE}
                >
                  <sphereGeometry args={[1, 7, 7]} />
                </instancedMesh>
              )}
            </group>
          )}
        </group>

        {/* Exploded Works Scale Worker at Base of Tower */}
        {!isGhost && <ScaleWorker position={[1.95, 0.36, 2.0]} rotationY={-0.4} />}
      </group>
    );
  }
);

const MAT_BLUE_ACCENT = new THREE.MeshStandardMaterial({
  color: '#1b6ed6',
  metalness: 0.45,
  roughness: 0.3,
});

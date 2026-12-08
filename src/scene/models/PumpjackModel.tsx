import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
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

interface ModelProps {
  efficiency: number;
  cutaway: boolean;
  isGhost?: boolean;
}

export const PumpjackModel: React.FC<ModelProps> = React.memo(
  ({ efficiency, cutaway, isGhost = false }) => {
    const beamRef = useRef<THREE.Group>(null);
    const crankRef = useRef<THREE.Group>(null);
    const crankBackRef = useRef<THREE.Group>(null);
    const pitmanRef = useRef<THREE.Mesh>(null);
    const rodRef = useRef<THREE.Mesh>(null);
    const phaseRef = useRef(0);

    useFrame((_, delta) => {
      if (isGhost) return;
      const rate = 0.25 + efficiency * 1.9;
      phaseRef.current += Math.min(delta, 0.05) * rate * 2.2;
      const t = phaseRef.current;
      const beamAngle = Math.sin(t) * 0.24;
      if (beamRef.current) {
        beamRef.current.rotation.z = beamAngle;
      }
      if (crankRef.current) {
        crankRef.current.rotation.z = -t;
      }
      if (crankBackRef.current) {
        crankBackRef.current.rotation.z = -t;
      }
      if (pitmanRef.current) {
        pitmanRef.current.position.y = 1.32 + Math.sin(t) * 0.22;
        pitmanRef.current.rotation.z = Math.cos(t) * 0.14;
      }
      if (rodRef.current) {
        rodRef.current.position.y = 0.72 + Math.sin(t) * 0.28;
      }
    });

    return (
      <group>
        {/* Reinforced Concrete Well Pad & Steel Base Skid */}
        <mesh position={[0, 0.1, 0]} material={MAT_CONCRETE_PAD} receiveShadow castShadow={!isGhost}>
          <boxGeometry args={[3.5, 0.2, 2.8]} />
        </mesh>
        <mesh position={[0.25, 0.24, 0]} material={MAT_DARK_STEEL} castShadow={!isGhost}>
          <boxGeometry args={[2.5, 0.1, 1.15]} />
        </mesh>

        {/* Perimeter Safety Bollards (Yellow) */}
        {[
          [-1.55, -1.2],
          [-1.55, 1.2],
          [1.55, -1.2],
          [1.55, 1.2],
        ].map(([bx, bz], i) => (
          <mesh key={i} position={[bx, 0.44, bz]} material={MAT_SAFETY_YELLOW}>
            <cylinderGeometry args={[0.05, 0.05, 0.48, 8]} />
          </mesh>
        ))}

        {/* Subsurface Cased Wellbore Reaching Reservoir */}
        {!isGhost && (
          <group position={[-1.12, -1.75, 0]}>
            {/* Cemented Outer Annulus */}
            <mesh material={MAT_CONCRETE_PAD}>
              <cylinderGeometry
                args={[
                  0.3,
                  0.3,
                  3.55,
                  16,
                  1,
                  true,
                  cutaway ? 0.95 : 0,
                  cutaway ? Math.PI * 1.32 : Math.PI * 2,
                ]}
              />
            </mesh>
            {/* Inner Steel Casing */}
            <mesh material={MAT_STEEL}>
              <cylinderGeometry
                args={[
                  0.22,
                  0.22,
                  3.6,
                  16,
                  1,
                  true,
                  cutaway ? 0.95 : 0,
                  cutaway ? Math.PI * 1.32 : Math.PI * 2,
                ]}
              />
            </mesh>
            {cutaway && (
              <mesh position={[0.2, 0, 0.2]} material={MAT_CUTAWAY_RIM}>
                <boxGeometry args={[0.045, 3.6, 0.045]} />
              </mesh>
            )}
            {/* Glossy Dark Crude Column Inside Casing */}
            <mesh material={MAT_CRUDE_DARK}>
              <cylinderGeometry args={[0.13, 0.13, 3.5, 12]} />
            </mesh>
          </group>
        )}

        {/* Reciprocating Chrome Polished Rod & Bridle */}
        <mesh ref={rodRef} position={[-1.12, 0.72, 0]} material={MAT_CHROME} castShadow={!isGhost}>
          <cylinderGeometry args={[0.04, 0.04, 1.35, 10]} />
        </mesh>

        {/* Detailed Wellhead Christmas Tree with Side Valves & Flange */}
        <group position={[-1.12, 0.2, 0]}>
          <mesh position={[0, 0.22, 0]} material={MAT_SAFETY_RED} castShadow={!isGhost}>
            <cylinderGeometry args={[0.16, 0.22, 0.44, 12]} />
          </mesh>
          <mesh position={[0, 0.44, 0]} material={MAT_DARK_STEEL}>
            <cylinderGeometry args={[0.24, 0.24, 0.07, 12]} />
          </mesh>
          {/* Side discharge tee & valve wheel */}
          <mesh position={[0.2, 0.28, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT_SAFETY_RED}>
            <cylinderGeometry args={[0.07, 0.07, 0.34, 10]} />
          </mesh>
          <mesh position={[0.36, 0.28, 0]} rotation={[0, Math.PI / 2, 0]} material={MAT_SAFETY_YELLOW}>
            <torusGeometry args={[0.1, 0.022, 8, 12]} />
          </mesh>
        </group>

        {/* Steel Lattice A-Frame Samson Post with Cross-Bracing */}
        <group position={[0.06, 0.28, 0]}>
          {/* Front & Rear Diagonal Legs */}
          <mesh
            position={[-0.22, 0.9, -0.36]}
            rotation={[0.14, 0, -0.14]}
            material={MAT_DARK_STEEL}
            castShadow={!isGhost}
          >
            <boxGeometry args={[0.15, 1.9, 0.14]} />
          </mesh>
          <mesh
            position={[0.24, 0.9, -0.36]}
            rotation={[0.14, 0, 0.15]}
            material={MAT_DARK_STEEL}
            castShadow={!isGhost}
          >
            <boxGeometry args={[0.15, 1.9, 0.14]} />
          </mesh>
          <mesh
            position={[-0.22, 0.9, 0.36]}
            rotation={[-0.14, 0, -0.14]}
            material={MAT_DARK_STEEL}
            castShadow={!isGhost}
          >
            <boxGeometry args={[0.15, 1.9, 0.14]} />
          </mesh>
          <mesh
            position={[0.24, 0.9, 0.36]}
            rotation={[-0.14, 0, 0.15]}
            material={MAT_DARK_STEEL}
            castShadow={!isGhost}
          >
            <boxGeometry args={[0.15, 1.9, 0.14]} />
          </mesh>
          {/* Saddle Bearing Block at Apex */}
          <mesh position={[0, 1.8, 0]} material={MAT_STEEL} castShadow={!isGhost}>
            <boxGeometry args={[0.42, 0.22, 0.62]} />
          </mesh>
          {/* Horizontal Cross Braces */}
          <mesh position={[0, 0.9, -0.34]} material={MAT_DARK_STEEL}>
            <boxGeometry args={[0.52, 0.09, 0.09]} />
          </mesh>
          <mesh position={[0, 0.9, 0.34]} material={MAT_DARK_STEEL}>
            <boxGeometry args={[0.52, 0.09, 0.09]} />
          </mesh>
        </group>

        {/* Walking Beam & Curved Arc Horsehead */}
        <group ref={beamRef} position={[0.06, 2.18, 0]}>
          {/* Main I-Beam Web & Flanges */}
          <mesh material={MAT_SAFETY_RED} castShadow={!isGhost}>
            <boxGeometry args={[2.55, 0.24, 0.26]} />
          </mesh>
          <mesh position={[0, 0.13, 0]} material={MAT_DARK_STEEL}>
            <boxGeometry args={[2.55, 0.04, 0.34]} />
          </mesh>
          <mesh position={[0, -0.13, 0]} material={MAT_DARK_STEEL}>
            <boxGeometry args={[2.55, 0.04, 0.34]} />
          </mesh>
          {/* Sculpted Curved Horsehead Arc */}
          <group position={[-1.18, -0.05, 0]}>
            <mesh position={[0, 0.16, 0]} rotation={[0, 0, -0.22]} material={MAT_CHARCOAL} castShadow={!isGhost}>
              <boxGeometry args={[0.32, 0.42, 0.34]} />
            </mesh>
            <mesh position={[-0.08, -0.18, 0]} rotation={[0, 0, 0.08]} material={MAT_CHARCOAL} castShadow={!isGhost}>
              <boxGeometry args={[0.3, 0.46, 0.34]} />
            </mesh>
            <mesh position={[0.02, -0.5, 0]} rotation={[0, 0, 0.42]} material={MAT_CHARCOAL} castShadow={!isGhost}>
              <boxGeometry args={[0.28, 0.42, 0.34]} />
            </mesh>
            {/* Yellow Accent Trim on Horsehead Face */}
            <mesh position={[-0.22, -0.16, 0]} material={MAT_SAFETY_YELLOW}>
              <boxGeometry args={[0.05, 0.85, 0.36]} />
            </mesh>
          </group>
          {/* Equalizer Bar at Tail */}
          <mesh position={[1.1, -0.12, 0]} material={MAT_STEEL}>
            <boxGeometry args={[0.24, 0.18, 0.96]} />
          </mesh>
        </group>

        {/* Pitman Connecting Rod */}
        <mesh ref={pitmanRef} position={[1.12, 1.32, 0.46]} material={MAT_STEEL}>
          <cylinderGeometry args={[0.055, 0.055, 1.35, 8]} />
        </mesh>

        {/* Electric Drive Motor & Belt Guard */}
        <mesh position={[0.45, 0.56, -0.02]} rotation={[Math.PI / 2, 0, 0]} material={MAT_CHARCOAL} castShadow={!isGhost}>
          <cylinderGeometry args={[0.22, 0.22, 0.55, 12]} />
        </mesh>

        {/* Gearbox Pedestal & Twin Rotating Counterweight Cranks */}
        <mesh position={[1.1, 0.66, 0]} material={MAT_DARK_STEEL} castShadow={!isGhost}>
          <boxGeometry args={[0.78, 0.78, 0.84]} />
        </mesh>
        <mesh position={[1.1, 0.82, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT_STEEL}>
          <cylinderGeometry args={[0.14, 0.14, 1.15, 12]} />
        </mesh>

        {/* Front Counterweight Crank */}
        <group ref={crankRef} position={[1.1, 0.82, 0.54]}>
          <mesh position={[0, 0.24, 0]} material={MAT_SAFETY_RED} castShadow={!isGhost}>
            <boxGeometry args={[0.22, 0.82, 0.12]} />
          </mesh>
          <mesh position={[0, 0.56, 0]} material={MAT_CHARCOAL} castShadow={!isGhost}>
            <cylinderGeometry args={[0.32, 0.32, 0.16, 14]} />
          </mesh>
          <mesh position={[0, 0.56, 0.09]} material={MAT_SAFETY_YELLOW}>
            <boxGeometry args={[0.44, 0.08, 0.02]} />
          </mesh>
        </group>

        {/* Rear Counterweight Crank */}
        <group ref={crankBackRef} position={[1.1, 0.82, -0.54]}>
          <mesh position={[0, 0.24, 0]} material={MAT_SAFETY_RED}>
            <boxGeometry args={[0.22, 0.82, 0.12]} />
          </mesh>
          <mesh position={[0, 0.56, 0]} material={MAT_CHARCOAL}>
            <cylinderGeometry args={[0.32, 0.32, 0.16, 14]} />
          </mesh>
        </group>
      </group>
    );
  }
);

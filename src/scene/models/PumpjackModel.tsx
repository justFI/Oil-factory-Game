import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  MAT_CHARCOAL,
  MAT_CUTAWAY_RIM,
  MAT_DARK_STEEL,
  MAT_SAFETY_RED,
  MAT_STEEL,
} from '../CutawayMaterials';

interface ModelProps {
  efficiency: number;
  cutaway: boolean;
  fillRatio?: number;
}

export const PumpjackModel: React.FC<ModelProps> = ({ efficiency, cutaway }) => {
  const beamRef = useRef<THREE.Group>(null);
  const crankRef = useRef<THREE.Group>(null);
  const rodRef = useRef<THREE.Mesh>(null);
  const phaseRef = useRef(0);

  useFrame((_, delta) => {
    const rate = 0.25 + efficiency * 1.9;
    phaseRef.current += delta * rate * 2.2;
    const t = phaseRef.current;
    if (beamRef.current) {
      beamRef.current.rotation.z = Math.sin(t) * 0.24;
    }
    if (crankRef.current) {
      crankRef.current.rotation.z = -t;
    }
    if (rodRef.current) {
      rodRef.current.position.y = 0.65 + Math.sin(t) * 0.25;
    }
  });

  return (
    <group>
      {/* Concrete Well Pad */}
      <mesh position={[0, 0.1, 0]} receiveShadow castShadow>
        <boxGeometry args={[3.4, 0.2, 2.6]} />
        <meshStandardMaterial color="#9aa3ad" roughness={0.85} />
      </mesh>

      {/* Subsurface Cased Wellbore Reaching Reservoir */}
      <group position={[-1.05, -1.75, 0]}>
        <mesh>
          <cylinderGeometry
            args={[0.24, 0.24, 3.6, 16, 1, true, cutaway ? 0.9 : 0, cutaway ? Math.PI * 1.35 : Math.PI * 2]}
          />
          <meshStandardMaterial color="#64748b" metalness={0.6} roughness={0.4} side={THREE.DoubleSide} />
        </mesh>
        {/* Glowing Orange Cutaway Rim on Wellbore */}
        {cutaway && (
          <mesh position={[0.16, 0, 0.16]}>
            <boxGeometry args={[0.04, 3.6, 0.04]} />
            <primitive object={MAT_CUTAWAY_RIM} attach="material" />
          </mesh>
        )}
        {/* Dark Crude Column Inside Casing */}
        <mesh>
          <cylinderGeometry args={[0.13, 0.13, 3.5, 12]} />
          <meshStandardMaterial color="#0d1014" metalness={0.55} roughness={0.18} />
        </mesh>
      </group>

      {/* Reciprocating Polished Rod */}
      <mesh ref={rodRef} position={[-1.05, 0.7, 0]} material={MAT_STEEL} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 1.3, 10]} />
      </mesh>

      {/* Wellhead Tree */}
      <mesh position={[-1.05, 0.32, 0]} material={MAT_SAFETY_RED} castShadow>
        <cylinderGeometry args={[0.18, 0.22, 0.45, 12]} />
      </mesh>

      {/* A-Frame Samson Post */}
      <mesh position={[0.1, 1.05, -0.35]} rotation={[0.14, 0, 0]} material={MAT_DARK_STEEL} castShadow>
        <boxGeometry args={[0.22, 1.9, 0.16]} />
      </mesh>
      <mesh position={[0.1, 1.05, 0.35]} rotation={[-0.14, 0, 0]} material={MAT_DARK_STEEL} castShadow>
        <boxGeometry args={[0.22, 1.9, 0.16]} />
      </mesh>

      {/* Walking Beam & Horsehead */}
      <group ref={beamRef} position={[0.1, 1.95, 0]}>
        <mesh material={MAT_SAFETY_RED} castShadow>
          <boxGeometry args={[2.55, 0.24, 0.32]} />
        </mesh>
        {/* Horsehead Curve */}
        <mesh position={[-1.18, -0.18, 0]} rotation={[0, 0, 0.2]} material={MAT_CHARCOAL} castShadow>
          <boxGeometry args={[0.38, 0.72, 0.36]} />
        </mesh>
      </group>

      {/* Gearbox & Rotating Counterweight Crank */}
      <mesh position={[1.05, 0.55, 0]} material={MAT_DARK_STEEL} castShadow>
        <boxGeometry args={[0.75, 0.72, 0.92]} />
      </mesh>
      <group ref={crankRef} position={[1.05, 0.72, 0.55]}>
        <mesh position={[0, 0.22, 0]} material={MAT_SAFETY_RED} castShadow>
          <boxGeometry args={[0.24, 0.75, 0.14]} />
        </mesh>
        <mesh position={[0, 0.52, 0]} material={MAT_CHARCOAL} castShadow>
          <cylinderGeometry args={[0.28, 0.28, 0.18, 12]} />
        </mesh>
      </group>
    </group>
  );
};

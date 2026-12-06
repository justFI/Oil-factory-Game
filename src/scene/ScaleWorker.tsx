import React from 'react';
import { MAT_BLUE_BRAND, MAT_CHARCOAL, MAT_SAFETY_YELLOW } from './CutawayMaterials';

interface ScaleWorkerProps {
  position: [number, number, number];
  rotationY?: number;
}

/** Miniature blue-coverall & yellow-hardhat worker matching Exploded Works diorama scale */
export const ScaleWorker: React.FC<ScaleWorkerProps> = ({ position, rotationY = 0 }) => {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Boots */}
      <mesh position={[-0.08, 0.09, 0]} material={MAT_CHARCOAL}>
        <boxGeometry args={[0.1, 0.18, 0.14]} />
      </mesh>
      <mesh position={[0.08, 0.09, 0]} material={MAT_CHARCOAL}>
        <boxGeometry args={[0.1, 0.18, 0.14]} />
      </mesh>
      {/* Blue Coveralls Torso */}
      <mesh position={[0, 0.44, 0]} material={MAT_BLUE_BRAND} castShadow>
        <boxGeometry args={[0.3, 0.54, 0.18]} />
      </mesh>
      {/* Head */}
      <mesh position={[0, 0.82, 0]} castShadow>
        <sphereGeometry args={[0.13, 12, 12]} />
        <meshStandardMaterial color="#f2c6a0" roughness={0.65} />
      </mesh>
      {/* Yellow Hard Hat */}
      <mesh position={[0, 0.9, 0]} material={MAT_SAFETY_YELLOW} castShadow>
        <sphereGeometry args={[0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
      </mesh>
      <mesh position={[0, 0.88, 0.05]} material={MAT_SAFETY_YELLOW}>
        <cylinderGeometry args={[0.17, 0.17, 0.03, 12]} />
      </mesh>
    </group>
  );
};

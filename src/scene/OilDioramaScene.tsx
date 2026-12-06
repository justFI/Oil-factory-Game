import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useGameStore } from '../store/useGameStore';
import { BuildingMeshes } from './BuildingMeshes';
import { updateStrataClipZ } from './CutawayMaterials';
import { PipelineNetwork } from './PipelineNetwork';
import { TerrainBlock } from './TerrainBlock';
import { TrafficSystem } from './TrafficSystem';

const DEFAULT_CAM_POS = new THREE.Vector3(-2, 19.5, 50);
const DEFAULT_TARGET = new THREE.Vector3(0, -2.4, 1);

const SimulationDriver: React.FC<{
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}> = ({ controlsRef }) => {
  const advanceTick = useGameStore((s) => s.advanceTick);
  const saveNow = useGameStore((s) => s.saveNow);
  const strataSliceZ = useGameStore((s) => s.strataSliceZ);
  const cameraRequest = useGameStore((s) => s.cameraRequest);
  const { camera } = useThree();

  const accumRef = useRef(0);
  const saveAccumRef = useRef(0);
  const animGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  useEffect(() => {
    updateStrataClipZ(strataSliceZ);
  }, [strataSliceZ]);

  useEffect(() => {
    if (!cameraRequest) return;
    if (cameraRequest.x === 0 && cameraRequest.y === 0 && cameraRequest.z === 0) {
      animGoalRef.current = {
        pos: DEFAULT_CAM_POS.clone(),
        target: DEFAULT_TARGET.clone(),
      };
    } else {
      const target = new THREE.Vector3(cameraRequest.x, cameraRequest.y + 1.5, cameraRequest.z);
      const pos = new THREE.Vector3(cameraRequest.x - 5, cameraRequest.y + 14, cameraRequest.z + 18);
      animGoalRef.current = { pos, target };
    }
  }, [cameraRequest]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    accumRef.current += dt;
    if (accumRef.current >= 0.1) {
      advanceTick(0.1);
      accumRef.current -= 0.1;
    }

    saveAccumRef.current += dt;
    if (saveAccumRef.current >= 15) {
      saveNow();
      saveAccumRef.current = 0;
    }

    if (animGoalRef.current && controlsRef.current) {
      camera.position.lerp(animGoalRef.current.pos, 0.12);
      controlsRef.current.target.lerp(animGoalRef.current.target, 0.12);
      controlsRef.current.update();
      if (camera.position.distanceTo(animGoalRef.current.pos) < 0.25) {
        animGoalRef.current = null;
      }
    }
  });

  return null;
};

const DriftingClouds: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.position.x = Math.sin(clock.elapsedTime * 0.03) * 8;
    }
  });
  const clouds = [
    [-26, 21, -24, 1.3],
    [-4, 24, -28, 1.6],
    [22, 20, -25, 1.2],
    [35, 23, -29, 1.4],
  ];
  return (
    <group ref={groupRef}>
      {clouds.map(([cx, cy, cz, sc], idx) => (
        <group key={idx} position={[cx, cy, cz]} scale={sc}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[2.1, 10, 10]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.86} />
          </mesh>
          <mesh position={[1.8, -0.35, 0.2]}>
            <sphereGeometry args={[1.55, 10, 10]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.84} />
          </mesh>
          <mesh position={[-1.7, -0.45, -0.1]}>
            <sphereGeometry args={[1.45, 10, 10]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.84} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

export const OilDioramaScene: React.FC = () => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [hoverCell, setHoverCell] = useState<{ gx: number; gz: number } | null>(null);

  return (
    <Canvas
      shadows
      gl={{ antialias: true, localClippingEnabled: true }}
      camera={{ position: [-2, 19.5, 50], fov: 42, near: 0.5, far: 300 }}
      style={{ width: '100%', height: '100%' }}
    >
      {/* Clean Exploded Works Daylight Sky */}
      <color attach="background" args={['#7cc5f5']} />
      <fog attach="fog" args={['#9bd6fa', 95, 220]} />

      <ambientLight intensity={0.62} />
      <hemisphereLight args={['#dff2ff', '#4b5b3e', 0.68]} />
      <directionalLight
        position={[32, 48, 36]}
        intensity={1.55}
        color="#fff8ea"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={32}
        shadow-camera-bottom={-32}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-28, 18, -22]} intensity={0.42} color="#b7dcff" />

      <DriftingClouds />
      <TerrainBlock hoverCell={hoverCell} onHoverCell={setHoverCell} />
      <BuildingMeshes hoverCell={hoverCell} />
      <PipelineNetwork />
      <TrafficSystem />

      <OrbitControls
        ref={controlsRef}
        target={[0, -2.4, 1]}
        enableDamping
        dampingFactor={0.07}
        minDistance={12}
        maxDistance={92}
        minPolarAngle={0.22}
        maxPolarAngle={Math.PI * 0.48}
      />

      <SimulationDriver controlsRef={controlsRef} />
    </Canvas>
  );
};

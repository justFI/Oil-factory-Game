import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useGameStore } from '../store/useGameStore';
import { BuildingMeshes } from './BuildingMeshes';
import { updateStrataClipZ } from './CutawayMaterials';
import { PipelineNetwork } from './PipelineNetwork';
import { createDioramaEnvMap } from './ProceduralTextures';
import { TerrainBlock } from './TerrainBlock';
import { TrafficSystem } from './TrafficSystem';

const DEFAULT_CAM_POS = new THREE.Vector3(-2, 19.5, 50);
const DEFAULT_TARGET = new THREE.Vector3(0, -2.4, 1);

/** Mounts a lightweight procedural daylight-studio IBL environment map onto the Three.js scene */
const SceneEnvironmentRig: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const envTex = createDioramaEnvMap(gl);
    scene.environment = envTex;
    return () => {
      scene.environment = null;
      envTex.dispose();
    };
  }, [gl, scene]);

  return null;
};

/** Luminous vertical gradient sky dome matching Exploded Works daylight mood */
const SkyGradientDome: React.FC = React.memo(() => {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          zenithColor: { value: new THREE.Color('#4a9ee6') },
          horizonColor: { value: new THREE.Color('#cce9fc') },
          groundColor: { value: new THREE.Color('#a8c9e0') },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 zenithColor;
          uniform vec3 horizonColor;
          uniform vec3 groundColor;
          varying vec3 vDir;
          void main() {
            float y = vDir.y;
            vec3 col = y >= 0.0
              ? mix(horizonColor, zenithColor, pow(clamp(y, 0.0, 1.0), 0.62))
              : mix(horizonColor, groundColor, pow(clamp(-y, 0.0, 1.0), 0.55));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    []
  );

  return (
    <mesh material={material} raycast={() => null}>
      <sphereGeometry args={[210, 24, 16]} />
    </mesh>
  );
});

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
      const pos = new THREE.Vector3(
        cameraRequest.x - 5,
        cameraRequest.y + 14,
        cameraRequest.z + 18
      );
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

const CLOUD_PUFFS: Array<[number, number, number, number]> = [
  [-32, 22, -26, 1.4],
  [-30.1, 21.5, -25.8, 1.05],
  [-33.8, 21.4, -26.2, 0.95],
  [-8, 25, -31, 1.75],
  [-5.5, 24.4, -30.7, 1.25],
  [-10.4, 24.3, -31.2, 1.15],
  [21, 21, -27, 1.35],
  [23.0, 20.5, -26.8, 1.0],
  [19.2, 20.5, -27.2, 0.92],
  [40, 24, -32, 1.5],
  [42.2, 23.4, -31.8, 1.1],
  [38.0, 23.4, -32.2, 1.0],
];

/** Single-draw-call instanced cloud puffs */
const DriftingClouds: React.FC = React.memo(() => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const groupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!meshRef.current) return;
    const dummy = new THREE.Object3D();
    CLOUD_PUFFS.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(s * 1.45, s * 0.82, s * 0.95);
      dummy.updateMatrix();
      meshRef.current!.setMatrixAt(i, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.position.x = Math.sin(clock.elapsedTime * 0.025) * 7.5;
    }
  });

  return (
    <group ref={groupRef}>
      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, CLOUD_PUFFS.length]}
        raycast={() => null}
      >
        <icosahedronGeometry args={[1.9, 2]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#e8f4ff"
          emissiveIntensity={0.28}
          roughness={0.95}
          transparent
          opacity={0.86}
        />
      </instancedMesh>
    </group>
  );
});

export const OilDioramaScene: React.FC = () => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [hoverCell, setHoverCell] = useState<{ gx: number; gz: number } | null>(null);

  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      gl={{
        antialias: true,
        localClippingEnabled: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.06,
      }}
      camera={{ position: [-2, 19.5, 50], fov: 41, near: 0.5, far: 340 }}
      style={{ width: '100%', height: '100%' }}
    >
      <color attach="background" args={['#8acbf6']} />
      <fog attach="fog" args={['#b8def9', 105, 250]} />

      <SceneEnvironmentRig />
      <SkyGradientDome />

      {/* Calibrated 3-point daylight + architectural bounce rig */}
      <ambientLight intensity={0.38} />
      <hemisphereLight args={['#dff3ff', '#5a5f4c', 0.65]} />
      <directionalLight
        position={[34, 50, 38]}
        intensity={1.75}
        color="#fff6e6"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={12}
        shadow-camera-far={125}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
      />
      <directionalLight position={[-30, 20, -24]} intensity={0.55} color="#a9d4ff" />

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
        minDistance={11}
        maxDistance={92}
        minPolarAngle={0.22}
        maxPolarAngle={Math.PI * 0.48}
      />

      <SimulationDriver controlsRef={controlsRef} />
    </Canvas>
  );
};

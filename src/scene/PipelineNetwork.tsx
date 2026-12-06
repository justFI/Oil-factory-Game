import React, { useMemo, useRef } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLUID_META } from '../sim/catalog';
import { PipeEdge, PipePoint } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { MAT_CUTAWAY_RIM, MAT_GLASS_PIPE, MAT_STEEL } from './CutawayMaterials';

function buildPolylineSegments(path: PipePoint[]) {
  const segs: Array<{
    pos: [number, number, number];
    quat: THREE.Quaternion;
    len: number;
  }> = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < path.length - 1; i++) {
    const a = new THREE.Vector3(path[i].x, path[i].y, path[i].z);
    const b = new THREE.Vector3(path[i + 1].x, path[i + 1].y, path[i + 1].z);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.02) continue;
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    segs.push({ pos: [mid.x, mid.y, mid.z], quat, len });
  }
  return segs;
}

function samplePath(path: PipePoint[], tNorm: number): THREE.Vector3 {
  if (path.length === 0) return new THREE.Vector3();
  if (path.length === 1) return new THREE.Vector3(path[0].x, path[0].y, path[0].z);

  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const d = Math.hypot(
      path[i + 1].x - path[i].x,
      path[i + 1].y - path[i].y,
      path[i + 1].z - path[i].z
    );
    segLens.push(d);
    totalLen += d;
  }
  if (totalLen <= 0.001) return new THREE.Vector3(path[0].x, path[0].y, path[0].z);

  let target = (tNorm % 1) * totalLen;
  for (let i = 0; i < segLens.length; i++) {
    if (target <= segLens[i] || i === segLens.length - 1) {
      const f = segLens[i] > 0.001 ? target / segLens[i] : 0;
      return new THREE.Vector3(
        path[i].x + (path[i + 1].x - path[i].x) * f,
        path[i].y + (path[i + 1].y - path[i].y) * f,
        path[i].z + (path[i + 1].z - path[i].z) * f
      );
    }
    target -= segLens[i];
  }
  const last = path[path.length - 1];
  return new THREE.Vector3(last.x, last.y, last.z);
}

const SinglePipeMesh: React.FC<{ pipe: PipeEdge; cutaway: boolean }> = ({ pipe, cutaway }) => {
  const activeTool = useGameStore((s) => s.activeTool);
  const tryRemovePipe = useGameStore((s) => s.tryRemovePipe);
  const dropletsRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const segs = useMemo(() => buildPolylineSegments(pipe.path), [pipe.path]);
  const meta = FLUID_META[pipe.fluid];
  const dropletCount = 6;

  useFrame(({ clock }) => {
    if (!dropletsRef.current) return;
    const speed = pipe.flowRate > 0.05 ? 0.18 + Math.min(0.65, pipe.flowRate * 0.03) : 0.02;
    const tBase = clock.elapsedTime * speed;
    for (let i = 0; i < dropletCount; i++) {
      const pos = samplePath(pipe.path, tBase + i / dropletCount);
      dummy.position.copy(pos);
      const s = pipe.flowRate > 0.05 ? 0.14 : 0.08;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      dropletsRef.current.setMatrixAt(i, dummy.matrix);
    }
    dropletsRef.current.instanceMatrix.needsUpdate = true;
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (activeTool === 'demolish') {
      e.stopPropagation();
      tryRemovePipe(pipe.id);
    }
  };

  return (
    <group onClick={handleClick}>
      {/* Outer Pipe Shell (Translucent Glass in Cutaway Mode, Steel with Color Stripe Otherwise) */}
      {segs.map((s, idx) => (
        <mesh key={idx} position={s.pos} quaternion={s.quat} castShadow={!cutaway}>
          <cylinderGeometry args={[0.17, 0.17, s.len, 10]} />
          <primitive object={cutaway ? MAT_GLASS_PIPE : MAT_STEEL} attach="material" />
        </mesh>
      ))}

      {/* Inner Fluid Core */}
      {segs.map((s, idx) => (
        <mesh key={`core_${idx}`} position={s.pos} quaternion={s.quat}>
          <cylinderGeometry args={[cutaway ? 0.1 : 0.18, cutaway ? 0.1 : 0.18, s.len * 0.99, 8]} />
          <meshStandardMaterial
            color={pipe.stalled ? '#ef4444' : meta.color}
            emissive={pipe.stalled ? '#b91c1c' : meta.emissive}
            emissiveIntensity={pipe.flowRate > 0.05 ? 0.65 : 0.2}
            roughness={0.35}
          />
        </mesh>
      ))}

      {/* Elbow Joint Caps */}
      {pipe.path.map((pt, idx) => (
        <mesh
          key={`j_${idx}`}
          position={[pt.x, pt.y, pt.z]}
          material={cutaway ? MAT_CUTAWAY_RIM : MAT_STEEL}
        >
          <sphereGeometry args={[0.19, 10, 10]} />
        </mesh>
      ))}

      {/* Animated Flow Droplet Particles Inside Cutaway Pipes */}
      <instancedMesh ref={dropletsRef} args={[undefined, undefined, dropletCount]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshStandardMaterial
          color={meta.color}
          emissive={meta.emissive}
          emissiveIntensity={1.5}
        />
      </instancedMesh>
    </group>
  );
};

export const PipelineNetwork: React.FC = () => {
  const pipes = useGameStore((s) => s.sim.pipes);
  const cutawayEnabled = useGameStore((s) => s.cutawayEnabled);

  return (
    <group>
      {pipes.map((pipe) => (
        <SinglePipeMesh key={pipe.id} pipe={pipe} cutaway={cutawayEnabled} />
      ))}
    </group>
  );
};

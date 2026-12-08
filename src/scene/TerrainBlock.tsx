import React, { useEffect, useMemo, useRef } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BUILDING_CATALOG, CELL_SIZE, GRID_DEPTH, GRID_WIDTH } from '../sim/catalog';
import { canPlaceBuilding, gridToWorldX, gridToWorldZ, worldToGrid } from '../sim/worldGen';
import { useGameStore } from '../store/useGameStore';
import { MAT_CHARCOAL, MAT_CUTAWAY_RIM, MAT_STEEL, strataClipPlane } from './CutawayMaterials';
import { getProceduralTextures } from './ProceduralTextures';

const MAP_W = GRID_WIDTH * CELL_SIZE; // 72
const MAP_D = GRID_DEPTH * CELL_SIZE; // 44

const OILFIELD_W = 14 * CELL_SIZE; // 28
const REFINERY_W = 10 * CELL_SIZE; // 20
const HIGHWAY_W = 6 * CELL_SIZE; // 12
const OFFSHORE_W = 6 * CELL_SIZE; // 12

interface TerrainBlockProps {
  hoverCell: { gx: number; gz: number } | null;
  onHoverCell: (cell: { gx: number; gz: number } | null) => void;
}

/** Scenic perimeter trees, rocks, and highway lamps — 4 instanced draw calls total! */
const ScenicDioramaProps: React.FC = React.memo(() => {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const foliageBotRef = useRef<THREE.InstancedMesh>(null);
  const foliageTopRef = useRef<THREE.InstancedMesh>(null);
  const rockRef = useRef<THREE.InstancedMesh>(null);
  const stripeRef = useRef<THREE.InstancedMesh>(null);
  const lampPostRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);

  const trees = useMemo(
    () => [
      // Oilfield northwest & western scenic edge
      [-34.2, -19.2, 1.15],
      [-32.1, -20.1, 0.92],
      [-29.4, -19.5, 1.05],
      [-34.6, -14.8, 0.98],
      [-33.8, -8.2, 1.12],
      [-34.5, -2.0, 0.95],
      [-33.6, 4.5, 1.18],
      [-34.4, 11.2, 1.02],
      [-33.5, 18.8, 0.9],
      [-31.2, 20.1, 1.1],
      [-24.2, -20.0, 1.0],
      [-18.6, -19.8, 0.95],
      [-12.2, -20.2, 1.08],
      [-10.4, -19.1, 0.85],
      [-21.5, 20.0, 0.92],
      [-13.0, 19.9, 1.05],
      // Highway eastern greenbelt & around gas station perimeter
      [21.6, -19.2, 1.0],
      [20.2, -17.8, 0.85],
      [21.8, -12.5, 1.08],
      [21.4, -7.8, 0.92],
      [21.6, 8.8, 1.05],
      [20.5, 12.6, 0.88],
      [21.5, 17.5, 1.1],
      [19.4, 19.6, 0.95],
      [17.5, -19.4, 0.9],
    ],
    []
  );

  const rocks = useMemo(
    () => [
      [-33.2, -16.8, 0.55],
      [-32.5, 16.5, 0.62],
      [-26.5, -19.0, 0.45],
      [-15.2, 19.4, 0.5],
      [22.4, -15.4, 0.48],
      [22.6, 10.4, 0.52],
      [22.3, 18.5, 0.44],
      [-33.9, 1.2, 0.58],
      [-10.8, -18.0, 0.42],
    ],
    []
  );

  const lamps = useMemo(
    () => [-18, -10.5, -3, 4.5, 12, 19],
    []
  );

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (trunkRef.current && foliageBotRef.current && foliageTopRef.current) {
      trees.forEach(([x, z, s], i) => {
        dummy.position.set(x, 0.35 * s, z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, 1.05 * s, z);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        foliageBotRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, 1.68 * s, z);
        dummy.scale.set(s * 0.78, s * 0.85, s * 0.78);
        dummy.updateMatrix();
        foliageTopRef.current!.setMatrixAt(i, dummy.matrix);
      });
      trunkRef.current.instanceMatrix.needsUpdate = true;
      foliageBotRef.current.instanceMatrix.needsUpdate = true;
      foliageTopRef.current.instanceMatrix.needsUpdate = true;
    }

    if (rockRef.current) {
      rocks.forEach(([x, z, s], i) => {
        dummy.position.set(x, s * 0.32, z);
        dummy.rotation.set(i * 0.5, i * 1.1, 0.2);
        dummy.scale.set(s * 1.35, s * 0.75, s);
        dummy.updateMatrix();
        rockRef.current!.setMatrixAt(i, dummy.matrix);
      });
      rockRef.current.instanceMatrix.needsUpdate = true;
    }

    if (stripeRef.current) {
      for (let i = 0; i < 14; i++) {
        dummy.position.set(14, 0.06, -MAP_D / 2 + 1.6 + i * 3.1);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        stripeRef.current.setMatrixAt(i, dummy.matrix);
      }
      stripeRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lampPostRef.current && lampHeadRef.current) {
      lamps.forEach((z, i) => {
        dummy.position.set(11.75, 1.55, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPostRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(12.22, 3.05, z);
        dummy.updateMatrix();
        lampHeadRef.current!.setMatrixAt(i, dummy.matrix);
      });
      lampPostRef.current.instanceMatrix.needsUpdate = true;
      lampHeadRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [trees, rocks, lamps]);

  return (
    <group raycast={() => null}>
      {/* Tree Trunks */}
      <instancedMesh ref={trunkRef} args={[undefined, undefined, trees.length]}>
        <cylinderGeometry args={[0.1, 0.14, 0.7, 6]} />
        <meshStandardMaterial color="#6e4a2e" roughness={0.92} clippingPlanes={[strataClipPlane]} />
      </instancedMesh>
      {/* Tree Lower Cones */}
      <instancedMesh ref={foliageBotRef} args={[undefined, undefined, trees.length]} castShadow>
        <coneGeometry args={[0.65, 1.35, 7]} />
        <meshStandardMaterial color="#2f7d3a" roughness={0.85} clippingPlanes={[strataClipPlane]} />
      </instancedMesh>
      {/* Tree Upper Cones */}
      <instancedMesh ref={foliageTopRef} args={[undefined, undefined, trees.length]} castShadow>
        <coneGeometry args={[0.56, 1.15, 7]} />
        <meshStandardMaterial color="#3c9446" roughness={0.82} clippingPlanes={[strataClipPlane]} />
      </instancedMesh>
      {/* Stylized Low-Poly Rocks */}
      <instancedMesh ref={rockRef} args={[undefined, undefined, rocks.length]}>
        <dodecahedronGeometry args={[0.7, 0]} />
        <meshStandardMaterial color="#838c96" roughness={0.92} clippingPlanes={[strataClipPlane]} />
      </instancedMesh>
      {/* Batched Highway Dashed Center Stripes */}
      <instancedMesh ref={stripeRef} args={[undefined, undefined, 14]}>
        <boxGeometry args={[0.16, 0.015, 1.5]} />
        <meshStandardMaterial color="#f5c542" roughness={0.45} clippingPlanes={[strataClipPlane]} />
      </instancedMesh>
      {/* Highway Streetlamps */}
      <instancedMesh ref={lampPostRef} args={[undefined, undefined, lamps.length]} material={MAT_STEEL}>
        <cylinderGeometry args={[0.06, 0.08, 3.1, 6]} />
      </instancedMesh>
      <instancedMesh ref={lampHeadRef} args={[undefined, undefined, lamps.length]}>
        <boxGeometry args={[0.68, 0.1, 0.2]} />
        <meshStandardMaterial
          color="#fff7db"
          emissive="#fde68a"
          emissiveIntensity={0.85}
          roughness={0.3}
        />
      </instancedMesh>
    </group>
  );
});

export const TerrainBlock: React.FC<TerrainBlockProps> = React.memo(({ hoverCell, onHoverCell }) => {
  const sim = useGameStore((s) => s.sim);
  const activeTool = useGameStore((s) => s.activeTool);
  const buildKind = useGameStore((s) => s.buildKind);
  const buildRotation = useGameStore((s) => s.buildRotation);
  const cutawayEnabled = useGameStore((s) => s.cutawayEnabled);
  useGameStore((s) => s.structureVersion);
  const seismicPingCount = useGameStore((s) => s.sim.seismicPings.length);
  const trySurveyAt = useGameStore((s) => s.trySurveyAt);
  const tryPlaceAt = useGameStore((s) => s.tryPlaceAt);
  const selectBuilding = useGameStore((s) => s.selectBuilding);

  const waterRef = useRef<THREE.Mesh>(null);
  const foamRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const wave = Math.sin(clock.elapsedTime * 1.45) * 0.045;
    if (waterRef.current) {
      waterRef.current.position.y = -1.52 + wave;
    }
    if (foamRef.current) {
      foamRef.current.position.x = 24.15 + Math.sin(clock.elapsedTime * 1.8) * 0.14;
    }
  });

  // Procedural textured PBR materials clipped by strataClipPlane
  const terrainMats = useMemo(() => {
    const tex = getProceduralTextures();
    const mkStrata = (map: THREE.CanvasTexture, roughness = 0.9) =>
      new THREE.MeshStandardMaterial({
        map,
        roughness,
        metalness: 0.04,
        clippingPlanes: [strataClipPlane],
      });
    return {
      grass: new THREE.MeshStandardMaterial({
        map: tex.grass,
        roughness: 0.88,
        metalness: 0.02,
        clippingPlanes: [strataClipPlane],
      }),
      highwayGrass: new THREE.MeshStandardMaterial({
        map: tex.grass,
        color: '#b7ddb0',
        roughness: 0.88,
        metalness: 0.02,
        clippingPlanes: [strataClipPlane],
      }),
      concrete: new THREE.MeshStandardMaterial({
        map: tex.concrete,
        roughness: 0.78,
        metalness: 0.08,
        clippingPlanes: [strataClipPlane],
      }),
      asphalt: new THREE.MeshStandardMaterial({
        map: tex.asphalt,
        roughness: 0.84,
        metalness: 0.06,
        clippingPlanes: [strataClipPlane],
      }),
      hazard: new THREE.MeshStandardMaterial({
        map: tex.hazardStripe,
        roughness: 0.55,
        metalness: 0.1,
        clippingPlanes: [strataClipPlane],
      }),
      topsoil: mkStrata(tex.topsoil, 0.94),
      sandstone: mkStrata(tex.sandstone, 0.88),
      caprock: mkStrata(tex.caprock, 0.84),
      shale: mkStrata(tex.shale, 0.8),
      bedrock: mkStrata(tex.bedrock, 0.94),
      seabed: mkStrata(tex.seabed, 0.9),
    };
  }, []);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const { gx, gz } = worldToGrid(e.point.x, e.point.z);
    if (gx >= 0 && gx < GRID_WIDTH && gz >= 0 && gz < GRID_DEPTH) {
      if (!hoverCell || hoverCell.gx !== gx || hoverCell.gz !== gz) {
        onHoverCell({ gx, gz });
      }
    } else if (hoverCell) {
      onHoverCell(null);
    }
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const { gx, gz } = worldToGrid(e.point.x, e.point.z);
    if (gx < 0 || gx >= GRID_WIDTH || gz < 0 || gz >= GRID_DEPTH) return;

    if (activeTool === 'survey') {
      trySurveyAt(gx, gz);
    } else if (activeTool === 'build') {
      tryPlaceAt(gx, gz);
    } else if (activeTool === 'select') {
      selectBuilding(null);
    }
  };

  const placementCheck = useMemo(() => {
    if (activeTool !== 'build' || !hoverCell) return null;
    return canPlaceBuilding(
      buildKind,
      hoverCell.gx,
      hoverCell.gz,
      buildRotation,
      sim.buildings,
      sim.zones,
      sim.reservoirs
    );
  }, [activeTool, hoverCell, buildKind, buildRotation, sim.buildings, sim.zones, sim.reservoirs]);

  const buildFootprint = useMemo(() => {
    if (activeTool !== 'build' || !hoverCell) return null;
    const base = BUILDING_CATALOG[buildKind].size;
    const w = buildRotation % 2 === 0 ? base.w : base.d;
    const d = buildRotation % 2 === 0 ? base.d : base.w;
    const wx = gridToWorldX(hoverCell.gx) + ((w - 1) * CELL_SIZE) / 2;
    const wz = gridToWorldZ(hoverCell.gz) + ((d - 1) * CELL_SIZE) / 2;
    return { wx, wz, w: w * CELL_SIZE, d: d * CELL_SIZE };
  }, [activeTool, hoverCell, buildKind, buildRotation]);

  // Subtle zone guide highlight while placing a facility
  const allowedZones = activeTool === 'build' ? BUILDING_CATALOG[buildKind].allowedZones : [];

  const landW = OILFIELD_W + REFINERY_W + HIGHWAY_W; // 60
  const landCenterX = -MAP_W / 2 + landW / 2; // -6

  void seismicPingCount;

  return (
    <group>
      {/* Invisible Surface Interaction Raycast Plane */}
      <mesh
        position={[0, 0.02, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => onHoverCell(null)}
        onClick={handleClick}
      >
        <planeGeometry args={[MAP_W, MAP_D]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* SURFACE ZONES */}
      {/* 1. Oilfield Lush Textured Meadow */}
      <mesh
        position={[-MAP_W / 2 + OILFIELD_W / 2, -0.15, 0]}
        material={terrainMats.grass}
        receiveShadow
      >
        <boxGeometry args={[OILFIELD_W, 0.3, MAP_D]} />
      </mesh>

      {/* 2. Refinery Precast Industrial Concrete Pad */}
      <mesh
        position={[-MAP_W / 2 + OILFIELD_W + REFINERY_W / 2, -0.13, 0]}
        material={terrainMats.concrete}
        receiveShadow
      >
        <boxGeometry args={[REFINERY_W, 0.34, MAP_D]} />
      </mesh>

      {/* Hazard Stripe Perimeter Curbs on Refinery East & West Edges */}
      <mesh position={[-MAP_W / 2 + OILFIELD_W + 0.16, 0.055, 0]} material={terrainMats.hazard}>
        <boxGeometry args={[0.28, 0.04, MAP_D - 0.6]} />
      </mesh>
      <mesh
        position={[-MAP_W / 2 + OILFIELD_W + REFINERY_W - 0.16, 0.055, 0]}
        material={terrainMats.hazard}
      >
        <boxGeometry args={[0.28, 0.04, MAP_D - 0.6]} />
      </mesh>

      {/* 3. Highway Zone Grass + Textured Asphalt 2-Lane Road + Sandy Coast */}
      <mesh
        position={[-MAP_W / 2 + OILFIELD_W + REFINERY_W + HIGHWAY_W / 2, -0.15, 0]}
        material={terrainMats.highwayGrass}
        receiveShadow
      >
        <boxGeometry args={[HIGHWAY_W, 0.3, MAP_D]} />
      </mesh>
      {/* Asphalt Road (gx 24..25 -> world x: 12..16, center 14) */}
      <mesh position={[14, 0.025, 0]} material={terrainMats.asphalt} receiveShadow>
        <boxGeometry args={[CELL_SIZE * 2, 0.06, MAP_D]} />
      </mesh>
      {/* Concrete Highway Curbs */}
      <mesh position={[11.95, 0.06, 0]} receiveShadow>
        <boxGeometry args={[0.18, 0.12, MAP_D]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.82} clippingPlanes={[strataClipPlane]} />
      </mesh>
      <mesh position={[16.05, 0.06, 0]} receiveShadow>
        <boxGeometry args={[0.18, 0.12, MAP_D]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.82} clippingPlanes={[strataClipPlane]} />
      </mesh>
      {/* Sandy Coastal Strip */}
      <mesh position={[23.3, -0.12, 0]} receiveShadow>
        <boxGeometry args={[1.6, 0.34, MAP_D]} />
        <meshStandardMaterial color="#e6d3a3" roughness={0.92} clippingPlanes={[strataClipPlane]} />
      </mesh>

      {/* 4. Offshore Water Cutaway Block, Foam & Seabed */}
      <mesh
        position={[MAP_W / 2 - OFFSHORE_W / 2, -3.2, 0]}
        material={terrainMats.seabed}
        receiveShadow
      >
        <boxGeometry args={[OFFSHORE_W, 0.6, MAP_D]} />
      </mesh>
      <mesh ref={waterRef} position={[MAP_W / 2 - OFFSHORE_W / 2, -1.52, 0]}>
        <boxGeometry args={[OFFSHORE_W, 2.78, MAP_D]} />
        <meshStandardMaterial
          color="#1785cc"
          emissive="#08385c"
          emissiveIntensity={0.22}
          transparent
          opacity={0.62}
          roughness={0.14}
          metalness={0.18}
          envMapIntensity={1.25}
          clippingPlanes={[strataClipPlane]}
        />
      </mesh>
      {/* Shoreline Surf Foam Strip */}
      <mesh ref={foamRef} position={[24.15, -0.09, 0]}>
        <boxGeometry args={[0.42, 0.05, MAP_D - 0.4]} />
        <meshBasicMaterial
          color="#e0f7ff"
          transparent
          opacity={0.62}
          clippingPlanes={[strataClipPlane]}
        />
      </mesh>

      {/* SUBSURFACE GEOLOGICAL STRATA BLOCKS */}
      <mesh position={[landCenterX, -1.1, 0]} material={terrainMats.topsoil}>
        <boxGeometry args={[landW, 1.6, MAP_D]} />
      </mesh>
      <mesh position={[landCenterX, -2.9, 0]} material={terrainMats.sandstone}>
        <boxGeometry args={[landW, 2.0, MAP_D]} />
      </mesh>
      <mesh position={[landCenterX, -4.6, 0]} material={terrainMats.caprock}>
        <boxGeometry args={[landW, 1.4, MAP_D]} />
      </mesh>
      <mesh position={[landCenterX, -6.7, 0]} material={terrainMats.shale}>
        <boxGeometry args={[landW, 2.8, MAP_D]} />
      </mesh>
      <mesh position={[0, -9.2, 0]} material={terrainMats.bedrock}>
        <boxGeometry args={[MAP_W, 2.2, MAP_D]} />
      </mesh>

      {/* Studio Maquette Dark Diorama Base Plinth */}
      <mesh position={[0, -10.55, 0]} material={MAT_CHARCOAL}>
        <boxGeometry args={[MAP_W + 0.8, 0.52, MAP_D + 0.8]} />
      </mesh>

      {/* Glowing Orange Cutaway Frame Along Front Diorama Slice Edge */}
      {cutawayEnabled && (
        <group>
          <mesh position={[0, -0.02, MAP_D / 2 + 0.05]} material={MAT_CUTAWAY_RIM}>
            <boxGeometry args={[MAP_W, 0.14, 0.12]} />
          </mesh>
          <mesh position={[-MAP_W / 2 - 0.04, -5.15, MAP_D / 2 + 0.05]} material={MAT_CUTAWAY_RIM}>
            <boxGeometry args={[0.12, 10.35, 0.12]} />
          </mesh>
          <mesh position={[MAP_W / 2 + 0.04, -5.15, MAP_D / 2 + 0.05]} material={MAT_CUTAWAY_RIM}>
            <boxGeometry args={[0.12, 10.35, 0.12]} />
          </mesh>
        </group>
      )}

      {/* Scenic Instanced Diorama Props (Trees, Rocks, Road Stripes, Lamps) */}
      <ScenicDioramaProps />

      {/* Subtle Valid-Zone Highlight Guide while Building */}
      {activeTool === 'build' && allowedZones.includes('oilfield') && (
        <mesh position={[-MAP_W / 2 + OILFIELD_W / 2, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <planeGeometry args={[OILFIELD_W - 0.3, MAP_D - 0.3]} />
          <meshBasicMaterial color="#22c55e" transparent opacity={0.07} depthWrite={false} />
        </mesh>
      )}
      {activeTool === 'build' && allowedZones.includes('refinery') && (
        <mesh
          position={[-MAP_W / 2 + OILFIELD_W + REFINERY_W / 2, 0.07, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={() => null}
        >
          <planeGeometry args={[REFINERY_W - 0.4, MAP_D - 0.4]} />
          <meshBasicMaterial color="#22c55e" transparent opacity={0.08} depthWrite={false} />
        </mesh>
      )}
      {activeTool === 'build' && allowedZones.includes('offshore') && (
        <mesh
          position={[MAP_W / 2 - OFFSHORE_W / 2, 0.05, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={() => null}
        >
          <planeGeometry args={[OFFSHORE_W - 0.3, MAP_D - 0.3]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.14} depthWrite={false} />
        </mesh>
      )}

      {/* SUBSURFACE OIL RESERVOIRS */}
      {sim.reservoirs.map((res) => {
        const wx = gridToWorldX(res.gx);
        const wz = gridToWorldZ(res.gz);
        const fillRatio = Math.max(0.15, res.remaining / res.capacity);
        const rWorld = res.radius * CELL_SIZE * 0.72;
        const height = res.kind === 'shale' ? 1.4 : 1.9;

        if (!res.discovered) {
          if (!cutawayEnabled) return null;
          return (
            <mesh key={res.id} position={[wx, res.depth, wz]} raycast={() => null}>
              <cylinderGeometry args={[rWorld * 0.75, rWorld * 0.85, height * 0.7, 16]} />
              <meshStandardMaterial color="#181d25" transparent opacity={0.22} depthWrite={false} />
            </mesh>
          );
        }

        const accent =
          res.kind === 'shale' ? '#ff8c2b' : res.kind === 'offshore' ? '#38bdf8' : '#f59e0b';
        const emissive =
          res.kind === 'shale' ? '#ff6a00' : res.kind === 'offshore' ? '#0284c7' : '#d97706';

        return (
          <group key={res.id} position={[wx, res.depth, wz]} raycast={() => null}>
            {/* Glossy Dark Oil Pocket */}
            <mesh scale={[1, fillRatio, 1]}>
              <cylinderGeometry args={[rWorld * 0.86, rWorld, height, 24]} />
              <meshStandardMaterial
                color={res.kind === 'shale' ? '#14171c' : '#0b0e12'}
                metalness={0.62}
                roughness={0.16}
                emissive={res.kind === 'offshore' ? '#0d2b3e' : '#1a1106'}
                emissiveIntensity={0.4}
              />
            </mesh>
            {/* Glowing Reservoir Discovery Ring */}
            <mesh position={[0, height * 0.52, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[rWorld * 0.76, rWorld * 0.94, 32]} />
              <meshStandardMaterial
                color={accent}
                emissive={emissive}
                emissiveIntensity={1.45}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
            {/* Surface Marker Beacon Ring */}
            <mesh position={[0, -res.depth + 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[rWorld * 0.54, rWorld * 0.68, 28]} />
              <meshBasicMaterial
                color={accent}
                transparent
                opacity={0.65}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        );
      })}

      {/* SEISMIC SURVEY RINGS */}
      {sim.seismicPings.map((ping) => {
        const wx = gridToWorldX(ping.gx);
        const wz = gridToWorldZ(ping.gz);
        const scale = 1 + ping.age * 4.5;
        const opacity = Math.max(0, 1 - ping.age / 3.5);
        return (
          <group key={ping.id} position={[wx, 0.14, wz]} raycast={() => null}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[scale, scale, 1]}>
              <ringGeometry args={[1.4, 1.75, 40]} />
              <meshBasicMaterial
                color={ping.foundCount > 0 ? '#ff8c00' : '#38bdf8'}
                transparent
                opacity={opacity}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh
              position={[0, -ping.age * 2.2, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[scale * 0.8, scale * 0.8, 1]}
            >
              <ringGeometry args={[1.1, 1.35, 32]} />
              <meshBasicMaterial
                color="#38bdf8"
                transparent
                opacity={opacity * 0.7}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        );
      })}

      {/* HOVER CURSOR (Survey or Build Footprint) */}
      {activeTool === 'survey' && hoverCell && (
        <mesh
          position={[gridToWorldX(hoverCell.gx), 0.12, gridToWorldZ(hoverCell.gz)]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={() => null}
        >
          <ringGeometry args={[CELL_SIZE * 2.6, CELL_SIZE * 3.1, 36]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.8} side={THREE.DoubleSide} />
        </mesh>
      )}

      {activeTool === 'build' && buildFootprint && placementCheck && (
        <group position={[buildFootprint.wx, 0.09, buildFootprint.wz]} raycast={() => null}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[buildFootprint.w - 0.1, buildFootprint.d - 0.1]} />
            <meshBasicMaterial
              color={placementCheck.ok ? '#10b981' : '#ef4444'}
              transparent
              opacity={0.32}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          {/* Crisp Glowing Footprint Perimeter Rim */}
          <mesh position={[0, 0.02, -buildFootprint.d / 2 + 0.08]}>
            <boxGeometry args={[buildFootprint.w, 0.06, 0.12]} />
            <meshBasicMaterial color={placementCheck.ok ? '#34d399' : '#f87171'} />
          </mesh>
          <mesh position={[0, 0.02, buildFootprint.d / 2 - 0.08]}>
            <boxGeometry args={[buildFootprint.w, 0.06, 0.12]} />
            <meshBasicMaterial color={placementCheck.ok ? '#34d399' : '#f87171'} />
          </mesh>
          <mesh position={[-buildFootprint.w / 2 + 0.08, 0.02, 0]}>
            <boxGeometry args={[0.12, 0.06, buildFootprint.d]} />
            <meshBasicMaterial color={placementCheck.ok ? '#34d399' : '#f87171'} />
          </mesh>
          <mesh position={[buildFootprint.w / 2 - 0.08, 0.02, 0]}>
            <boxGeometry args={[0.12, 0.06, buildFootprint.d]} />
            <meshBasicMaterial color={placementCheck.ok ? '#34d399' : '#f87171'} />
          </mesh>
        </group>
      )}
    </group>
  );
});

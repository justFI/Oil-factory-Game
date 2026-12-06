import React, { useMemo, useRef } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BUILDING_CATALOG, CELL_SIZE, GRID_DEPTH, GRID_WIDTH } from '../sim/catalog';
import { canPlaceBuilding, gridToWorldX, gridToWorldZ, worldToGrid } from '../sim/worldGen';
import { useGameStore } from '../store/useGameStore';
import { MAT_CUTAWAY_RIM, strataClipPlane } from './CutawayMaterials';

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

export const TerrainBlock: React.FC<TerrainBlockProps> = ({ hoverCell, onHoverCell }) => {
  const sim = useGameStore((s) => s.sim);
  const activeTool = useGameStore((s) => s.activeTool);
  const buildKind = useGameStore((s) => s.buildKind);
  const buildRotation = useGameStore((s) => s.buildRotation);
  const cutawayEnabled = useGameStore((s) => s.cutawayEnabled);
  const trySurveyAt = useGameStore((s) => s.trySurveyAt);
  const tryPlaceAt = useGameStore((s) => s.tryPlaceAt);
  const selectBuilding = useGameStore((s) => s.selectBuilding);

  const waterRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (waterRef.current) {
      waterRef.current.position.y = -0.35 + Math.sin(clock.elapsedTime * 1.4) * 0.04;
    }
  });

  // Subsurface geological strata slabs clipped by strataClipPlane
  const strataMaterials = useMemo(() => {
    const mk = (color: string, roughness = 0.92) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness: 0.05,
        clippingPlanes: [strataClipPlane],
        clipShadows: true,
      });
    return {
      topsoil: mk('#9c6e44', 0.95),
      sandstone: mk('#c29963', 0.9),
      caprock: mk('#6f747d', 0.85),
      shale: mk('#3e434c', 0.82),
      bedrock: mk('#22262e', 0.95),
      seabed: mk('#7e755c', 0.92),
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

  const landW = OILFIELD_W + REFINERY_W + HIGHWAY_W; // 60
  const landCenterX = -MAP_W / 2 + landW / 2; // -6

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
      {/* 1. Oilfield Lush Grass */}
      <mesh position={[-MAP_W / 2 + OILFIELD_W / 2, -0.15, 0]} receiveShadow>
        <boxGeometry args={[OILFIELD_W, 0.3, MAP_D]} />
        <meshStandardMaterial color="#58a346" roughness={0.9} metalness={0.02} clippingPlanes={[strataClipPlane]} />
      </mesh>

      {/* 2. Refinery Concrete Pad */}
      <mesh position={[-MAP_W / 2 + OILFIELD_W + REFINERY_W / 2, -0.14, 0]} receiveShadow>
        <boxGeometry args={[REFINERY_W, 0.32, MAP_D]} />
        <meshStandardMaterial color="#b4bcc6" roughness={0.82} metalness={0.08} clippingPlanes={[strataClipPlane]} />
      </mesh>

      {/* Subtle Refinery Pad Border Trim */}
      <mesh position={[-MAP_W / 2 + OILFIELD_W + REFINERY_W / 2, 0.03, 0]} receiveShadow>
        <boxGeometry args={[REFINERY_W - 0.3, 0.03, MAP_D - 0.3]} />
        <meshStandardMaterial color="#9ea8b4" roughness={0.85} clippingPlanes={[strataClipPlane]} />
      </mesh>

      {/* 3. Highway Zone Grass + Asphalt 2-Lane Road + Beach Edge */}
      <mesh position={[-MAP_W / 2 + OILFIELD_W + REFINERY_W + HIGHWAY_W / 2, -0.15, 0]} receiveShadow>
        <boxGeometry args={[HIGHWAY_W, 0.3, MAP_D]} />
        <meshStandardMaterial color="#67a84e" roughness={0.9} clippingPlanes={[strataClipPlane]} />
      </mesh>
      {/* Asphalt Road (gx 24..25 -> world x: 12..16, center 14) */}
      <mesh position={[14, 0.02, 0]} receiveShadow>
        <boxGeometry args={[CELL_SIZE * 2, 0.06, MAP_D]} />
        <meshStandardMaterial color="#2f343b" roughness={0.88} clippingPlanes={[strataClipPlane]} />
      </mesh>
      {/* Road Center Dashed Stripes */}
      {Array.from({ length: 14 }).map((_, i) => (
        <mesh key={i} position={[14, 0.055, -MAP_D / 2 + 1.6 + i * 3.1]}>
          <boxGeometry args={[0.16, 0.015, 1.5]} />
          <meshStandardMaterial color="#f5c542" roughness={0.5} clippingPlanes={[strataClipPlane]} />
        </mesh>
      ))}
      {/* Sandy Coastal Strip */}
      <mesh position={[23.4, -0.12, 0]} receiveShadow>
        <boxGeometry args={[1.4, 0.34, MAP_D]} />
        <meshStandardMaterial color="#dfcb9c" roughness={0.92} clippingPlanes={[strataClipPlane]} />
      </mesh>

      {/* 4. Offshore Water Cutaway Block & Seabed */}
      <mesh position={[MAP_W / 2 - OFFSHORE_W / 2, -3.2, 0]} receiveShadow>
        <boxGeometry args={[OFFSHORE_W, 0.6, MAP_D]} />
        <primitive object={strataMaterials.seabed} attach="material" />
      </mesh>
      <mesh ref={waterRef} position={[MAP_W / 2 - OFFSHORE_W / 2, -1.55, 0]}>
        <boxGeometry args={[OFFSHORE_W, 2.75, MAP_D]} />
        <meshPhysicalMaterial
          color="#1e88c9"
          transparent
          opacity={0.58}
          roughness={0.18}
          metalness={0.05}
          clippingPlanes={[strataClipPlane]}
        />
      </mesh>

      {/* SUBSURFACE GEOLOGICAL STRATA BLOCKS (Onshore + Refinery + Highway) */}
      <mesh position={[landCenterX, -1.1, 0]} receiveShadow>
        <boxGeometry args={[landW, 1.6, MAP_D]} />
        <primitive object={strataMaterials.topsoil} attach="material" />
      </mesh>
      <mesh position={[landCenterX, -2.9, 0]} receiveShadow>
        <boxGeometry args={[landW, 2.0, MAP_D]} />
        <primitive object={strataMaterials.sandstone} attach="material" />
      </mesh>
      <mesh position={[landCenterX, -4.6, 0]} receiveShadow>
        <boxGeometry args={[landW, 1.4, MAP_D]} />
        <primitive object={strataMaterials.caprock} attach="material" />
      </mesh>
      <mesh position={[landCenterX, -6.7, 0]} receiveShadow>
        <boxGeometry args={[landW, 2.8, MAP_D]} />
        <primitive object={strataMaterials.shale} attach="material" />
      </mesh>
      <mesh position={[0, -9.2, 0]} receiveShadow>
        <boxGeometry args={[MAP_W, 2.2, MAP_D]} />
        <primitive object={strataMaterials.bedrock} attach="material" />
      </mesh>

      {/* Glowing Orange Cutaway Frame Along Front Diorama Slice Edge when Cutaway Mode is ON */}
      {cutawayEnabled && (
        <mesh position={[0, -0.02, MAP_D / 2 + 0.05]}>
          <boxGeometry args={[MAP_W, 0.14, 0.12]} />
          <primitive object={MAT_CUTAWAY_RIM} attach="material" />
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
          // Faint hint silhouette only when cutaway is active
          if (!cutawayEnabled) return null;
          return (
            <mesh key={res.id} position={[wx, res.depth, wz]}>
              <cylinderGeometry args={[rWorld * 0.75, rWorld * 0.85, height * 0.7, 16]} />
              <meshStandardMaterial color="#1b2028" transparent opacity={0.18} depthWrite={false} />
            </mesh>
          );
        }

        return (
          <group key={res.id} position={[wx, res.depth, wz]}>
            {/* Oil Pocket Mass */}
            <mesh scale={[1, fillRatio, 1]}>
              <cylinderGeometry args={[rWorld * 0.88, rWorld, height, 24]} />
              <meshStandardMaterial
                color={res.kind === 'shale' ? '#17191d' : '#0f1215'}
                metalness={0.45}
                roughness={0.22}
                emissive={res.kind === 'offshore' ? '#102a38' : '#141008'}
                emissiveIntensity={0.35}
              />
            </mesh>
            {/* Glowing Reservoir Discovery Ring */}
            <mesh position={[0, height * 0.52, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[rWorld * 0.76, rWorld * 0.94, 32]} />
              <meshStandardMaterial
                color={res.kind === 'shale' ? '#ff8c2b' : res.kind === 'offshore' ? '#38bdf8' : '#f59e0b'}
                emissive={res.kind === 'shale' ? '#ff6a00' : res.kind === 'offshore' ? '#0284c7' : '#d97706'}
                emissiveIntensity={1.2}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Surface Marker Beacon Ring so player knows where to place drill rigs */}
            <mesh position={[0, -res.depth + 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[rWorld * 0.55, rWorld * 0.68, 28]} />
              <meshBasicMaterial
                color={res.kind === 'shale' ? '#fb923c' : res.kind === 'offshore' ? '#38bdf8' : '#fbbf24'}
                transparent
                opacity={0.55}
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
          <group key={ping.id} position={[wx, 0.14, wz]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[scale, scale, 1]}>
              <ringGeometry args={[1.4, 1.75, 40]} />
              <meshBasicMaterial
                color={ping.foundCount > 0 ? '#ff8c00' : '#38bdf8'}
                transparent
                opacity={opacity}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh position={[0, -ping.age * 2.2, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[scale * 0.8, scale * 0.8, 1]}>
              <ringGeometry args={[1.1, 1.35, 32]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={opacity * 0.7} side={THREE.DoubleSide} />
            </mesh>
          </group>
        );
      })}

      {/* HOVER CURSOR (Survey or Build) */}
      {activeTool === 'survey' && hoverCell && (
        <mesh
          position={[gridToWorldX(hoverCell.gx), 0.1, gridToWorldZ(hoverCell.gz)]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[CELL_SIZE * 2.6, CELL_SIZE * 3.1, 36]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.75} side={THREE.DoubleSide} />
        </mesh>
      )}

      {activeTool === 'build' && buildFootprint && placementCheck && (
        <mesh position={[buildFootprint.wx, 0.08, buildFootprint.wz]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[buildFootprint.w - 0.1, buildFootprint.d - 0.1]} />
          <meshBasicMaterial
            color={placementCheck.ok ? '#22c55e' : '#ef4444'}
            transparent
            opacity={0.42}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
};

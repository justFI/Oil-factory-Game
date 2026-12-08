import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BUILDING_CATALOG, CELL_SIZE, FLUID_META } from '../sim/catalog';
import {
  getBuildingPortInfo,
  getCompatibleTargets,
  getPreviewPortPositions,
  sideDelta,
} from '../sim/pipeRouter';
import { BuildingInstance, BuildingKind, FluidType, PortDef } from '../sim/types';
import { canPlaceBuilding, getRotatedSize, gridToWorldX, gridToWorldZ } from '../sim/worldGen';
import { useGameStore } from '../store/useGameStore';
import {
  getFluidMaterial,
  MAT_GHOST_INVALID,
  MAT_GHOST_VALID,
  MAT_PORT_COMPATIBLE,
  MAT_PORT_COMPATIBLE_BEAM,
  MAT_PORT_INCOMPATIBLE,
  MAT_PORT_ORIGIN,
} from './CutawayMaterials';
import { DistillationTowerModel } from './models/DistillationTowerModel';
import {
  FrackingRigModel,
  GasStationModel,
  LoadingBayModel,
  OffshoreRigModel,
} from './models/DrillingAndDownstreamModels';
import { PumpjackModel } from './models/PumpjackModel';
import {
  BoosterPumpModel,
  CatCrackerModel,
  DesulfurizerModel,
  FlareStackModel,
  StorageTankModel,
} from './models/RefineryUnitsModels';

function getPrimaryFillRatio(b: BuildingInstance): { fluid?: FluidType; ratio: number } {
  const cap = BUILDING_CATALOG[b.kind].tankCapacity * (b.level === 2 ? 1.55 : 1);
  if (b.assignedFluid) {
    return { fluid: b.assignedFluid, ratio: (b.buffers[b.assignedFluid] ?? 0) / cap };
  }
  const entries = Object.entries(b.buffers) as Array<[FluidType, number]>;
  let bestF: FluidType | undefined;
  let bestAmt = 0;
  for (const [f, amt] of entries) {
    if (amt > bestAmt) {
      bestAmt = amt;
      bestF = f;
    }
  }
  return { fluid: bestF, ratio: bestAmt / cap };
}

/** Shared helper that renders the exact 3D architectural model for any BuildingKind */
const FacilityModelBody: React.FC<{
  kind: BuildingKind;
  efficiency: number;
  cutaway: boolean;
  fluid?: FluidType;
  fillRatio: number;
  building?: BuildingInstance;
  isGhost?: boolean;
}> = React.memo(({ kind, efficiency, cutaway, fluid, fillRatio, building, isGhost = false }) => {
  switch (kind) {
    case 'pumpjack':
      return <PumpjackModel efficiency={efficiency} cutaway={cutaway} isGhost={isGhost} />;
    case 'distillation_tower':
      return <DistillationTowerModel efficiency={efficiency} cutaway={cutaway} isGhost={isGhost} />;
    case 'cat_cracker':
      return <CatCrackerModel efficiency={efficiency} cutaway={cutaway} isGhost={isGhost} />;
    case 'desulfurizer':
      return <DesulfurizerModel efficiency={efficiency} cutaway={cutaway} isGhost={isGhost} />;
    case 'storage_tank':
      return (
        <StorageTankModel
          cutaway={cutaway}
          fluid={fluid}
          fillRatio={fillRatio}
          isGhost={isGhost}
        />
      );
    case 'booster_pump':
      return <BoosterPumpModel efficiency={efficiency} cutaway={cutaway} isGhost={isGhost} />;
    case 'flare_stack':
      return <FlareStackModel efficiency={efficiency} isGhost={isGhost} />;
    case 'fracking_rig':
      return <FrackingRigModel efficiency={efficiency} cutaway={cutaway} isGhost={isGhost} />;
    case 'offshore_rig':
      return <OffshoreRigModel efficiency={efficiency} cutaway={cutaway} isGhost={isGhost} />;
    case 'loading_bay':
      return <LoadingBayModel fluid={fluid} fillRatio={fillRatio} isGhost={isGhost} />;
    case 'gas_station':
      return building ? (
        <GasStationModel building={building} cutaway={cutaway} isGhost={isGhost} />
      ) : null;
  }
});

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

/**
 * Interactive 3D Port Node with unmistakable visual states:
 * - Origin: pulsing gold-white beacon
 * - Compatible Target: bright neon-emerald vertical light pillar + bobbing arrow + badge!
 * - Incompatible: dimmed tiny grey dot (zero visual clutter)
 * - Idle Pipe Mode: fluid-colored orb + directional arrow + hover tooltip
 */
const InteractivePortNode: React.FC<{
  building: BuildingInstance;
  port: PortDef;
  worldExitX: number;
  worldExitZ: number;
  inPipeMode: boolean;
  isOrigin: boolean;
  hasOrigin: boolean;
  compatibleFluid?: FluidType;
}> = React.memo(
  ({
    building,
    port,
    worldExitX,
    worldExitZ,
    inPipeMode,
    isOrigin,
    hasOrigin,
    compatibleFluid,
  }) => {
    const locale = useGameStore((s) => s.locale);
    const handlePortClick = useGameStore((s) => s.handlePortClick);
    const setHoveredPort = useGameStore((s) => s.setHoveredPort);
    const [localHover, setLocalHover] = useState(false);

    const orbRef = useRef<THREE.Mesh>(null);
    const ringRef = useRef<THREE.Mesh>(null);
    const arrowRef = useRef<THREE.Mesh>(null);

    const isCompatible = Boolean(compatibleFluid);
    const isDimmed = inPipeMode && hasOrigin && !isOrigin && !isCompatible;

    useFrame(({ clock }) => {
      const t = clock.elapsedTime;
      if (orbRef.current) {
        if (isOrigin) {
          const s = 1.18 + Math.sin(t * 7) * 0.14;
          orbRef.current.scale.setScalar(s);
        } else if (isCompatible) {
          const s = (localHover ? 1.4 : 1.15) + Math.sin(t * 6.5) * 0.16;
          orbRef.current.scale.setScalar(s);
        } else {
          orbRef.current.scale.setScalar(localHover ? 1.25 : 1);
        }
      }
      if (ringRef.current && (isOrigin || isCompatible)) {
        const pulse = 1 + ((t * 1.4) % 1) * 0.75;
        ringRef.current.scale.setScalar(pulse);
      }
      if (arrowRef.current && isCompatible) {
        arrowRef.current.position.y = 2.35 + Math.sin(t * 5.5) * 0.25;
      }
    });

    const fluidKey = compatibleFluid ?? port.produces ?? building.assignedFluid ?? port.accepts[0];
    const fluidMeta = FLUID_META[fluidKey];
    const idleMat = useMemo(() => {
      if (port.direction === 'out') {
        return getFluidMaterial(fluidKey, true);
      }
      return null;
    }, [port.direction, fluidKey]);

    const radius = !inPipeMode ? 0.2 : isDimmed ? 0.18 : isCompatible || isOrigin ? 0.38 : 0.32;

    const portLabel = locale === 'zh' ? port.labelZh : port.labelEn;
    const fluidName = locale === 'zh' ? fluidMeta.nameZh : fluidMeta.nameEn;

    return (
      <group position={[worldExitX, 0.92, worldExitZ]}>
        {/* Generous Invisible Hit Sphere for Effortless Clicking */}
        {inPipeMode && !isDimmed && (
          <mesh
            onPointerOver={(e) => {
              e.stopPropagation();
              setLocalHover(true);
              setHoveredPort({ buildingId: building.id, portId: port.id });
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              setLocalHover(false);
              setHoveredPort(null);
              document.body.style.cursor = 'auto';
            }}
            onClick={(e) => {
              e.stopPropagation();
              handlePortClick(building.id, port.id, port.direction);
            }}
          >
            <sphereGeometry args={[0.72, 10, 10]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        )}

        {/* Visible Port Sphere */}
        <mesh
          ref={orbRef}
          material={
            isOrigin
              ? MAT_PORT_ORIGIN
              : isCompatible
                ? MAT_PORT_COMPATIBLE
                : isDimmed
                  ? MAT_PORT_INCOMPATIBLE
                  : idleMat ?? undefined
          }
          onClick={(e) => {
            if (!inPipeMode) return;
            e.stopPropagation();
            handlePortClick(building.id, port.id, port.direction);
          }}
        >
          <sphereGeometry args={[radius, 14, 14]} />
          {!isOrigin && !isCompatible && !isDimmed && !idleMat && (
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#0ea5e9"
              emissiveIntensity={inPipeMode ? 1.05 : 0.45}
            />
          )}
        </mesh>

        {/* Idle Direction Collar (OUT = Green Ring, IN = Cyan Ring) */}
        {inPipeMode && !hasOrigin && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} raycast={NOOP_RAYCAST}>
            <ringGeometry args={[0.38, 0.52, 20]} />
            <meshBasicMaterial
              color={port.direction === 'out' ? '#22c55e' : '#38bdf8'}
              side={THREE.DoubleSide}
              transparent
              opacity={localHover ? 0.95 : 0.72}
            />
          </mesh>
        )}

        {/* COMPATIBLE TARGET BEACON: Tall Vivid Emerald Light Pillar + Expanding Ring + Bobbing Arrow */}
        {isCompatible && (
          <group raycast={NOOP_RAYCAST}>
            {/* Tall Vertical Emerald Beacon Beam */}
            <mesh position={[0, 1.45, 0]} material={MAT_PORT_COMPATIBLE_BEAM}>
              <cylinderGeometry args={[0.14, 0.3, 3.0, 12, 1, true]} />
            </mesh>
            {/* Pulsing Ground/Port Target Ring */}
            <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.78, 0]}>
              <ringGeometry args={[0.55, 0.76, 24]} />
              <meshBasicMaterial color="#00f59b" side={THREE.DoubleSide} transparent opacity={0.9} />
            </mesh>
            {/* Bobbing Downward Target Chevron Cone */}
            <mesh
              ref={arrowRef}
              position={[0, 2.35, 0]}
              rotation={[Math.PI, 0, 0]}
              material={MAT_PORT_COMPATIBLE}
            >
              <coneGeometry args={[0.36, 0.65, 6]} />
            </mesh>
            {/* Crisp Matching Color Floating Badge */}
            <Html position={[0, 3.15, 0]} center distanceFactor={28} style={{ pointerEvents: 'none' }}>
              <div className={`port-beacon-tag compatible ${localHover ? 'hovered' : ''}`}>
                <span className="port-dot" style={{ background: fluidMeta.color }} />
                <span>
                  ✓ {port.direction === 'in' ? 'IN' : 'OUT'} · {fluidName}
                </span>
              </div>
            </Html>
          </group>
        )}

        {/* SELECTED ORIGIN BEACON */}
        {isOrigin && (
          <group raycast={NOOP_RAYCAST}>
            <mesh position={[0, 1.1, 0]}>
              <cylinderGeometry args={[0.1, 0.22, 2.2, 12, 1, true]} />
              <meshBasicMaterial
                color="#ffae00"
                transparent
                opacity={0.35}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.78, 0]}>
              <ringGeometry args={[0.5, 0.68, 24]} />
              <meshBasicMaterial color="#ffae00" side={THREE.DoubleSide} transparent opacity={0.9} />
            </mesh>
            <Html position={[0, 2.55, 0]} center distanceFactor={28} style={{ pointerEvents: 'none' }}>
              <div className="port-beacon-tag origin">
                <span className="port-dot" style={{ background: fluidMeta.color }} />
                <span>
                  {port.direction === 'out' ? 'OUT' : 'IN'} · {portLabel}
                </span>
              </div>
            </Html>
          </group>
        )}

        {/* HOVER TOOLTIP WHEN CHOOSING FIRST PORT */}
        {inPipeMode && !hasOrigin && localHover && (
          <Html position={[0, 1.25, 0]} center distanceFactor={26} style={{ pointerEvents: 'none' }}>
            <div className="port-beacon-tag idle-hover">
              <span className="port-dot" style={{ background: fluidMeta.color }} />
              <span>
                {port.direction === 'out' ? 'OUT' : 'IN'} · {portLabel} ({fluidName})
              </span>
            </div>
          </Html>
        )}
      </group>
    );
  }
);

const SingleBuildingMesh: React.FC<{
  building: BuildingInstance;
  cutaway: boolean;
  selected: boolean;
  inPipeMode: boolean;
  compatibleTargets: Map<string, FluidType> | null;
}> = React.memo(({ building, cutaway, selected, inPipeMode, compatibleTargets }) => {
  const activeTool = useGameStore((s) => s.activeTool);
  const pendingPipeOrigin = useGameStore((s) => s.pendingPipeOrigin);
  const selectBuilding = useGameStore((s) => s.selectBuilding);
  const tryDemolishBuilding = useGameStore((s) => s.tryDemolishBuilding);

  const size = getRotatedSize(building.kind, building.rotation);
  const wx = gridToWorldX(building.gx) + ((size.w - 1) * CELL_SIZE) / 2;
  const wz = gridToWorldZ(building.gz) + ((size.d - 1) * CELL_SIZE) / 2;
  const rotY = -building.rotation * (Math.PI / 2);

  const fill = getPrimaryFillRatio(building);

  const onBodyClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (activeTool === 'demolish') {
      tryDemolishBuilding(building.id);
    } else if (activeTool === 'select') {
      selectBuilding(building.id);
    }
  };

  const entry = BUILDING_CATALOG[building.kind];

  return (
    <group>
      <group position={[wx, 0, wz]} rotation={[0, rotY, 0]} onClick={onBodyClick}>
        <FacilityModelBody
          kind={building.kind}
          efficiency={building.efficiency}
          cutaway={cutaway}
          fluid={fill.fluid}
          fillRatio={fill.ratio}
          building={building}
        />

        {/* Selected Highlight Frame */}
        {selected && (
          <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NOOP_RAYCAST}>
            <ringGeometry
              args={[
                Math.max(entry.size.w, entry.size.d) * CELL_SIZE * 0.58,
                Math.max(entry.size.w, entry.size.d) * CELL_SIZE * 0.65,
                32,
              ]}
            />
            <meshBasicMaterial color="#ff7b00" side={THREE.DoubleSide} />
          </mesh>
        )}

        {/* Alert Indicator Beacon */}
        {building.alertKey && building.alertKey !== 'idle' && (
          <mesh
            position={[0, building.kind === 'distillation_tower' ? 11.4 : 4.2, 0]}
            raycast={NOOP_RAYCAST}
          >
            <octahedronGeometry args={[0.36, 0]} />
            <meshStandardMaterial
              color="#ef4444"
              emissive="#dc2626"
              emissiveIntensity={1.8}
              toneMapped={false}
            />
          </mesh>
        )}
      </group>

      {/* Interactive Port Spheres & Compatible Beacons */}
      {(inPipeMode || selected) &&
        entry.ports.map((port) => {
          const info = getBuildingPortInfo(building, port.id);
          if (!info) return null;
          const isOrigin =
            pendingPipeOrigin?.buildingId === building.id && pendingPipeOrigin?.portId === port.id;
          const compatFluid = compatibleTargets?.get(`${building.id}:${port.id}`);

          return (
            <InteractivePortNode
              key={port.id}
              building={building}
              port={port}
              worldExitX={info.worldExitX}
              worldExitZ={info.worldExitZ}
              inPipeMode={inPipeMode}
              isOrigin={isOrigin}
              hasOrigin={Boolean(pendingPipeOrigin)}
              compatibleFluid={compatFluid}
            />
          );
        })}
    </group>
  );
});

/**
 * Real-Model Translucent Build Preview Ghost!
 * Renders the exact 3D structure + its rotated port arrows with hologram tinting.
 */
const BuildGhostPreview: React.FC<{
  kind: BuildingKind;
  gx: number;
  gz: number;
  rotation: 0 | 1 | 2 | 3;
  isValid: boolean;
}> = React.memo(({ kind, gx, gz, rotation, isValid }) => {
  const ghostGroupRef = useRef<THREE.Group>(null);
  const size = getRotatedSize(kind, rotation);
  const wx = gridToWorldX(gx) + ((size.w - 1) * CELL_SIZE) / 2;
  const wz = gridToWorldZ(gz) + ((size.d - 1) * CELL_SIZE) / 2;
  const rotY = -rotation * (Math.PI / 2);

  const previewPorts = useMemo(
    () => getPreviewPortPositions(kind, gx, gz, rotation),
    [kind, gx, gz, rotation]
  );

  // Override all child mesh materials with translucent valid/invalid ghost material without mutating shared mats
  useLayoutEffect(() => {
    const root = ghostGroupRef.current;
    if (!root) return;
    const mat = isValid ? MAT_GHOST_VALID : MAT_GHOST_INVALID;
    root.traverse((obj) => {
      obj.raycast = NOOP_RAYCAST;
      if (obj instanceof THREE.Mesh) {
        obj.material = mat;
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
  }, [kind, isValid]);

  return (
    <group raycast={NOOP_RAYCAST}>
      {/* Actual Full 3D Building Structure in Translucent Hologram Tint */}
      <group ref={ghostGroupRef} position={[wx, 0.04, wz]} rotation={[0, rotY, 0]}>
        <FacilityModelBody
          kind={kind}
          efficiency={1}
          cutaway={false}
          fillRatio={0.65}
          isGhost={true}
        />
      </group>

      {/* Rotated Port Direction Indicators on the Ghost so player knows exact pipe exits */}
      {previewPorts.map(({ port, worldExitX, worldExitZ, side }) => {
        const delta = sideDelta(side);
        const angleY = Math.atan2(delta.dx, delta.dz) + (port.direction === 'in' ? Math.PI : 0);
        const fluidKey = port.produces ?? port.accepts[0];
        const color = port.direction === 'out' ? FLUID_META[fluidKey]?.color ?? '#22c55e' : '#38bdf8';

        return (
          <group
            key={port.id}
            position={[worldExitX, 0.92, worldExitZ]}
            rotation={[0, angleY, 0]}
            raycast={NOOP_RAYCAST}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.24, 0.56, 8]} />
              <meshBasicMaterial color={color} transparent opacity={0.9} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
});

export const BuildingMeshes: React.FC<{
  hoverCell: { gx: number; gz: number } | null;
}> = ({ hoverCell }) => {
  const sim = useGameStore((s) => s.sim);
  const cutawayEnabled = useGameStore((s) => s.cutawayEnabled);
  const selectedBuildingId = useGameStore((s) => s.selectedBuildingId);
  const activeTool = useGameStore((s) => s.activeTool);
  const buildKind = useGameStore((s) => s.buildKind);
  const buildRotation = useGameStore((s) => s.buildRotation);
  const pendingPipeOrigin = useGameStore((s) => s.pendingPipeOrigin);
  const structureVersion = useGameStore((s) => s.structureVersion);
  // Only trigger React re-render of buildings when alerts or quantized tank fill levels (10% buckets) change
  const visualSignature = useGameStore((s) =>
    s.sim.buildings
      .map((b) => {
        const effBucket = b.efficiency > 0.05 ? 1 : 0;
        const fillBucket =
          b.kind === 'storage_tank' || b.kind === 'loading_bay' || b.kind === 'gas_station'
            ? Math.round((Object.values(b.buffers).reduce((a, v) => a + (v ?? 0), 0) / 50))
            : 0;
        return `${b.id}:${b.level}:${b.alertKey ?? ''}:${effBucket}:${fillBucket}`;
      })
      .join('|')
  );
  void visualSignature;

  const inPipeMode = activeTool === 'pipe';

  // Compute all compatible ports across the entire map whenever an origin port is selected
  const compatibleTargets = useMemo(() => {
    if (!inPipeMode || !pendingPipeOrigin) return null;
    return getCompatibleTargets(
      sim.buildings,
      sim.pipes,
      pendingPipeOrigin.buildingId,
      pendingPipeOrigin.portId
    );
  }, [inPipeMode, pendingPipeOrigin, sim.buildings, sim.pipes, structureVersion]);

  const placementValid = useMemo(() => {
    if (activeTool !== 'build' || !hoverCell) return false;
    return canPlaceBuilding(
      buildKind,
      hoverCell.gx,
      hoverCell.gz,
      buildRotation,
      sim.buildings,
      sim.zones,
      sim.reservoirs
    ).ok;
  }, [
    activeTool,
    hoverCell,
    buildKind,
    buildRotation,
    sim.buildings,
    sim.zones,
    sim.reservoirs,
    structureVersion,
  ]);

  return (
    <group>
      {sim.buildings.map((b) => (
        <SingleBuildingMesh
          key={b.id}
          building={b}
          cutaway={cutawayEnabled}
          selected={selectedBuildingId === b.id}
          inPipeMode={inPipeMode}
          compatibleTargets={compatibleTargets}
        />
      ))}

      {/* Real 3D Model Build Ghost Preview (replaces old orange box!) */}
      {activeTool === 'build' && hoverCell && (
        <BuildGhostPreview
          kind={buildKind}
          gx={hoverCell.gx}
          gz={hoverCell.gz}
          rotation={buildRotation}
          isValid={placementValid}
        />
      )}
    </group>
  );
};

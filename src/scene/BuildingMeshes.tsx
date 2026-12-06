import React, { useMemo } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { BUILDING_CATALOG, CELL_SIZE, FLUID_META } from '../sim/catalog';
import { getBuildingPortInfo } from '../sim/pipeRouter';
import { BuildingInstance, FluidType } from '../sim/types';
import { getRotatedSize, gridToWorldX, gridToWorldZ } from '../sim/worldGen';
import { useGameStore } from '../store/useGameStore';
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

const SingleBuildingMesh: React.FC<{
  building: BuildingInstance;
  cutaway: boolean;
  selected: boolean;
}> = ({ building, cutaway, selected }) => {
  const activeTool = useGameStore((s) => s.activeTool);
  const pendingPipeOrigin = useGameStore((s) => s.pendingPipeOrigin);
  const selectBuilding = useGameStore((s) => s.selectBuilding);
  const tryDemolishBuilding = useGameStore((s) => s.tryDemolishBuilding);
  const handlePortClick = useGameStore((s) => s.handlePortClick);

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
        {building.kind === 'pumpjack' && (
          <PumpjackModel efficiency={building.efficiency} cutaway={cutaway} />
        )}
        {building.kind === 'distillation_tower' && (
          <DistillationTowerModel efficiency={building.efficiency} cutaway={cutaway} />
        )}
        {building.kind === 'cat_cracker' && (
          <CatCrackerModel efficiency={building.efficiency} cutaway={cutaway} />
        )}
        {building.kind === 'desulfurizer' && (
          <DesulfurizerModel efficiency={building.efficiency} cutaway={cutaway} />
        )}
        {building.kind === 'storage_tank' && (
          <StorageTankModel cutaway={cutaway} fluid={fill.fluid} fillRatio={fill.ratio} />
        )}
        {building.kind === 'booster_pump' && (
          <BoosterPumpModel efficiency={building.efficiency} cutaway={cutaway} />
        )}
        {building.kind === 'flare_stack' && <FlareStackModel efficiency={building.efficiency} />}
        {building.kind === 'fracking_rig' && (
          <FrackingRigModel efficiency={building.efficiency} cutaway={cutaway} />
        )}
        {building.kind === 'offshore_rig' && (
          <OffshoreRigModel efficiency={building.efficiency} cutaway={cutaway} />
        )}
        {building.kind === 'loading_bay' && (
          <LoadingBayModel fluid={fill.fluid} fillRatio={fill.ratio} />
        )}
        {building.kind === 'gas_station' && (
          <GasStationModel building={building} cutaway={cutaway} />
        )}

        {/* Selected Highlight Frame */}
        {selected && (
          <mesh position={[0, 0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[
                Math.max(entry.size.w, entry.size.d) * CELL_SIZE * 0.58,
                Math.max(entry.size.w, entry.size.d) * CELL_SIZE * 0.64,
                32,
              ]}
            />
            <meshBasicMaterial color="#ff7b00" side={THREE.DoubleSide} />
          </mesh>
        )}

        {/* Alert Indicator Beacon */}
        {building.alertKey && building.alertKey !== 'idle' && (
          <mesh position={[0, building.kind === 'distillation_tower' ? 10.6 : 3.8, 0]}>
            <octahedronGeometry args={[0.35, 0]} />
            <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.6} />
          </mesh>
        )}
      </group>

      {/* Interactive Port Spheres in Pipe Mode (or Subtle Port Stubs) */}
      {(activeTool === 'pipe' || selected) &&
        entry.ports.map((port) => {
          const info = getBuildingPortInfo(building, port.id);
          if (!info) return null;
          const isOrigin =
            pendingPipeOrigin?.buildingId === building.id && pendingPipeOrigin?.portId === port.id;
          const fluidKey = port.produces ?? building.assignedFluid ?? port.accepts[0];
          const color = isOrigin
            ? '#ffffff'
            : port.direction === 'out'
              ? FLUID_META[fluidKey]?.color ?? '#22c55e'
              : '#38bdf8';

          return (
            <group key={port.id} position={[info.worldExitX, 0.88, info.worldExitZ]}>
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  if (activeTool === 'pipe') {
                    handlePortClick(building.id, port.id, port.direction);
                  }
                }}
              >
                <sphereGeometry args={[activeTool === 'pipe' ? 0.34 : 0.2, 14, 14]} />
                <meshStandardMaterial
                  color={color}
                  emissive={port.direction === 'out' ? '#22c55e' : '#0ea5e9'}
                  emissiveIntensity={isOrigin ? 2.2 : activeTool === 'pipe' ? 1.1 : 0.4}
                />
              </mesh>
            </group>
          );
        })}
    </group>
  );
};

export const BuildingMeshes: React.FC<{
  hoverCell: { gx: number; gz: number } | null;
}> = ({ hoverCell }) => {
  const buildings = useGameStore((s) => s.sim.buildings);
  const cutawayEnabled = useGameStore((s) => s.cutawayEnabled);
  const selectedBuildingId = useGameStore((s) => s.selectedBuildingId);
  const activeTool = useGameStore((s) => s.activeTool);
  const buildKind = useGameStore((s) => s.buildKind);
  const buildRotation = useGameStore((s) => s.buildRotation);

  const previewPos = useMemo(() => {
    if (activeTool !== 'build' || !hoverCell) return null;
    const size = getRotatedSize(buildKind, buildRotation);
    return {
      wx: gridToWorldX(hoverCell.gx) + ((size.w - 1) * CELL_SIZE) / 2,
      wz: gridToWorldZ(hoverCell.gz) + ((size.d - 1) * CELL_SIZE) / 2,
      w: size.w * CELL_SIZE * 0.9,
      d: size.d * CELL_SIZE * 0.9,
    };
  }, [activeTool, hoverCell, buildKind, buildRotation]);

  return (
    <group>
      {buildings.map((b) => (
        <SingleBuildingMesh
          key={b.id}
          building={b}
          cutaway={cutawayEnabled}
          selected={selectedBuildingId === b.id}
        />
      ))}

      {/* Translucent Build Ghost Outline */}
      {previewPos && (
        <mesh position={[previewPos.wx, 1.1, previewPos.wz]}>
          <boxGeometry args={[previewPos.w, 2.0, previewPos.d]} />
          <meshStandardMaterial color="#ff9f43" transparent opacity={0.32} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};

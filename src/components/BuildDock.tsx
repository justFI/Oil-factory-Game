import React, { useMemo, useState } from 'react';
import {
  Anchor,
  Cable,
  Cylinder,
  Factory,
  Flame,
  Gauge,
  Hammer,
  MousePointer,
  Radar,
  RotateCw,
  Ship,
  Trash2,
  Truck,
  Waves,
  Zap,
} from 'lucide-react';
import { t } from '../i18n/strings';
import { BUILDABLE_KINDS, BUILDING_CATALOG, FLUID_META } from '../sim/catalog';
import {
  checkPortCompatibility,
  computePipeMetrics,
  getCompatibleTargets,
  routePipePath,
} from '../sim/pipeRouter';
import { BuildingKind } from '../sim/types';
import { useGameStore } from '../store/useGameStore';

type DockCategory = 'all' | 'extraction' | 'refining' | 'logistics';

const ICONS: Record<BuildingKind, React.ReactNode> = {
  pumpjack: <Hammer size={15} />,
  fracking_rig: <Waves size={15} />,
  offshore_rig: <Anchor size={15} />,
  storage_tank: <Cylinder size={15} />,
  booster_pump: <Gauge size={15} />,
  distillation_tower: <Factory size={15} />,
  cat_cracker: <Zap size={15} />,
  desulfurizer: <Waves size={15} />,
  flare_stack: <Flame size={15} />,
  loading_bay: <Truck size={15} />,
  export_terminal: <Ship size={15} />,
  gas_station: <Truck size={15} />,
};

export const BuildDock: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const activeTool = useGameStore((s) => s.activeTool);
  const buildKind = useGameStore((s) => s.buildKind);
  const buildRotation = useGameStore((s) => s.buildRotation);
  const pendingPipeOrigin = useGameStore((s) => s.pendingPipeOrigin);
  const hoveredPort = useGameStore((s) => s.hoveredPort);
  const toastMessage = useGameStore((s) => s.toastMessage);
  const structureVersion = useGameStore((s) => s.structureVersion);

  const setTool = useGameStore((s) => s.setTool);
  const rotateBuild = useGameStore((s) => s.rotateBuild);

  const [category, setCategory] = useState<DockCategory>('all');
  const [hoveredKind, setHoveredKind] = useState<BuildingKind | null>(null);

  const surveyCost = sim.unlockedTechs.includes('seismic_3d') ? 220 : 350;

  // Compute live compatible target info AND hovered pipe cost/hydraulic efficiency
  const pipeOriginStatus = useMemo(() => {
    if (activeTool !== 'pipe' || !pendingPipeOrigin) return null;
    const originB = sim.buildings.find((b) => b.id === pendingPipeOrigin.buildingId);
    if (!originB) return null;
    const entry = BUILDING_CATALOG[originB.kind];
    const port = entry.ports.find((p) => p.id === pendingPipeOrigin.portId);
    if (!port) return null;

    const targets = getCompatibleTargets(
      sim.buildings,
      sim.pipes,
      pendingPipeOrigin.buildingId,
      pendingPipeOrigin.portId
    );
    const fluidKey =
      port.produces ??
      (entry.singleFluidLock ? originB.assignedFluid : undefined) ??
      port.accepts[0];
    const meta = FLUID_META[fluidKey];

    let hoverMetrics: { cost: number; cells: number; cap: number; effPct: number } | null = null;
    if (hoveredPort) {
      const compat = checkPortCompatibility(
        sim.buildings,
        sim.pipes,
        pendingPipeOrigin.buildingId,
        pendingPipeOrigin.portId,
        hoveredPort.buildingId,
        hoveredPort.portId
      );
      if (compat?.compatible && compat.fluid) {
        const fromB = sim.buildings.find((b) => b.id === compat.fromBuildingId);
        const toB = sim.buildings.find((b) => b.id === compat.toBuildingId);
        if (fromB && toB) {
          const path = routePipePath(
            fromB,
            compat.fromPortId,
            toB,
            compat.toPortId,
            sim.buildings,
            sim.pipes
          );
          if (path) {
            const m = computePipeMetrics(path, compat.fluid, fromB, toB, sim.unlockedTechs);
            hoverMetrics = {
              cost: m.buildCost,
              cells: m.lengthCells,
              cap: m.effectiveCapacity,
              effPct: Math.round(m.pressureEfficiency * 100),
            };
          }
        }
      }
    }

    return {
      count: targets.size,
      portLabel: locale === 'zh' ? port.labelZh : port.labelEn,
      buildingName: locale === 'zh' ? entry.shortNameZh : entry.shortNameEn,
      fluidColor: meta.color,
      fluidName: locale === 'zh' ? meta.nameZh : meta.nameEn,
      hoverMetrics,
    };
  }, [activeTool, pendingPipeOrigin, hoveredPort, sim.buildings, sim.pipes, sim.unlockedTechs, locale, structureVersion]);

  const filteredKinds = useMemo(() => {
    if (category === 'all') return BUILDABLE_KINDS;
    return BUILDABLE_KINDS.filter((k) => BUILDING_CATALOG[k].category === category);
  }, [category]);

  const hoveredEntry = hoveredKind ? BUILDING_CATALOG[hoveredKind] : null;

  let statusBanner: React.ReactNode = null;
  if (activeTool === 'pipe') {
    if (pipeOriginStatus) {
      const hm = pipeOriginStatus.hoverMetrics;
      statusBanner = (
        <div className={`toast-pill ${pipeOriginStatus.count > 0 ? 'pipe-active' : 'warn'}`}>
          <span
            className="fluid-dot-inline"
            style={{ background: pipeOriginStatus.fluidColor }}
          />
          <span>
            <strong>
              {pipeOriginStatus.buildingName} · {pipeOriginStatus.portLabel}
            </strong>
            {' — '}
            {hm
              ? `$${hm.cost} · ${hm.cells}格 · ${hm.cap} bbl/s (${hm.effPct}% 压效)`
              : pipeOriginStatus.count > 0
                ? `${pipeOriginStatus.count} ${t(locale, 'pipeCompatibleCount')}`
                : t(locale, 'pipeNoTargets')}
          </span>
        </div>
      );
    } else {
      statusBanner = (
        <div className="toast-pill pipe-idle">
          <Cable size={14} />
          <span>{t(locale, 'pipePickSource')}</span>
        </div>
      );
    }
  } else if (toastMessage) {
    statusBanner = (
      <div className={`toast-pill ${toastMessage.isError ? 'error' : ''}`}>
        <span>
          {t(locale, toastMessage.key)}
          {toastMessage.suffix ?? ''}
        </span>
      </div>
    );
  } else if (activeTool === 'build') {
    statusBanner = (
      <div className="toast-pill subtle">
        <span>{t(locale, 'buildHint')}</span>
      </div>
    );
  } else if (activeTool === 'survey') {
    statusBanner = (
      <div className="toast-pill subtle">
        <span>{t(locale, 'surveyHint')}</span>
      </div>
    );
  } else if (activeTool === 'demolish') {
    statusBanner = (
      <div className="toast-pill subtle">
        <span>{t(locale, 'demolishHint')}</span>
      </div>
    );
  }

  return (
    <div className="bottom-wrap">
      {hoveredEntry && (
        <div className="dock-hover-card">
          <div className="dock-hover-head">
            <strong>{locale === 'zh' ? hoveredEntry.nameZh : hoveredEntry.nameEn}</strong>
            <span className="dock-hover-meta num-mono">
              {hoveredEntry.size.w}×{hoveredEntry.size.d} · ${hoveredEntry.cost.toLocaleString()} · -${hoveredEntry.upkeepPerSec}/s
            </span>
          </div>
          <div className="dock-hover-desc">
            {locale === 'zh' ? hoveredEntry.descriptionZh : hoveredEntry.descriptionEn}
          </div>
        </div>
      )}

      {!hoveredEntry && statusBanner}

      <div className="dock-shell hud-interactive">
        <div className="dock-cat-bar">
          {(
            [
              ['all', 'catAll'],
              ['extraction', 'catExtraction'],
              ['refining', 'catRefining'],
              ['logistics', 'catLogistics'],
            ] as Array<[DockCategory, string]>
          ).map(([cat, key]) => (
            <button
              key={cat}
              className={`dock-cat-btn ${category === cat ? 'active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {t(locale, key)}
            </button>
          ))}
        </div>

        <div className="hud-card build-dock">
          <button
            className={`dock-item tool ${activeTool === 'select' ? 'selected' : ''}`}
            onClick={() => setTool('select')}
            id="tool-select"
            title={`${t(locale, 'toolSelect')} (Esc)`}
          >
            <span className="dock-key">Esc</span>
            <MousePointer size={15} />
            <span className="dock-name">{t(locale, 'toolSelect')}</span>
            <span className="dock-cost">—</span>
          </button>

          <button
            className={`dock-item tool ${activeTool === 'survey' ? 'selected' : ''}`}
            onClick={() => setTool('survey')}
            id="tool-survey"
            title={`${t(locale, 'toolSurvey')} ($${surveyCost}, S)`}
          >
            <span className="dock-key">S</span>
            <Radar size={15} />
            <span className="dock-name">{t(locale, 'toolSurvey')}</span>
            <span className="dock-cost">${surveyCost}</span>
          </button>

          <button
            className={`dock-item tool pipe-tool ${activeTool === 'pipe' ? 'selected' : ''}`}
            onClick={() => setTool('pipe')}
            id="tool-pipe"
            title={`${t(locale, 'toolPipe')} (P)`}
          >
            <span className="dock-key">P</span>
            <Cable size={15} />
            <span className="dock-name">{t(locale, 'toolPipe')}</span>
            <span className="dock-cost">$25/格</span>
          </button>

          <button
            className={`dock-item tool ${activeTool === 'demolish' ? 'selected' : ''}`}
            onClick={() => setTool('demolish')}
            id="tool-demolish"
            title={`${t(locale, 'toolDemolish')} (X)`}
          >
            <span className="dock-key">X</span>
            <Trash2 size={15} />
            <span className="dock-name">{t(locale, 'toolDemolish')}</span>
            <span className="dock-cost">80%</span>
          </button>

          {activeTool === 'build' && (
            <button
              className="dock-item tool rotate-tool"
              onClick={rotateBuild}
              title={`${t(locale, 'rotateHint')} (R)`}
            >
              <span className="dock-key">R</span>
              <RotateCw size={15} />
              <span className="dock-name">{t(locale, 'rotateHint')}</span>
              <span className="dock-cost">{buildRotation * 90}°</span>
            </button>
          )}

          <div className="dock-divider" />

          {filteredKinds.map((kind) => {
            const entry = BUILDING_CATALOG[kind];
            const locked = sim.mode === 'career' && entry.unlockStage > sim.stageUnlockedMax;
            const isSelected = activeTool === 'build' && buildKind === kind;
            return (
              <button
                key={kind}
                id={`build-${kind}`}
                className={`dock-item ${isSelected ? 'selected' : ''}`}
                disabled={locked}
                onMouseEnter={() => setHoveredKind(kind)}
                onMouseLeave={() => setHoveredKind((cur) => (cur === kind ? null : cur))}
                onClick={() => setTool('build', kind)}
              >
                {ICONS[kind]}
                <span className="dock-name">
                  {locale === 'zh' ? entry.shortNameZh : entry.shortNameEn}
                </span>
                <span className="dock-cost">
                  {locked ? `S${entry.unlockStage}` : `$${entry.cost.toLocaleString()}`}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

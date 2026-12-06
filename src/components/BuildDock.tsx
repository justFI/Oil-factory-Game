import React from 'react';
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
  Trash2,
  Truck,
  Waves,
  Zap,
} from 'lucide-react';
import { t } from '../i18n/strings';
import { BUILDABLE_KINDS, BUILDING_CATALOG } from '../sim/catalog';
import { BuildingKind } from '../sim/types';
import { useGameStore } from '../store/useGameStore';

const ICONS: Record<BuildingKind, React.ReactNode> = {
  pumpjack: <Hammer size={16} />,
  fracking_rig: <Waves size={16} />,
  offshore_rig: <Anchor size={16} />,
  storage_tank: <Cylinder size={16} />,
  booster_pump: <Gauge size={16} />,
  distillation_tower: <Factory size={16} />,
  cat_cracker: <Zap size={16} />,
  desulfurizer: <Waves size={16} />,
  flare_stack: <Flame size={16} />,
  loading_bay: <Truck size={16} />,
  gas_station: <Truck size={16} />,
};

export const BuildDock: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const activeTool = useGameStore((s) => s.activeTool);
  const buildKind = useGameStore((s) => s.buildKind);
  const buildRotation = useGameStore((s) => s.buildRotation);
  const pendingPipeOrigin = useGameStore((s) => s.pendingPipeOrigin);
  const toastMessage = useGameStore((s) => s.toastMessage);

  const setTool = useGameStore((s) => s.setTool);
  const rotateBuild = useGameStore((s) => s.rotateBuild);

  const pipeHint =
    activeTool === 'pipe'
      ? pendingPipeOrigin
        ? t(locale, 'pipePickTarget')
        : t(locale, 'pipePickSource')
      : null;

  return (
    <div className="bottom-wrap">
      {(toastMessage || pipeHint) && (
        <div className={`toast-pill ${toastMessage?.isError ? 'error' : ''}`}>
          <span>
            {pipeHint ??
              `${t(locale, toastMessage!.key)}${toastMessage?.suffix ?? ''}`}
          </span>
        </div>
      )}

      <div className="hud-card build-dock hud-interactive">
        {/* Core Tools */}
        <button
          className={`dock-item ${activeTool === 'select' ? 'selected' : ''}`}
          onClick={() => setTool('select')}
          id="tool-select"
        >
          <MousePointer size={16} />
          <span className="dock-name">{t(locale, 'toolSelect')}</span>
          <span className="dock-cost">Esc</span>
        </button>

        <button
          className={`dock-item ${activeTool === 'survey' ? 'selected' : ''}`}
          onClick={() => setTool('survey')}
          id="tool-survey"
        >
          <Radar size={16} />
          <span className="dock-name">{t(locale, 'toolSurvey')}</span>
          <span className="dock-cost">S</span>
        </button>

        <button
          className={`dock-item ${activeTool === 'pipe' ? 'selected' : ''}`}
          onClick={() => setTool('pipe')}
          id="tool-pipe"
        >
          <Cable size={16} />
          <span className="dock-name">{t(locale, 'toolPipe')}</span>
          <span className="dock-cost">P</span>
        </button>

        <button
          className={`dock-item ${activeTool === 'demolish' ? 'selected' : ''}`}
          onClick={() => setTool('demolish')}
          id="tool-demolish"
        >
          <Trash2 size={16} />
          <span className="dock-name">{t(locale, 'toolDemolish')}</span>
          <span className="dock-cost">X</span>
        </button>

        {activeTool === 'build' && (
          <button className="dock-item" onClick={rotateBuild} title={t(locale, 'rotateHint')}>
            <RotateCw size={16} />
            <span className="dock-name">{t(locale, 'rotateHint')}</span>
            <span className="dock-cost">{buildRotation * 90}°</span>
          </button>
        )}

        <div className="dock-divider" />

        {/* Buildable Facilities */}
        {BUILDABLE_KINDS.map((kind) => {
          const entry = BUILDING_CATALOG[kind];
          const locked = sim.mode === 'career' && entry.unlockStage > sim.stageUnlockedMax;
          const isSelected = activeTool === 'build' && buildKind === kind;
          return (
            <button
              key={kind}
              id={`build-${kind}`}
              className={`dock-item ${isSelected ? 'selected' : ''}`}
              disabled={locked}
              title={`${locale === 'zh' ? entry.nameZh : entry.nameEn} — ${
                locale === 'zh' ? entry.descriptionZh : entry.descriptionEn
              }`}
              onClick={() => setTool('build', kind)}
            >
              {ICONS[kind]}
              <span className="dock-name">
                {locale === 'zh' ? entry.nameZh.split('（')[0] : entry.nameEn}
              </span>
              <span className="dock-cost">
                {locked ? `S${entry.unlockStage}` : `$${entry.cost.toLocaleString()}`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

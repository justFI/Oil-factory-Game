import React from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Cable,
  Crosshair,
  Droplets,
  Flame,
  Gauge,
  Sliders,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { t } from '../i18n/strings';
import {
  BUILDING_CATALOG,
  BUILDING_SPECS,
  CELL_SIZE,
  CRUDE_GRADE_META,
  FLUID_META,
  getSpecsForKind,
} from '../sim/catalog';
import { computeCduYields, computeFccYields, getBuildingModifiers } from '../sim/engine';
import { CduMode, FccMode, FluidType, SplitMode, ValveMode, WellThrottle } from '../sim/types';
import { getRotatedSize, gridToWorldX, gridToWorldZ } from '../sim/worldGen';
import { useGameStore } from '../store/useGameStore';

export const InspectorPanel: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const selectedBuildingId = useGameStore((s) => s.selectedBuildingId);
  useGameStore((s) => s.tickCount);

  const selectBuilding = useGameStore((s) => s.selectBuilding);
  const focusCameraOn = useGameStore((s) => s.focusCameraOn);
  const startPipeFromPort = useGameStore((s) => s.startPipeFromPort);
  const tryUpgradeSelected = useGameStore((s) => s.tryUpgradeSelected);
  const trySetBuildingControl = useGameStore((s) => s.trySetBuildingControl);
  const tryPurgeSelected = useGameStore((s) => s.tryPurgeSelected);
  const tryDemolishBuilding = useGameStore((s) => s.tryDemolishBuilding);
  const tryRemovePipe = useGameStore((s) => s.tryRemovePipe);

  const building = sim.buildings.find((b) => b.id === selectedBuildingId);
  if (!building) return null;

  const entry = BUILDING_CATALOG[building.kind];
  const mods = getBuildingModifiers(building, sim);
  const cap = entry.tankCapacity * mods.capMult;
  const size = getRotatedSize(building.kind, building.rotation);
  const wx = gridToWorldX(building.gx) + ((size.w - 1) * CELL_SIZE) / 2;
  const wz = gridToWorldZ(building.gz) + ((size.d - 1) * CELL_SIZE) / 2;

  const bufferEntries = Object.entries(building.buffers).filter(
    ([, amt]) => typeof amt === 'number' && amt > 0.05
  ) as Array<[FluidType, number]>;

  const connectedPipes = sim.pipes.filter(
    (p) => p.fromBuildingId === building.id || p.toBuildingId === building.id
  );
  const availableSpecs = getSpecsForKind(building.kind);
  const activeSpec = building.specId ? BUILDING_SPECS[building.specId] : null;
  const linkedRes = building.reservoirId
    ? sim.reservoirs.find((r) => r.id === building.reservoirId)
    : null;

  const canUsePriceTrigger =
    (building.level >= 2 && building.specId === 'tank_smart_valve') ||
    sim.unlockedTechs.includes('automated_trading');

  const cduYields = building.kind === 'distillation_tower' ? computeCduYields(building) : null;
  const fccYields = building.kind === 'cat_cracker' ? computeFccYields(building) : null;
  const isWell =
    building.kind === 'pumpjack' ||
    building.kind === 'fracking_rig' ||
    building.kind === 'offshore_rig';

  return (
    <div className="hud-card inspector-panel hud-interactive" id="inspector-panel">
      <div className="inspector-head">
        <div>
          <div className="inspector-sub">
            {entry.subtitle} · Lv.{building.level}
            {activeSpec ? ` · ${locale === 'zh' ? activeSpec.nameZh : activeSpec.nameEn}` : ''}
          </div>
          <div className="inspector-title">
            {locale === 'zh' ? entry.nameZh : entry.nameEn}
          </div>
        </div>
        <button className="hud-btn" style={{ padding: '4px 6px' }} onClick={() => selectBuilding(null)}>
          <X size={14} />
        </button>
      </div>

      <div style={{ fontSize: 11.5, color: '#4a5568', lineHeight: 1.48 }}>
        {locale === 'zh' ? entry.descriptionZh : entry.descriptionEn}
      </div>

      {building.alertKey && (
        <div className="alert-banner">
          <AlertTriangle size={15} />
          <span>{t(locale, `alert_${building.alertKey}`)}</span>
        </div>
      )}

      {/* Separated, Accurate Live Telemetry */}
      <div>
        <div className="metric-label" style={{ marginBottom: 5 }}>
          {t(locale, 'liveTelemetry')}
        </div>
        <div className="telemetry-grid">
          <div className="telemetry-cell">
            <div className="metric-label">{t(locale, 'efficiency')}</div>
            <div className="metric-value num-mono">{Math.round(building.efficiency * 100)}%</div>
          </div>
          <div className="telemetry-cell">
            <div className="metric-label">{t(locale, 'processRate')}</div>
            <div className="metric-value num-mono">{building.processingRate.toFixed(1)} bbl/s</div>
          </div>
          <div className="telemetry-cell">
            <div className="metric-label">{t(locale, 'inRate')}</div>
            <div className="metric-value num-mono">{building.lastInputRate.toFixed(1)} bbl/s</div>
          </div>
          <div className="telemetry-cell">
            <div className="metric-label">{t(locale, 'outRate')}</div>
            <div className="metric-value num-mono">{building.lastOutputRate.toFixed(1)} bbl/s</div>
          </div>
        </div>
      </div>

      {/* Linked Reservoir Status & Well Throttle Control */}
      {isWell && (
        <div className="control-box">
          <div className="control-title">
            <Gauge size={12} /> {t(locale, 'throttleLabel')}
          </div>
          <div className="seg-row">
            {(
              [
                ['eco', 'throttleEco'],
                ['normal', 'throttleNormal'],
                ['overdrive', 'throttleOverdrive'],
              ] as Array<[WellThrottle, string]>
            ).map(([mode, key]) => (
              <button
                key={mode}
                className={`seg-btn ${(building.throttle ?? 'normal') === mode ? 'active' : ''}`}
                onClick={() => trySetBuildingControl(building.id, { throttle: mode })}
              >
                {t(locale, key)}
              </button>
            ))}
          </div>
          {linkedRes && (
            <div style={{ marginTop: 7 }}>
              <div className="buffer-meta">
                <span>
                  {locale === 'zh'
                    ? CRUDE_GRADE_META[linkedRes.grade].nameZh
                    : CRUDE_GRADE_META[linkedRes.grade].nameEn}{' '}
                  · {t(locale, 'sulfurLabel')} {Math.round(linkedRes.sulfur * 100)}%
                </span>
                <span className="num-mono">
                  P: {Math.round(linkedRes.pressure * 100)}% · {Math.round(linkedRes.remaining)} bbl
                </span>
              </div>
              <div className="buffer-track">
                <div
                  className="buffer-fill"
                  style={{
                    width: `${Math.round(linkedRes.pressure * 100)}%`,
                    background: linkedRes.pressure < 0.42 ? '#dc2626' : '#f59e0b',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* CDU Active Furnace Temperature Cutpoint & Live Blended Yields */}
      {building.kind === 'distillation_tower' && cduYields && (
        <div className="control-box">
          <div className="control-title">
            <Flame size={12} /> {t(locale, 'cduTempLabel')}
          </div>
          <div className="seg-row">
            {(
              [
                ['heavy', 'cduHeavy'],
                ['balanced', 'cduBalanced'],
                ['light', 'cduLight'],
              ] as Array<[CduMode, string]>
            ).map(([mode, key]) => (
              <button
                key={mode}
                className={`seg-btn ${(building.cduMode ?? 'balanced') === mode ? 'active' : ''}`}
                onClick={() => trySetBuildingControl(building.id, { cduMode: mode })}
              >
                {t(locale, key)}
              </button>
            ))}
          </div>
          <div className="yield-chips num-mono">
            <span>LPG {Math.round(cduYields.lpg * 100)}%</span>
            <span>Gas {Math.round(cduYields.gasoline * 100)}%</span>
            <span>Dsl {Math.round(cduYields.diesel * 100)}%</span>
            <span>Hvy {Math.round(cduYields.heavy_oil * 100)}%</span>
          </div>
          {building.crudeBlend && (
            <div className="blend-line">
              <span>
                {t(locale, 'crudeBlendLabel')}: 轻{Math.round(building.crudeBlend.light * 100)}% / 中
                {Math.round(building.crudeBlend.medium * 100)}% / 重
                {Math.round(building.crudeBlend.heavy * 100)}% · {t(locale, 'sulfurLabel')}{' '}
                {Math.round((building.sulfurLevel ?? 0.45) * 100)}%
              </span>
            </div>
          )}
        </div>
      )}

      {/* FCC Catalyst Mode Toggle */}
      {building.kind === 'cat_cracker' && fccYields && (
        <div className="control-box">
          <div className="control-title">
            <Sliders size={12} /> {t(locale, 'fccModeLabel')}
          </div>
          <div className="seg-row">
            {(
              [
                ['gasoline', 'fccGas'],
                ['diesel', 'fccDiesel'],
              ] as Array<[FccMode, string]>
            ).map(([mode, key]) => (
              <button
                key={mode}
                className={`seg-btn ${(building.fccMode ?? 'gasoline') === mode ? 'active' : ''}`}
                onClick={() => trySetBuildingControl(building.id, { fccMode: mode })}
              >
                {t(locale, key)}
              </button>
            ))}
          </div>
          <div className="yield-chips num-mono">
            <span>Gas {Math.round(fccYields.gasoline * 100)}%</span>
            <span>Dsl {Math.round(fccYields.diesel * 100)}%</span>
            <span>LPG {Math.round(fccYields.lpg * 100)}%</span>
          </div>
        </div>
      )}

      {/* Storage Tank Valve, Split Priority & Purge Controls */}
      {building.kind === 'storage_tank' && (
        <div className="control-box">
          <div className="control-title">
            <Sliders size={12} /> {t(locale, 'valveLabel')}
          </div>
          <div className="seg-row">
            {(
              [
                ['open', 'valveOpen'],
                ['hold', 'valveHold'],
                ['overflow', 'valveOverflow'],
                ['price_trigger', 'valvePrice'],
              ] as Array<[ValveMode, string]>
            ).map(([mode, key]) => (
              <button
                key={mode}
                className={`seg-btn ${(building.valveMode ?? 'open') === mode ? 'active' : ''}`}
                disabled={mode === 'price_trigger' && !canUsePriceTrigger}
                onClick={() => trySetBuildingControl(building.id, { valveMode: mode })}
              >
                {t(locale, key)}
              </button>
            ))}
          </div>

          <div className="control-title" style={{ marginTop: 8 }}>
            <Droplets size={12} /> {t(locale, 'splitLabel')}
          </div>
          <div className="seg-row">
            {(
              [
                ['even', 'splitEven'],
                ['prefer_a', 'splitA'],
                ['prefer_b', 'splitB'],
              ] as Array<[SplitMode, string]>
            ).map(([mode, key]) => (
              <button
                key={mode}
                className={`seg-btn ${(building.splitMode ?? 'even') === mode ? 'active' : ''}`}
                onClick={() => trySetBuildingControl(building.id, { splitMode: mode })}
              >
                {t(locale, key)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Purge Button for Single-Fluid Tanks / Boosters (Kills Deadlock Bug!) */}
      {entry.singleFluidLock && (building.assignedFluid || bufferEntries.length > 0) && (
        <button className="hud-btn" style={{ justifyContent: 'center' }} onClick={tryPurgeSelected}>
          <Droplets size={13} />
          <span>{t(locale, 'purgeBtn')}</span>
        </button>
      )}

      {/* Interactive Pipeline Ports */}
      {entry.ports.length > 0 && (
        <div>
          <div className="metric-label" style={{ marginBottom: 5 }}>
            {t(locale, 'portsTitle')}
          </div>
          <div className="port-list">
            {entry.ports.map((port) => {
              const connectedCount = sim.pipes.filter(
                (p) =>
                  (p.fromBuildingId === building.id && p.fromPortId === port.id) ||
                  (p.toBuildingId === building.id && p.toPortId === port.id)
              ).length;
              const fluidKey =
                port.produces ??
                (entry.singleFluidLock ? building.assignedFluid : undefined) ??
                port.accepts[0];
              const meta = FLUID_META[fluidKey];

              return (
                <div key={port.id} className="port-row">
                  <div className="port-row-info">
                    <span className={`port-dir-pill ${port.direction}`}>
                      {port.direction === 'out' ? 'OUT' : 'IN'}
                    </span>
                    <span className="fluid-dot-inline" style={{ background: meta.color }} />
                    <span className="port-row-label">
                      {locale === 'zh' ? port.labelZh : port.labelEn}
                    </span>
                    {connectedCount > 0 && (
                      <span className="port-linked-badge num-mono">
                        {connectedCount} {t(locale, 'portConnected')}
                      </span>
                    )}
                  </div>
                  <button
                    className="port-connect-btn"
                    onClick={() => startPipeFromPort(building.id, port.id, port.direction)}
                  >
                    <Cable size={11} />
                    <span>{t(locale, 'portConnectBtn')}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Connected Pipe Hydraulic Diagnostics & Quick Disconnect */}
      {connectedPipes.length > 0 && (
        <div>
          <div className="metric-label" style={{ marginBottom: 5 }}>
            {t(locale, 'connectedPipesTitle')}
          </div>
          <div className="port-list">
            {connectedPipes.map((p) => {
              const meta = FLUID_META[p.fluid];
              const effPct = Math.round((p.pressureEfficiency ?? 1) * 100);
              const lowPress = effPct < 80;
              return (
                <div key={p.id} className="port-row">
                  <div className="port-row-info">
                    <span className="fluid-dot-inline" style={{ background: meta.color }} />
                    <span className="num-mono" style={{ fontWeight: 700 }}>
                      {p.flowRate.toFixed(1)}/{p.effectiveCapacity.toFixed(1)} bbl/s
                    </span>
                    <span
                      className="num-mono"
                      style={{
                        fontSize: 10,
                        color: lowPress ? '#dc2626' : '#059669',
                        fontWeight: 700,
                      }}
                    >
                      ({p.lengthCells}格 · {effPct}%)
                    </span>
                  </div>
                  <button
                    className="pipe-unlink-btn"
                    onClick={() => tryRemovePipe(p.id)}
                    title="Disconnect"
                  >
                    <Unlink size={11} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Buffers */}
      {bufferEntries.length > 0 && (
        <div>
          <div className="metric-label" style={{ marginBottom: 5 }}>
            {t(locale, 'buffers')}
          </div>
          {bufferEntries.map(([fluid, amt]) => {
            const meta = FLUID_META[fluid];
            const effCap =
              building.kind === 'loading_bay' || building.kind === 'export_terminal'
                ? cap * 0.65
                : building.kind === 'gas_station'
                  ? cap * 0.48
                  : cap;
            const pct = Math.min(100, (amt / effCap) * 100);
            return (
              <div key={fluid} className="buffer-row">
                <div className="buffer-meta">
                  <span>{locale === 'zh' ? meta.nameZh : meta.nameEn}</span>
                  <span className="num-mono">
                    {amt.toFixed(1)} / {Math.round(effCap)} bbl
                  </span>
                </div>
                <div className="buffer-track">
                  <div
                    className="buffer-fill"
                    style={{ width: `${pct}%`, background: meta.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lv.2 Two-Choice Specialization Cards */}
      {building.level < 2 && availableSpecs.length > 0 && (
        <div className="spec-upgrade-box">
          <div className="metric-label" style={{ marginBottom: 6 }}>
            <ArrowUpCircle size={11} style={{ display: 'inline', marginRight: 4 }} />
            {t(locale, 'upgradeSpecTitle')} (${entry.upgradeCost.toLocaleString()})
          </div>
          <div className="spec-grid">
            {availableSpecs.map((spec) => (
              <button
                key={spec.id}
                className="spec-card"
                disabled={!sim.infiniteCash && sim.cash < entry.upgradeCost}
                onClick={() => tryUpgradeSelected(spec.id)}
              >
                <div className="spec-name">{locale === 'zh' ? spec.nameZh : spec.nameEn}</div>
                <div className="spec-desc">{locale === 'zh' ? spec.summaryZh : spec.summaryEn}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Educational Cutaway Box */}
      <div className="how-it-works-box">
        <h4>{t(locale, 'howItWorksTitle')}</h4>
        {(locale === 'zh' ? entry.howItWorksZh : entry.howItWorksEn).map((para, i) => (
          <p key={i}>{para}</p>
        ))}
      </div>

      <div className="inspector-actions">
        <button className="hud-btn" onClick={() => focusCameraOn(wx, 0, wz)}>
          <Crosshair size={13} />
          <span>{t(locale, 'focusCam')}</span>
        </button>

        {entry.deletable && (
          <button className="hud-btn btn-danger" onClick={() => tryDemolishBuilding(building.id)}>
            <Trash2 size={13} />
            <span>{t(locale, 'demolishBtn')}</span>
          </button>
        )}
      </div>
    </div>
  );
};

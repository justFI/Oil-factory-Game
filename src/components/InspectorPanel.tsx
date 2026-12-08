import React from 'react';
import { AlertTriangle, ArrowUpCircle, Cable, Crosshair, Trash2, X } from 'lucide-react';
import { t } from '../i18n/strings';
import { BUILDING_CATALOG, CELL_SIZE, FLUID_META } from '../sim/catalog';
import { FluidType } from '../sim/types';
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
  const tryDemolishBuilding = useGameStore((s) => s.tryDemolishBuilding);

  const building = sim.buildings.find((b) => b.id === selectedBuildingId);
  if (!building) return null;

  const entry = BUILDING_CATALOG[building.kind];
  const cap = entry.tankCapacity * (building.level === 2 ? 1.55 : 1);
  const size = getRotatedSize(building.kind, building.rotation);
  const wx = gridToWorldX(building.gx) + ((size.w - 1) * CELL_SIZE) / 2;
  const wz = gridToWorldZ(building.gz) + ((size.d - 1) * CELL_SIZE) / 2;

  const bufferEntries = Object.entries(building.buffers).filter(
    ([, amt]) => typeof amt === 'number' && amt > 0.05
  ) as Array<[FluidType, number]>;

  return (
    <div className="hud-card inspector-panel hud-interactive" id="inspector-panel">
      <div className="inspector-head">
        <div>
          <div className="inspector-sub">
            {entry.subtitle} · Lv.{building.level}
          </div>
          <div className="inspector-title">
            {locale === 'zh' ? entry.nameZh : entry.nameEn}
          </div>
        </div>
        <button className="hud-btn" style={{ padding: '4px 6px' }} onClick={() => selectBuilding(null)}>
          <X size={14} />
        </button>
      </div>

      <div style={{ fontSize: 12, color: '#4a5568', lineHeight: 1.5 }}>
        {locale === 'zh' ? entry.descriptionZh : entry.descriptionEn}
      </div>

      {building.alertKey && (
        <div className="alert-banner">
          <AlertTriangle size={15} />
          <span>{t(locale, `alert_${building.alertKey}`)}</span>
        </div>
      )}

      <div>
        <div className="metric-label" style={{ marginBottom: 6 }}>
          {t(locale, 'liveTelemetry')}
        </div>
        <div className="telemetry-grid">
          <div className="telemetry-cell">
            <div className="metric-label">{t(locale, 'efficiency')}</div>
            <div className="metric-value num-mono">{Math.round(building.efficiency * 100)}%</div>
          </div>
          <div className="telemetry-cell">
            <div className="metric-label">{t(locale, 'totalProcessed')}</div>
            <div className="metric-value num-mono">{Math.round(building.totalProcessed)} bbl</div>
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

      {/* Interactive Pipeline Ports with One-Click Smart Pipe Launch */}
      {entry.ports.length > 0 && (
        <div>
          <div className="metric-label" style={{ marginBottom: 6 }}>
            {t(locale, 'portsTitle')}
          </div>
          <div className="port-list">
            {entry.ports.map((port) => {
              const connectedCount = sim.pipes.filter(
                (p) =>
                  (p.fromBuildingId === building.id && p.fromPortId === port.id) ||
                  (p.toBuildingId === building.id && p.toPortId === port.id)
              ).length;
              const fluidKey = port.produces ?? building.assignedFluid ?? port.accepts[0];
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

      {bufferEntries.length > 0 && (
        <div>
          <div className="metric-label" style={{ marginBottom: 6 }}>
            {t(locale, 'buffers')}
          </div>
          {bufferEntries.map(([fluid, amt]) => {
            const meta = FLUID_META[fluid];
            const pct = Math.min(100, (amt / cap) * 100);
            return (
              <div key={fluid} className="buffer-row">
                <div className="buffer-meta">
                  <span>{locale === 'zh' ? meta.nameZh : meta.nameEn}</span>
                  <span className="num-mono">
                    {amt.toFixed(1)} / {Math.round(cap)} bbl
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

      {/* Exploded Works Educational How-It-Works Box */}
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

        {building.level < 2 && (
          <button className="hud-btn active-blue" onClick={tryUpgradeSelected}>
            <ArrowUpCircle size={13} />
            <span>
              {t(locale, 'upgradeBtn')} (${entry.upgradeCost.toLocaleString()})
            </span>
          </button>
        )}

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

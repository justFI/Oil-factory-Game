import React from 'react';
import { Activity, X } from 'lucide-react';
import { t } from '../i18n/strings';
import { useGameStore } from '../store/useGameStore';

export const FrameBudgetOverlay: React.FC = () => {
  const perfHudOpen = useGameStore((s) => s.perfHudOpen);
  const perf = useGameStore((s) => s.perfMetrics);
  const locale = useGameStore((s) => s.locale);
  const togglePerfHud = useGameStore((s) => s.togglePerfHud);

  if (!perfHudOpen) return null;

  const budgetMs = 16.67;
  const simPct = Math.min(100, (perf.simMs / budgetMs) * 100);
  const animPct = Math.min(100 - simPct, (perf.animMs / budgetMs) * 100);
  const renderPct = Math.min(100 - simPct - animPct, (perf.renderMs / budgetMs) * 100);
  const overBudget = perf.totalMs > budgetMs;

  return (
    <div className="perf-hud-card hud-interactive" id="frame-budget-overlay">
      <div className="perf-hud-head">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Activity size={12} color={overBudget ? '#f87171' : '#34d399'} />
          <strong>{t(locale, 'perfTitle')} (F3)</strong>
        </span>
        <span className="num-mono" style={{ color: overBudget ? '#f87171' : '#34d399', fontWeight: 800 }}>
          {perf.fps} FPS · {perf.totalMs.toFixed(1)} / 16.7ms
        </span>
        <button className="perf-close-btn" onClick={togglePerfHud}>
          <X size={11} />
        </button>
      </div>

      {/* #34 16.67ms Frame Budget Stacked Bar */}
      <div className="perf-budget-track">
        <div className="perf-seg sim" style={{ width: `${simPct}%` }} title={`Sim: ${perf.simMs}ms`} />
        <div className="perf-seg anim" style={{ width: `${animPct}%` }} title={`Anim: ${perf.animMs}ms`} />
        <div className="perf-seg render" style={{ width: `${renderPct}%` }} title={`Render: ${perf.renderMs}ms`} />
      </div>

      <div className="perf-stats-grid num-mono">
        <span>Sim: {perf.simMs.toFixed(2)}ms</span>
        <span>Anim: {perf.animMs.toFixed(2)}ms</span>
        <span>Render: {perf.renderMs.toFixed(2)}ms</span>
        <span>Draw Calls: {perf.drawCalls}</span>
        <span>Tris: {perf.triangles.toLocaleString()}</span>
        <span>Particles: {perf.particlesActive}/256</span>
        <span>Frustum Culled: {perf.culledBuildings}</span>
      </div>
    </div>
  );
};

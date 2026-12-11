import React from 'react';
import { Award, Compass, Play } from 'lucide-react';
import { t } from '../i18n/strings';
import { SCENARIO_CATALOG } from '../sim/catalog';
import { useGameStore } from '../store/useGameStore';

export const VictoryModal: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const dismissVictoryModal = useGameStore((s) => s.dismissVictoryModal);
  const openTitleModal = useGameStore((s) => s.openTitleModal);
  useGameStore((s) => s.tickCount);

  const res = sim.campaignResult;
  if (!res || res.dismissed) return null;

  const scenario = SCENARIO_CATALOG[res.scenarioId];
  const mins = Math.floor(res.completionSec / 60);
  const secs = res.completionSec % 60;

  return (
    <div className="modal-backdrop">
      <div className="modal-card victory-card">
        <div className="modal-badge">
          <Award size={14} />
          <span>{t(locale, 'victorySubtitle')}</span>
        </div>
        <div className="victory-header">
          <div>
            <h1>{t(locale, 'victoryTitle')}</h1>
            <p className="lead" style={{ marginBottom: 0 }}>
              {locale === 'zh' ? scenario.nameZh : scenario.nameEn} ·{' '}
              {locale === 'zh' ? scenario.taglineZh : scenario.taglineEn}
            </p>
          </div>
          <div className={`grade-stamp grade-${res.grade}`}>{res.grade}</div>
        </div>

        <div className="victory-metrics">
          <div className="telemetry-cell">
            <div className="metric-label">Score</div>
            <div className="metric-value num-mono">{res.score} / 100</div>
          </div>
          <div className="telemetry-cell">
            <div className="metric-label">Time</div>
            <div className="metric-value num-mono">
              {mins}m {secs}s
            </div>
          </div>
          <div className="telemetry-cell">
            <div className="metric-label">{t(locale, 'ecoScoreLabel')}</div>
            <div className="metric-value num-mono">{res.finalEcoScore} / 100</div>
          </div>
          <div className="telemetry-cell">
            <div className="metric-label">{t(locale, 'contractsTabTitle')}</div>
            <div className="metric-value num-mono">{res.contractsCompleted}</div>
          </div>
          <div className="telemetry-cell">
            <div className="metric-label">Revenue</div>
            <div className="metric-value num-mono">${res.totalRevenue.toLocaleString()}</div>
          </div>
          <div className="telemetry-cell">
            <div className="metric-label">Carbon Tax</div>
            <div className="metric-value num-mono">${res.totalCarbonTax.toLocaleString()}</div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
          <button className="hud-btn" onClick={dismissVictoryModal}>
            <Play size={14} />
            <span>{t(locale, 'victoryContinue')}</span>
          </button>
          <button
            className="hud-btn active"
            onClick={() => {
              dismissVictoryModal();
              openTitleModal();
            }}
          >
            <Compass size={14} />
            <span>{t(locale, 'victoryNext')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

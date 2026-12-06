import React from 'react';
import { X } from 'lucide-react';
import { t } from '../i18n/strings';
import { FLUID_META } from '../sim/catalog';
import { useGameStore } from '../store/useGameStore';

export const MarketDrawer: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const marketDrawerOpen = useGameStore((s) => s.marketDrawerOpen);
  const toggleMarketDrawer = useGameStore((s) => s.toggleMarketDrawer);
  useGameStore((s) => s.tickCount);

  if (!marketDrawerOpen) return null;

  const history = sim.priceHistory;
  const maxVal = 160;
  const w = 330;
  const h = 95;

  const toPoints = (key: 'gasoline' | 'premium_gasoline' | 'diesel' | 'lpg') =>
    history
      .map((pt, idx) => {
        const x = history.length > 1 ? (idx / (history.length - 1)) * w : w / 2;
        const y = h - Math.min(h - 6, Math.max(6, (pt[key] / maxVal) * h));
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="hud-card market-drawer hud-interactive" id="market-drawer">
      <div className="panel-header">
        <div className="panel-title">{t(locale, 'marketTitle')}</div>
        <button className="hud-btn" style={{ padding: '2px 6px' }} onClick={toggleMarketDrawer}>
          <X size={13} />
        </button>
      </div>

      {sim.activeEvent && (
        <div
          style={{
            background: 'rgba(255, 107, 0, 0.12)',
            borderLeft: '3px solid #ff6b00',
            padding: '7px 9px',
            borderRadius: 6,
            fontSize: 12,
            fontWeight: 600,
            marginBottom: 10,
          }}
        >
          {locale === 'zh' ? sim.activeEvent.titleZh : sim.activeEvent.titleEn} (
          {Math.ceil(sim.activeEvent.remainingSec)}s)
        </div>
      )}

      <div className="price-grid">
        {(['premium_gasoline', 'gasoline', 'diesel', 'lpg'] as const).map((k) => {
          const meta = FLUID_META[k];
          return (
            <div key={k} className="price-chip">
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: meta.color,
                  }}
                />
                <span>{locale === 'zh' ? meta.nameZh : meta.nameEn}</span>
              </span>
              <span className="num-mono">${sim.prices[k]}/bbl</span>
            </div>
          );
        })}
      </div>

      <svg
        width="100%"
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        style={{ background: '#f8fafc', borderRadius: 8, border: '1px solid rgba(0,0,0,0.08)' }}
      >
        <polyline fill="none" stroke="#ffd84d" strokeWidth="2.2" points={toPoints('premium_gasoline')} />
        <polyline fill="none" stroke="#ffb81c" strokeWidth="2" points={toPoints('gasoline')} />
        <polyline fill="none" stroke="#e87a24" strokeWidth="2" points={toPoints('diesel')} />
        <polyline fill="none" stroke="#5bc8ff" strokeWidth="1.8" points={toPoints('lpg')} />
      </svg>

      <div style={{ marginTop: 12 }}>
        <div className="metric-label">{t(locale, 'marketBreakdown')}</div>
        <div className="cost-bar">
          <div style={{ width: '52%', background: '#1e242d' }} />
          <div style={{ width: '18%', background: '#ff6b00' }} />
          <div style={{ width: '12%', background: '#1d6fd6' }} />
          <div style={{ width: '18%', background: '#16a34a' }} />
        </div>
        <div className="cost-legend">
          <span>■ {t(locale, 'costCrude')}</span>
          <span>■ {t(locale, 'costRefine')}</span>
          <span>■ {t(locale, 'costTransport')}</span>
          <span>■ {t(locale, 'costTaxRetail')}</span>
        </div>
      </div>
    </div>
  );
};

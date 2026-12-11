import React from 'react';
import { Landmark, X } from 'lucide-react';
import { t } from '../i18n/strings';
import { FLUID_META } from '../sim/catalog';
import { useGameStore } from '../store/useGameStore';

export const MarketDrawer: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const marketDrawerOpen = useGameStore((s) => s.marketDrawerOpen);
  const toggleMarketDrawer = useGameStore((s) => s.toggleMarketDrawer);
  const tryTakeLoan = useGameStore((s) => s.tryTakeLoan);
  const tryRepayLoan = useGameStore((s) => s.tryRepayLoan);
  useGameStore((s) => s.tickCount);

  if (!marketDrawerOpen) return null;

  const history = sim.priceHistory;
  const maxVal = 130;
  const w = 340;
  const h = 92;

  const toPoints = (key: 'gasoline' | 'premium_gasoline' | 'diesel' | 'lpg') =>
    history
      .map((pt, idx) => {
        const x = history.length > 1 ? (idx / (history.length - 1)) * w : w / 2;
        const y = h - Math.min(h - 6, Math.max(6, (pt[key] / maxVal) * h));
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const L = sim.ledger;
  const totalRev =
    L.retailRevPerSec + L.contractRevPerSec + L.exportRevPerSec + L.byproductRevPerSec;
  const totalExp =
    L.extractionOpexPerSec +
    L.refiningOpexPerSec +
    L.logisticsOpexPerSec +
    L.carbonTaxPerSec +
    L.loanInterestPerSec;
  const net = totalRev - totalExp;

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
          const cur = sim.prices[k];
          const deltaPct = Math.round(((cur - meta.basePrice) / meta.basePrice) * 100);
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
              <span className="num-mono">
                ${cur}{' '}
                <small style={{ color: deltaPct >= 0 ? '#16a34a' : '#dc2626' }}>
                  ({deltaPct >= 0 ? '+' : ''}
                  {deltaPct}%)
                </small>
              </span>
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

      {/* REAL LIVE P&L FINANCIAL STATEMENT (Replaces static mock chart!) */}
      <div className="pnl-box">
        <div className="pnl-head">
          <span className="metric-label">{t(locale, 'pnlTitle')}</span>
          <span className={`num-mono ${net >= 0 ? 'positive' : 'negative'}`} style={{ fontWeight: 800, fontSize: 12 }}>
            {net >= 0 ? '+' : ''}${net.toFixed(0)}/s
          </span>
        </div>

        <div className="pnl-grid">
          <div className="pnl-col">
            <div className="pnl-row rev">
              <span>{t(locale, 'pnlRevRetail')}</span>
              <span className="num-mono">+${L.retailRevPerSec.toFixed(0)}</span>
            </div>
            <div className="pnl-row rev">
              <span>{t(locale, 'pnlRevContract')}</span>
              <span className="num-mono">+${L.contractRevPerSec.toFixed(0)}</span>
            </div>
            <div className="pnl-row rev">
              <span>{t(locale, 'pnlRevExport')}</span>
              <span className="num-mono">+${L.exportRevPerSec.toFixed(0)}</span>
            </div>
            <div className="pnl-row rev">
              <span>{t(locale, 'pnlRevByproduct')}</span>
              <span className="num-mono">+${L.byproductRevPerSec.toFixed(0)}</span>
            </div>
          </div>

          <div className="pnl-col">
            <div className="pnl-row exp">
              <span>{t(locale, 'pnlExpExtract')}</span>
              <span className="num-mono">-${L.extractionOpexPerSec.toFixed(0)}</span>
            </div>
            <div className="pnl-row exp">
              <span>{t(locale, 'pnlExpRefine')}</span>
              <span className="num-mono">-${L.refiningOpexPerSec.toFixed(0)}</span>
            </div>
            <div className="pnl-row exp">
              <span>{t(locale, 'pnlExpLogistics')}</span>
              <span className="num-mono">-${L.logisticsOpexPerSec.toFixed(0)}</span>
            </div>
            <div className="pnl-row exp">
              <span>{t(locale, 'pnlExpCarbon')}</span>
              <span className="num-mono">-${L.carbonTaxPerSec.toFixed(0)}</span>
            </div>
            {L.loanInterestPerSec > 0.05 && (
              <div className="pnl-row exp">
                <span>{t(locale, 'pnlExpInterest')}</span>
                <span className="num-mono">-${L.loanInterestPerSec.toFixed(1)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Emergency Industrial Credit Line */}
      <div className="loan-box">
        <div className="pnl-head">
          <span className="metric-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Landmark size={11} /> {t(locale, 'loanSectionTitle')}
          </span>
          <span className="num-mono" style={{ fontSize: 11, fontWeight: 700, color: sim.loanBalance > 0 ? '#dc2626' : '#64748b' }}>
            {t(locale, 'loanCurrent')}: ${sim.loanBalance.toLocaleString()}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <button
            className="hud-btn"
            style={{ flex: 1, justifyContent: 'center' }}
            disabled={sim.loanBalance >= 50000}
            onClick={tryTakeLoan}
          >
            {t(locale, 'loanTakeBtn')}
          </button>
          <button
            className="hud-btn active-blue"
            style={{ flex: 1, justifyContent: 'center' }}
            disabled={sim.loanBalance <= 0 || (!sim.infiniteCash && sim.cash < Math.min(10000, sim.loanBalance))}
            onClick={tryRepayLoan}
          >
            {t(locale, 'loanRepayBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};

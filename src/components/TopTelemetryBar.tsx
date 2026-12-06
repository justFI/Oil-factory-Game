import React from 'react';
import {
  Eye,
  EyeOff,
  Globe,
  Home,
  Infinity as InfinityIcon,
  Pause,
  Play,
  RotateCcw,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { t } from '../i18n/strings';
import { useGameStore } from '../store/useGameStore';

export const TopTelemetryBar: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const speed = useGameStore((s) => s.speed);
  const cutawayEnabled = useGameStore((s) => s.cutawayEnabled);
  const strataSliceZ = useGameStore((s) => s.strataSliceZ);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const marketDrawerOpen = useGameStore((s) => s.marketDrawerOpen);
  useGameStore((s) => s.tickCount);

  const setSpeed = useGameStore((s) => s.setSpeed);
  const toggleCutaway = useGameStore((s) => s.toggleCutaway);
  const setStrataSliceZ = useGameStore((s) => s.setStrataSliceZ);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const toggleMarketDrawer = useGameStore((s) => s.toggleMarketDrawer);
  const toggleInfiniteCash = useGameStore((s) => s.toggleInfiniteCash);
  const setLocale = useGameStore((s) => s.setLocale);
  const openTitleModal = useGameStore((s) => s.openTitleModal);
  const resetCamera = useGameStore((s) => s.resetCamera);

  const net = sim.stats.netCashFlowPerSec;

  return (
    <div className="top-bar">
      {/* Left: Brand & Live Economy/Production Telemetry */}
      <div className="hud-card telemetry-group hud-interactive">
        <div className="brand-pill">
          <span className="brand-dot" />
          <span className="brand-name">{t(locale, 'gameTitle')}</span>
        </div>

        <div className="metric-item">
          <span className="metric-label">{t(locale, 'cash')}</span>
          <span className="metric-value num-mono" id="hud-cash">
            {sim.infiniteCash ? '∞' : `$${Math.round(sim.cash).toLocaleString()}`}
          </span>
        </div>

        <div className="metric-item">
          <span className="metric-label">{t(locale, 'netFlow')}</span>
          <span className={`metric-value num-mono ${net >= 0 ? 'positive' : 'negative'}`}>
            {net >= 0 ? '+' : ''}${net.toFixed(0)}/s
          </span>
        </div>

        <div className="metric-item">
          <span className="metric-label">{t(locale, 'crudeRate')}</span>
          <span className="metric-value num-mono">{sim.stats.crudeRatePerSec.toFixed(1)} bbl/s</span>
        </div>

        <div className="metric-item">
          <span className="metric-label">{t(locale, 'refinedRate')}</span>
          <span className="metric-value num-mono">{sim.stats.refinedRatePerSec.toFixed(1)} bbl/s</span>
        </div>

        <div className="metric-item">
          <span className="metric-label">{t(locale, 'stageLabel')}</span>
          <span className="metric-value num-mono">{sim.stage}/4</span>
        </div>
      </div>

      {/* Right: Cutaway, Geological Slider, Speed & Utility Controls */}
      <div className="hud-card controls-group hud-interactive">
        <button
          id="btn-cutaway-toggle"
          className={`hud-btn ${cutawayEnabled ? 'active' : ''}`}
          onClick={toggleCutaway}
        >
          {cutawayEnabled ? <Eye size={14} /> : <EyeOff size={14} />}
          <span>{t(locale, 'cutawayToggle')}</span>
        </button>

        <div className="slice-control">
          <span>{t(locale, 'sliceLabel')}</span>
          <input
            id="slider-strata-slice"
            type="range"
            min={-14}
            max={22.5}
            step={0.5}
            value={strataSliceZ}
            onChange={(e) => setStrataSliceZ(Number(e.target.value))}
          />
        </div>

        <div className="speed-seg">
          <button className={speed === 0 ? 'selected' : ''} onClick={() => setSpeed(0)} title="Pause">
            <Pause size={12} />
          </button>
          <button className={speed === 1 ? 'selected' : ''} onClick={() => setSpeed(1)}>
            <Play size={11} /> 1x
          </button>
          <button className={speed === 2 ? 'selected' : ''} onClick={() => setSpeed(2)}>
            2x
          </button>
          <button className={speed === 4 ? 'selected' : ''} onClick={() => setSpeed(4)}>
            4x
          </button>
        </div>

        <button
          id="btn-market-drawer"
          className={`hud-btn ${marketDrawerOpen ? 'active-blue' : ''}`}
          onClick={toggleMarketDrawer}
        >
          <TrendingUp size={14} />
          <span>{t(locale, 'marketBtn')}</span>
        </button>

        {sim.mode === 'sandbox' && (
          <button
            className={`hud-btn ${sim.infiniteCash ? 'active' : ''}`}
            onClick={toggleInfiniteCash}
          >
            <InfinityIcon size={14} />
            <span>{t(locale, 'infiniteCash')}</span>
          </button>
        )}

        <button className="hud-btn" onClick={resetCamera} title={t(locale, 'resetCam')}>
          <RotateCcw size={14} />
        </button>

        <button className="hud-btn" onClick={toggleSound} title={soundEnabled ? t(locale, 'soundOn') : t(locale, 'soundOff')}>
          {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
        </button>

        <button className="hud-btn" onClick={() => setLocale(locale === 'zh' ? 'en' : 'zh')}>
          <Globe size={14} />
          <span>{locale === 'zh' ? 'EN' : '中'}</span>
        </button>

        <button className="hud-btn" onClick={openTitleModal}>
          <Home size={14} />
          <span>{t(locale, 'menuBtn')}</span>
        </button>
      </div>
    </div>
  );
};

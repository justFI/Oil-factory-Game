import React from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  FlaskConical,
  Globe,
  Home,
  Infinity as InfinityIcon,
  Leaf,
  Pause,
  Play,
  RotateCcw,
  Smile,
  TrendingUp,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { t } from '../i18n/strings';
import { BUILDING_CATALOG } from '../sim/catalog';
import { useGameStore } from '../store/useGameStore';

export const TopTelemetryBar: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const speed = useGameStore((s) => s.speed);
  const cutawayEnabled = useGameStore((s) => s.cutawayEnabled);
  const strataSliceZ = useGameStore((s) => s.strataSliceZ);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const screenShakeEnabled = useGameStore((s) => s.screenShakeEnabled);
  const marketDrawerOpen = useGameStore((s) => s.marketDrawerOpen);
  const techDrawerOpen = useGameStore((s) => s.techDrawerOpen);
  useGameStore((s) => s.tickCount);

  const setSpeed = useGameStore((s) => s.setSpeed);
  const toggleCutaway = useGameStore((s) => s.toggleCutaway);
  const setStrataSliceZ = useGameStore((s) => s.setStrataSliceZ);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const toggleScreenShake = useGameStore((s) => s.toggleScreenShake);
  const toggleMarketDrawer = useGameStore((s) => s.toggleMarketDrawer);
  const toggleTechDrawer = useGameStore((s) => s.toggleTechDrawer);
  const toggleInfiniteCash = useGameStore((s) => s.toggleInfiniteCash);
  const setLocale = useGameStore((s) => s.setLocale);
  const openTitleModal = useGameStore((s) => s.openTitleModal);
  const resetCamera = useGameStore((s) => s.resetCamera);
  const focusBuilding = useGameStore((s) => s.focusBuilding);

  const net = sim.stats.netCashFlowPerSec;
  const eco = Math.round(sim.ecoScore);
  const town = Math.round(sim.townSatisfaction);
  const ecoClass = eco >= 85 ? 'positive' : eco < 50 ? 'negative' : '';
  const townClass = town >= 80 ? 'positive' : town < 45 ? 'negative' : '';

  const alertBuildings = sim.buildings.filter(
    (b) => b.alertKey && b.alertKey !== 'idle' && b.alertKey !== 'valve_held'
  );
  const topAlert = alertBuildings[0];

  return (
    <div className="top-bar-wrap">
      <div className="top-bar">
        {/* Left: Brand & Live Economy/Production Telemetry */}
        <div className="hud-card telemetry-group hud-interactive">
          <div className="brand-pill">
            <span className="brand-dot" />
            <span className="brand-name">{t(locale, 'gameTitle')}</span>
          </div>

          <div className="metric-item">
            <span className="metric-label">{t(locale, 'cash')}</span>
            <span
              className={`metric-value num-mono ${!sim.infiniteCash && sim.cash < 0 ? 'negative' : ''}`}
              id="hud-cash"
            >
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
            <span className="metric-value num-mono">{sim.stats.crudeRatePerSec.toFixed(1)}</span>
          </div>

          <div className="metric-item">
            <span className="metric-label">{t(locale, 'refinedRate')}</span>
            <span className="metric-value num-mono">{sim.stats.refinedRatePerSec.toFixed(1)}</span>
          </div>

          <div className="metric-item" title={eco >= 85 ? '+8% Green Bonus' : undefined}>
            <span className="metric-label" style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <Leaf size={10} /> {t(locale, 'ecoScoreLabel')}
            </span>
            <span className={`metric-value num-mono ${ecoClass}`}>{eco}</span>
          </div>

          <div className="metric-item">
            <span className="metric-label" style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <Smile size={10} /> {t(locale, 'townSatLabel')}
            </span>
            <span className={`metric-value num-mono ${townClass}`}>{town}%</span>
          </div>

          <div className="metric-item">
            <span className="metric-label">{t(locale, 'epLabel')}</span>
            <span className="metric-value num-mono" style={{ color: '#7c3aed' }}>
              {Math.floor(sim.ep)}
            </span>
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

          <button
            id="btn-tech-drawer"
            className={`hud-btn ${techDrawerOpen ? 'active-purple' : ''}`}
            onClick={toggleTechDrawer}
          >
            <FlaskConical size={14} />
            <span>{t(locale, 'techBtn')}</span>
            {sim.ep >= 20 && <span className="ep-dot" />}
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

          <button
            className="hud-btn"
            onClick={toggleSound}
            title={soundEnabled ? t(locale, 'soundOn') : t(locale, 'soundOff')}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>

          <button
            className={`hud-btn ${screenShakeEnabled ? '' : 'muted-btn'}`}
            onClick={toggleScreenShake}
            title={screenShakeEnabled ? t(locale, 'shakeOn') : t(locale, 'shakeOff')}
          >
            <Vibrate size={14} style={{ opacity: screenShakeEnabled ? 1 : 0.4 }} />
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

      {/* Live Event & Clickable Alert Locator Ribbon */}
      {(topAlert || sim.activeEvent) && (
        <div className="top-alert-ribbon">
          {sim.activeEvent && (
            <button className="ribbon-pill event hud-interactive" onClick={toggleMarketDrawer}>
              <TrendingUp size={12} />
              <span>
                {locale === 'zh' ? sim.activeEvent.titleZh : sim.activeEvent.titleEn} (
                {Math.ceil(sim.activeEvent.remainingSec)}s)
              </span>
            </button>
          )}
          {topAlert && (
            <button
              className="ribbon-pill alert hud-interactive"
              onClick={() => focusBuilding(topAlert.id)}
            >
              <AlertTriangle size={12} />
              <span>
                {locale === 'zh'
                  ? BUILDING_CATALOG[topAlert.kind].shortNameZh
                  : BUILDING_CATALOG[topAlert.kind].shortNameEn}
                : {t(locale, `alert_${topAlert.alertKey}`)}
                {alertBuildings.length > 1 ? ` (+${alertBuildings.length - 1})` : ''}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

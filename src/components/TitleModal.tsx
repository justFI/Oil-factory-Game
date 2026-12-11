import React, { useState } from 'react';
import { Compass, Dices, Layers, Play, Sparkles, Star } from 'lucide-react';
import { t } from '../i18n/strings';
import { SCENARIO_CATALOG } from '../sim/catalog';
import { ScenarioId } from '../sim/types';
import { useGameStore } from '../store/useGameStore';

const SCENARIO_ORDER: ScenarioId[] = [
  'texas_pioneer',
  'permian_shale',
  'heavy_harbor',
  'north_sea_crisis',
];

export const TitleModal: React.FC = () => {
  const showTitleModal = useGameStore((s) => s.showTitleModal);
  const hasSavedGame = useGameStore((s) => s.hasSavedGame);
  const locale = useGameStore((s) => s.locale);
  const setLocale = useGameStore((s) => s.setLocale);
  const startMode = useGameStore((s) => s.startMode);
  const startScenario = useGameStore((s) => s.startScenario);
  const resumeSaved = useGameStore((s) => s.resumeSaved);

  const [selectedScenario, setSelectedScenario] = useState<ScenarioId>('texas_pioneer');
  const [seedInput, setSeedInput] = useState<string>(
    String(SCENARIO_CATALOG.texas_pioneer.defaultSeed)
  );

  if (!showTitleModal) return null;

  const parsedSeed = Math.max(1, parseInt(seedInput, 10) || SCENARIO_CATALOG[selectedScenario].defaultSeed);

  const handleSelectScenario = (id: ScenarioId) => {
    setSelectedScenario(id);
    setSeedInput(String(SCENARIO_CATALOG[id].defaultSeed));
  };

  const handleRollSeed = () => {
    setSeedInput(String(Math.floor(100000 + Math.random() * 899999)));
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="modal-badge">
            <Layers size={14} />
            <span>{t(locale, 'gameSubtitle')}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="seed-control">
              <span>{t(locale, 'mapSeedLabel')}:</span>
              <input
                type="text"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
              />
              <button className="hud-btn" style={{ padding: '3px 7px' }} onClick={handleRollSeed}>
                <Dices size={12} />
                <span>{t(locale, 'randomizeSeed')}</span>
              </button>
            </div>
            <button
              className="hud-btn"
              onClick={() => setLocale(locale === 'zh' ? 'en' : 'zh')}
            >
              {locale === 'zh' ? 'EN / 中文' : '中文 / EN'}
            </button>
          </div>
        </div>

        <h1>
          {t(locale, 'gameTitle')} — {t(locale, 'modeTitle')}
        </h1>
        <p className="lead">{t(locale, 'modeDesc')}</p>

        {/* 4 Campaign Basins Selector */}
        <div className="metric-label" style={{ marginBottom: 8 }}>
          {t(locale, 'scenarioSelectTitle')}
        </div>
        <div className="scenario-grid">
          {SCENARIO_ORDER.map((id) => {
            const sc = SCENARIO_CATALOG[id];
            const active = selectedScenario === id;
            return (
              <button
                key={id}
                id={`scenario-${id}`}
                className={`scenario-card ${active ? 'selected' : ''}`}
                onClick={() => handleSelectScenario(id)}
              >
                <div className="scenario-head">
                  <strong>{locale === 'zh' ? sc.nameZh : sc.nameEn}</strong>
                  <span className="diff-stars">
                    {Array.from({ length: sc.difficulty }, (_, i) => (
                      <Star key={i} size={11} fill="#f59e0b" color="#f59e0b" />
                    ))}
                  </span>
                </div>
                <div className="scenario-tagline">
                  {locale === 'zh' ? sc.taglineZh : sc.taglineEn}
                </div>
                <p>{locale === 'zh' ? sc.descZh : sc.descEn}</p>
                <div className="scenario-meta num-mono">
                  <span>${sc.startingCash.toLocaleString()}</span>
                  <span>碳税 {sc.carbonTaxMult}×</span>
                  <span>波动 {sc.marketVolatility}×</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mode-grid" style={{ marginTop: 14 }}>
          <button
            className="mode-card featured"
            onClick={() => startScenario(selectedScenario, parsedSeed)}
            id="btn-mode-career"
          >
            <Compass size={20} color="#ff6b00" />
            <h3>
              {t(locale, 'modeCareer')} ·{' '}
              {locale === 'zh'
                ? SCENARIO_CATALOG[selectedScenario].nameZh
                : SCENARIO_CATALOG[selectedScenario].nameEn}
            </h3>
            <p>{t(locale, 'modeCareerDesc')}</p>
          </button>

          <button
            className="mode-card"
            onClick={() => startMode('showcase')}
            id="btn-mode-showcase"
          >
            <Sparkles size={20} color="#1d6fd6" />
            <h3>{t(locale, 'modeShowcase')}</h3>
            <p>{t(locale, 'modeShowcaseDesc')}</p>
          </button>

          <button
            className="mode-card"
            onClick={() => startMode('sandbox', parsedSeed)}
            id="btn-mode-sandbox"
          >
            <Layers size={20} color="#16a34a" />
            <h3>{t(locale, 'modeSandbox')}</h3>
            <p>{t(locale, 'modeSandboxDesc')}</p>
          </button>
        </div>

        {hasSavedGame && (
          <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
            <button className="hud-btn active-blue" onClick={resumeSaved} id="btn-resume-save">
              <Play size={14} />
              <span>{t(locale, 'continueSave')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

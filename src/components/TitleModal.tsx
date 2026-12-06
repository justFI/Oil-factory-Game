import React from 'react';
import { Compass, Layers, Play, Sparkles } from 'lucide-react';
import { t } from '../i18n/strings';
import { useGameStore } from '../store/useGameStore';

export const TitleModal: React.FC = () => {
  const showTitleModal = useGameStore((s) => s.showTitleModal);
  const hasSavedGame = useGameStore((s) => s.hasSavedGame);
  const locale = useGameStore((s) => s.locale);
  const setLocale = useGameStore((s) => s.setLocale);
  const startMode = useGameStore((s) => s.startMode);
  const resumeSaved = useGameStore((s) => s.resumeSaved);

  if (!showTitleModal) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="modal-badge">
            <Layers size={14} />
            <span>{t(locale, 'gameSubtitle')}</span>
          </div>
          <button
            className="hud-btn"
            onClick={() => setLocale(locale === 'zh' ? 'en' : 'zh')}
          >
            {locale === 'zh' ? 'EN / 中文' : '中文 / EN'}
          </button>
        </div>

        <h1>{t(locale, 'gameTitle')} — {t(locale, 'modeTitle')}</h1>
        <p className="lead">{t(locale, 'modeDesc')}</p>

        <div className="mode-grid">
          <button className="mode-card featured" onClick={() => startMode('showcase')} id="btn-mode-showcase">
            <Sparkles size={22} color="#ff6b00" />
            <h3>{t(locale, 'modeShowcase')}</h3>
            <p>{t(locale, 'modeShowcaseDesc')}</p>
          </button>

          <button className="mode-card" onClick={() => startMode('career')} id="btn-mode-career">
            <Compass size={22} color="#1d6fd6" />
            <h3>{t(locale, 'modeCareer')}</h3>
            <p>{t(locale, 'modeCareerDesc')}</p>
          </button>

          <button className="mode-card" onClick={() => startMode('sandbox')} id="btn-mode-sandbox">
            <Layers size={22} color="#16a34a" />
            <h3>{t(locale, 'modeSandbox')}</h3>
            <p>{t(locale, 'modeSandboxDesc')}</p>
          </button>
        </div>

        {hasSavedGame && (
          <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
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

import React, { useState } from 'react';
import { Award, Check, FlaskConical, Lock, Trophy, X } from 'lucide-react';
import { t } from '../i18n/strings';
import { ACHIEVEMENT_CATALOG, TECH_CATALOG } from '../sim/catalog';
import { TechDef } from '../sim/types';
import { useGameStore } from '../store/useGameStore';

export const TechAndAchievementsDrawer: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const techDrawerOpen = useGameStore((s) => s.techDrawerOpen);
  const toggleTechDrawer = useGameStore((s) => s.toggleTechDrawer);
  const tryUnlockTech = useGameStore((s) => s.tryUnlockTech);
  useGameStore((s) => s.tickCount);

  const [tab, setTab] = useState<'tech' | 'ach'>('tech');

  if (!techDrawerOpen) return null;

  const branches: Array<{ key: TechDef['branch']; labelKey: string }> = [
    { key: 'geology', labelKey: 'branchGeology' },
    { key: 'refining', labelKey: 'branchRefining' },
    { key: 'logistics', labelKey: 'branchLogistics' },
  ];

  const allTechs = Object.values(TECH_CATALOG);
  const allAchievements = Object.values(ACHIEVEMENT_CATALOG);

  return (
    <div className="hud-card tech-drawer hud-interactive" id="tech-drawer">
      <div className="panel-header">
        <div className="panel-tabs">
          <button
            className={`panel-tab ${tab === 'tech' ? 'active' : ''}`}
            onClick={() => setTab('tech')}
          >
            <FlaskConical size={12} />
            <span>
              {t(locale, 'techTab')} ({sim.unlockedTechs.length}/{allTechs.length})
            </span>
          </button>
          <button
            className={`panel-tab ${tab === 'ach' ? 'active' : ''}`}
            onClick={() => setTab('ach')}
          >
            <Trophy size={12} />
            <span>
              {t(locale, 'achTab')} ({sim.unlockedAchievements.length}/{allAchievements.length})
            </span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="ep-pill num-mono">{Math.floor(sim.ep)} EP</span>
          <button className="hud-btn" style={{ padding: '2px 6px' }} onClick={toggleTechDrawer}>
            <X size={13} />
          </button>
        </div>
      </div>

      {tab === 'tech' && (
        <div className="tech-branches">
          {branches.map((br) => (
            <div key={br.key} className="tech-branch-col">
              <div className="metric-label" style={{ marginBottom: 6 }}>
                {t(locale, br.labelKey)}
              </div>
              {allTechs
                .filter((td) => td.branch === br.key)
                .map((td) => {
                  const unlocked = sim.unlockedTechs.includes(td.id);
                  const prereqMet = !td.prereq || sim.unlockedTechs.includes(td.prereq);
                  const canAfford = sim.ep >= td.costEp;
                  return (
                    <div
                      key={td.id}
                      className={`tech-node ${unlocked ? 'unlocked' : !prereqMet ? 'locked' : ''}`}
                    >
                      <div className="tech-node-head">
                        <span className="tech-node-title">
                          {locale === 'zh' ? td.nameZh : td.nameEn}
                        </span>
                        {unlocked ? (
                          <span className="tech-done-pill">
                            <Check size={10} /> {t(locale, 'techUnlockedBadge')}
                          </span>
                        ) : (
                          <span className="tech-cost-pill num-mono">{td.costEp} EP</span>
                        )}
                      </div>
                      <div className="tech-node-desc">
                        {locale === 'zh' ? td.descZh : td.descEn}
                      </div>
                      {!unlocked && (
                        <button
                          className="tech-unlock-btn"
                          disabled={!prereqMet || !canAfford}
                          onClick={() => tryUnlockTech(td.id)}
                        >
                          {!prereqMet ? <Lock size={11} /> : <FlaskConical size={11} />}
                          <span>{t(locale, 'techUnlockBtn')}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          ))}
        </div>
      )}

      {tab === 'ach' && (
        <div className="ach-grid">
          {allAchievements.map((ach) => {
            const done = sim.unlockedAchievements.includes(ach.id);
            return (
              <div key={ach.id} className={`ach-card ${done ? 'done' : ''}`}>
                <div className="ach-icon">
                  <Award size={16} color={done ? '#f59e0b' : '#94a3b8'} />
                </div>
                <div>
                  <div className="ach-title">{locale === 'zh' ? ach.nameZh : ach.nameEn}</div>
                  <div className="ach-desc">{locale === 'zh' ? ach.descZh : ach.descEn}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Cable,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Factory,
  Flag,
  Radar,
  XCircle,
} from 'lucide-react';
import { t } from '../i18n/strings';
import { FLUID_META } from '../sim/catalog';
import { useGameStore } from '../store/useGameStore';

export const MilestoneTracker: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const cutawayEnabled = useGameStore((s) => s.cutawayEnabled);
  useGameStore((s) => s.tickCount);

  const setTool = useGameStore((s) => s.setTool);
  const toggleCutaway = useGameStore((s) => s.toggleCutaway);
  const tryAcceptContract = useGameStore((s) => s.tryAcceptContract);
  const tryCancelContract = useGameStore((s) => s.tryCancelContract);

  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState<'contracts' | 'milestones' | 'guide'>(() =>
    sim.mode === 'career' && sim.pipes.length === 0 ? 'milestones' : 'contracts'
  );

  const stageTasks = sim.milestones.filter((m) => m.stage === sim.stage);
  const allDone = sim.milestones.every((m) => m.completed);

  const discoveredCount = sim.reservoirs.filter((r) => r.discovered).length;
  const hasExtraction = sim.buildings.some(
    (b) => b.kind === 'pumpjack' || b.kind === 'fracking_rig' || b.kind === 'offshore_rig'
  );
  const hasDistiller = sim.buildings.some((b) => b.kind === 'distillation_tower');
  const hasPipe = sim.pipes.length > 0;
  const hasRefinedFlow = sim.stats.totalFuelSold > 1 || sim.stats.refinedRatePerSec > 0.1;

  const guideSteps = [
    {
      id: 'step1',
      done: discoveredCount >= 2,
      title: t(locale, 'guideStep1Title'),
      desc: t(locale, 'guideStep1Desc'),
      actionLabel: t(locale, 'guideBtnSurvey'),
      icon: <Radar size={12} />,
      onAction: () => setTool('survey'),
    },
    {
      id: 'step2',
      done: hasExtraction && hasDistiller,
      title: t(locale, 'guideStep2Title'),
      desc: t(locale, 'guideStep2Desc'),
      actionLabel: t(locale, 'guideBtnBuild'),
      icon: <Factory size={12} />,
      onAction: () => setTool('build', hasExtraction ? 'distillation_tower' : 'pumpjack'),
    },
    {
      id: 'step3',
      done: hasPipe,
      highlight: true,
      title: t(locale, 'guideStep3Title'),
      desc: t(locale, 'guideStep3Desc'),
      actionLabel: t(locale, 'guideBtnPipe'),
      icon: <Cable size={12} />,
      onAction: () => setTool('pipe'),
    },
    {
      id: 'step4',
      done: hasRefinedFlow && cutawayEnabled,
      title: t(locale, 'guideStep4Title'),
      desc: t(locale, 'guideStep4Desc'),
      actionLabel: t(locale, 'guideBtnCutaway'),
      icon: <Eye size={12} />,
      onAction: () => toggleCutaway(),
    },
  ];

  const activeStepId = guideSteps.find((s) => !s.done)?.id ?? null;

  return (
    <div className="hud-card milestones-panel hud-interactive">
      <div className="panel-header">
        <div className="panel-tabs">
          <button
            className={`panel-tab ${tab === 'contracts' ? 'active' : ''}`}
            onClick={() => {
              setTab('contracts');
              setCollapsed(false);
            }}
          >
            <Briefcase size={11} />
            <span>
              {t(locale, 'contractsTabTitle')} ({sim.activeContracts.length}/2)
            </span>
          </button>
          <button
            className={`panel-tab ${tab === 'milestones' ? 'active' : ''}`}
            onClick={() => {
              setTab('milestones');
              setCollapsed(false);
            }}
          >
            <Flag size={11} />
            <span>
              {t(locale, 'milestonesTitle')} {sim.stage}/4
            </span>
          </button>
          <button
            className={`panel-tab ${tab === 'guide' ? 'active' : ''}`}
            onClick={() => {
              setTab('guide');
              setCollapsed(false);
            }}
          >
            <BookOpen size={11} />
            <span>{t(locale, 'guideTabTitle')}</span>
          </button>
        </div>

        <button
          className="hud-btn"
          style={{ padding: '2px 6px' }}
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
        </button>
      </div>

      {/* TAB 1: COMMERCIAL CONTRACTS */}
      {!collapsed && tab === 'contracts' && (
        <div className="contracts-wrap">
          <div className="metric-label" style={{ marginBottom: 4 }}>
            {t(locale, 'contractsActiveTitle')}
          </div>
          {sim.activeContracts.length === 0 ? (
            <div className="contract-empty">{t(locale, 'contractEmpty')}</div>
          ) : (
            sim.activeContracts.map((c) => {
              const meta = FLUID_META[c.fluid];
              const pct = Math.min(100, Math.round((c.deliveredBbl / Math.max(1, c.targetBbl)) * 100));
              const urgent = c.remainingSec < 35;
              return (
                <div key={c.id} className={`contract-card active ${urgent ? 'urgent' : ''}`}>
                  <div className="contract-head">
                    <span className="contract-title">
                      <span className="fluid-dot-inline" style={{ background: meta.color }} />
                      {locale === 'zh' ? c.titleZh : c.titleEn}
                    </span>
                    <span className={`contract-timer num-mono ${urgent ? 'negative' : ''}`}>
                      <Clock size={10} /> {Math.ceil(c.remainingSec)}s
                    </span>
                  </div>
                  <div className="contract-sub">
                    <span>{locale === 'zh' ? c.clientZh : c.clientEn}</span>
                    <span className="num-mono" style={{ color: '#059669', fontWeight: 700 }}>
                      +${c.rewardCash.toLocaleString()} · +{c.rewardEp}EP
                    </span>
                  </div>
                  <div className="task-progress-row">
                    <div className="task-bar">
                      <div
                        className="task-bar-fill"
                        style={{ width: `${pct}%`, background: meta.color }}
                      />
                    </div>
                    <span className="task-progress num-mono">
                      {Math.floor(c.deliveredBbl)}/{c.targetBbl} bbl
                    </span>
                    <button
                      className="contract-cancel-btn"
                      onClick={() => tryCancelContract(c.id)}
                      title={t(locale, 'contractCancelBtn')}
                    >
                      <XCircle size={12} />
                    </button>
                  </div>
                </div>
              );
            })
          )}

          <div className="metric-label" style={{ margin: '8px 0 4px' }}>
            {t(locale, 'contractsOffersTitle')}
          </div>
          <div className="offer-list">
            {sim.contractOffers.map((o) => {
              const meta = FLUID_META[o.fluid];
              const ecoBlocked = Boolean(o.minEcoScore && sim.ecoScore < o.minEcoScore);
              const full = sim.activeContracts.length >= 2;
              return (
                <div key={o.id} className="contract-card offer">
                  <div className="contract-head">
                    <span className="contract-title">
                      <span className="fluid-dot-inline" style={{ background: meta.color }} />
                      {locale === 'zh' ? o.titleZh : o.titleEn}
                    </span>
                    <span className="contract-badge num-mono">
                      {o.targetBbl} bbl · {o.durationSec}s
                    </span>
                  </div>
                  <div className="contract-foot">
                    <div className="contract-rewards num-mono">
                      <span style={{ color: '#15803d', fontWeight: 700 }}>
                        +${o.rewardCash.toLocaleString()}
                      </span>
                      <span style={{ color: '#7c3aed', fontWeight: 700 }}>+{o.rewardEp}EP</span>
                      {o.minEcoScore && (
                        <span className={`eco-req ${ecoBlocked ? 'blocked' : ''}`}>
                          {t(locale, 'contractEcoReq')}
                          {o.minEcoScore}
                        </span>
                      )}
                    </div>
                    <button
                      className="contract-accept-btn"
                      disabled={full || ecoBlocked}
                      onClick={() => tryAcceptContract(o.id)}
                    >
                      {t(locale, 'contractAcceptBtn')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: STAGE MILESTONES */}
      {!collapsed && tab === 'milestones' && (
        <div>
          {allDone ? (
            <div style={{ fontSize: 12, color: '#16a34a', fontWeight: 600 }}>
              {t(locale, 'stageCompleted')}
            </div>
          ) : (
            stageTasks.map((task) => {
              const pct = Math.min(100, Math.round((task.current / Math.max(1, task.target)) * 100));
              return (
                <div key={task.id} className="task-item">
                  <div className={`task-check ${task.completed ? 'done' : ''}`}>
                    {task.completed && <Check size={11} strokeWidth={3} />}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        textDecoration: task.completed ? 'line-through' : 'none',
                        color: task.completed ? '#64748b' : '#141923',
                        fontWeight: 600,
                      }}
                    >
                      {locale === 'zh' ? task.labelZh : task.labelEn}
                    </div>
                    <div className="task-progress-row">
                      <div className="task-bar">
                        <div className="task-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="task-progress num-mono">
                        {task.current} / {task.target}
                      </span>
                    </div>
                    {!task.completed && (
                      <div className="milestone-reward-line num-mono">
                        +${task.rewardCash.toLocaleString()} · +{task.rewardEp} EP
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: QUICK GUIDE */}
      {!collapsed && tab === 'guide' && (
        <div className="guide-list">
          {guideSteps.map((step) => {
            const isActive = step.id === activeStepId;
            return (
              <div
                key={step.id}
                className={`guide-step ${step.done ? 'done' : ''} ${isActive ? 'active' : ''} ${
                  step.highlight && !step.done ? 'smart-pipe-callout' : ''
                }`}
              >
                <div className="guide-step-head">
                  <div className={`task-check ${step.done ? 'done' : ''}`}>
                    {step.done && <Check size={10} strokeWidth={3} />}
                  </div>
                  <span className="guide-step-title">{step.title}</span>
                </div>
                <p className="guide-step-desc">{step.desc}</p>
                {!step.done && (
                  <button className="guide-action-btn" onClick={step.onAction}>
                    {step.icon}
                    <span>{step.actionLabel}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

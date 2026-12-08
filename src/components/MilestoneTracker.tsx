import React, { useState } from 'react';
import {
  BookOpen,
  Cable,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Factory,
  Flag,
  Radar,
} from 'lucide-react';
import { t } from '../i18n/strings';
import { useGameStore } from '../store/useGameStore';

export const MilestoneTracker: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  const cutawayEnabled = useGameStore((s) => s.cutawayEnabled);
  useGameStore((s) => s.tickCount);

  const setTool = useGameStore((s) => s.setTool);
  const toggleCutaway = useGameStore((s) => s.toggleCutaway);

  const [collapsed, setCollapsed] = useState(false);
  // Default to Guide tab in Career when player hasn't connected a pipe yet, otherwise Milestones
  const [tab, setTab] = useState<'guide' | 'milestones'>(() =>
    sim.mode === 'career' && sim.pipes.length === 0 ? 'guide' : 'milestones'
  );

  const stageTasks = sim.milestones.filter((m) => m.stage === sim.stage);
  const allDone = sim.milestones.every((m) => m.completed);

  // Live progress checks for the 4-step engineering quick guide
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
            className={`panel-tab ${tab === 'guide' ? 'active' : ''}`}
            onClick={() => {
              setTab('guide');
              setCollapsed(false);
            }}
          >
            <BookOpen size={12} />
            <span>{t(locale, 'guideTabTitle')}</span>
          </button>
          <button
            className={`panel-tab ${tab === 'milestones' ? 'active' : ''}`}
            onClick={() => {
              setTab('milestones');
              setCollapsed(false);
            }}
          >
            <Flag size={12} />
            <span>
              {t(locale, 'milestonesTitle')} {sim.stage}/4
            </span>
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
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

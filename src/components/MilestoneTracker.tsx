import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Cable,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Factory,
  Flag,
  Flame,
  Hammer,
  Radar,
  Truck,
  XCircle,
} from 'lucide-react';
import { t } from '../i18n/strings';
import { FLUID_META } from '../sim/catalog';
import { useGameStore } from '../store/useGameStore';

type TrackerTab = 'milestones' | 'guide' | 'contracts';

export const MilestoneTracker: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  useGameStore((s) => s.tickCount);

  const setTool = useGameStore((s) => s.setTool);
  const tryAcceptContract = useGameStore((s) => s.tryAcceptContract);
  const tryCancelContract = useGameStore((s) => s.tryCancelContract);

  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState<TrackerTab>(() =>
    sim.mode === 'showcase' ? 'contracts' : 'milestones'
  );

  // Automatically open Goals & Step-by-Step Guidance whenever a fresh Career/Sandbox session starts!
  useEffect(() => {
    if (sim.mode === 'showcase') {
      setTab('contracts');
    } else if (sim.pipes.length === 0) {
      setTab('milestones');
      setCollapsed(false);
    }
  }, [sim]);

  const stageTasks = sim.milestones.filter((m) => m.stage === sim.stage);
  const allDone = sim.milestones.every((m) => m.completed);

  const discoveredCount = sim.reservoirs.filter((r) => r.discovered).length;
  const hasExtraction = sim.buildings.some(
    (b) => b.kind === 'pumpjack' || b.kind === 'fracking_rig' || b.kind === 'offshore_rig'
  );
  const hasDistiller = sim.buildings.some((b) => b.kind === 'distillation_tower');
  const hasLoadingBay = sim.buildings.some((b) => b.kind === 'loading_bay');
  const hasCracker = sim.buildings.some((b) => b.kind === 'cat_cracker');
  const hasHds = sim.buildings.some((b) => b.kind === 'desulfurizer');
  const hasFlare = sim.buildings.some((b) => b.kind === 'flare_stack');

  const hasCrudeToDistiller = sim.pipes.some((p) => {
    if (p.fluid !== 'crude') return false;
    const toB = sim.buildings.find((b) => b.id === p.toBuildingId);
    return toB?.kind === 'distillation_tower';
  });

  const hasRefinedToLoader = sim.pipes.some((p) => {
    const toB = sim.buildings.find((b) => b.id === p.toBuildingId);
    return toB?.kind === 'loading_bay' || toB?.kind === 'export_terminal';
  });

  const hasHeavyOutlet = sim.pipes.some((p) => p.fluid === 'heavy_oil');
  const hasSoldStarterFuel = sim.stats.totalFuelSold >= 25;
  const hasAdvancedOrContract =
    sim.completedContractsCount >= 1 || hasCracker || hasHds;

  // Dynamic live "Next Step" coach shown right at the top of the Goals tab
  const nextStep: {
    stepTag: string;
    title: string;
    desc: string;
    actions: Array<{ label: string; icon: React.ReactNode; onClick: () => void; green?: boolean }>;
  } | null = (() => {
    if (sim.mode === 'showcase' || allDone) return null;

    if (!hasExtraction) {
      return {
        stepTag: 'STEP 1/5',
        title: locale === 'zh' ? '建造首座抽油机（或先声呐勘探）' : 'Build Your First Pumpjack (or Sonar)',
        desc:
          locale === 'zh'
            ? '左侧草地前缘已有 1 处发光橙色油藏，直接放置「抽油机」即可开采；也可按 S 点击草地/海面探测新油层。'
            : 'Place a Pumpjack on the glowing orange starter oil pocket (front-left grass), or press S to scan for more.',
        actions: [
          {
            label: t(locale, 'guideBtnPumpjack'),
            icon: <Hammer size={12} />,
            onClick: () => setTool('build', 'pumpjack'),
          },
          {
            label: t(locale, 'guideBtnSurvey'),
            icon: <Radar size={12} />,
            onClick: () => setTool('survey'),
          },
        ],
      };
    }

    if (!hasDistiller) {
      return {
        stepTag: 'STEP 2/5',
        title: locale === 'zh' ? '在水泥炼化区建造常压分馏塔' : 'Build an Atmospheric Distiller',
        desc:
          locale === 'zh'
            ? '在中间灰白色水泥地基建造「常压分馏塔」，将原油切分为液化气、汽油、柴油与重油。'
            : 'Place a Distillation Tower on the central concrete Refinery pad to split crude into fuels.',
        actions: [
          {
            label: t(locale, 'guideBtnDistiller'),
            icon: <Factory size={12} />,
            onClick: () => setTool('build', 'distillation_tower'),
          },
        ],
      };
    }

    if (!hasCrudeToDistiller) {
      return {
        stepTag: 'STEP 3/5',
        title: locale === 'zh' ? '用智能连管 (P) 将原油送入分馏塔' : 'Pipe Crude from Well to Distiller (P)',
        desc:
          locale === 'zh'
            ? '按 P 进入智能连管，先点抽油机（或其原油出口），再点分馏塔亮绿光柱即可自动铺管。'
            : 'Press P, click the Pumpjack outlet (or building), then click the glowing emerald Distiller inlet.',
        actions: [
          {
            label: t(locale, 'guideBtnPipe'),
            icon: <Cable size={12} />,
            onClick: () => setTool('pipe'),
            green: true,
          },
        ],
      };
    }

    if (!hasLoadingBay) {
      return {
        stepTag: 'STEP 4/5',
        title: locale === 'zh' ? '在公路旁建造多隔舱装车台' : 'Build a Multi-Fuel Loading Bay',
        desc:
          locale === 'zh'
            ? '在炼化区东侧（靠近公路）建造「装车台」，油罐车会自动将成品油运往城镇加油站变现！'
            : 'Place a Loading Bay on the east side of the refinery pad so tankers can haul fuels to the Gas Station.',
        actions: [
          {
            label: t(locale, 'guideBtnLoader'),
            icon: <Truck size={12} />,
            onClick: () => setTool('build', 'loading_bay'),
          },
        ],
      };
    }

    if (!hasRefinedToLoader) {
      return {
        stepTag: 'STEP 5/5',
        title: locale === 'zh' ? '将分馏塔的汽油/柴油连向装车台' : 'Pipe Gasoline / Diesel to Loading Bay',
        desc:
          locale === 'zh'
            ? '按 P 点分馏塔东侧「汽油/柴油」出口，再点装车台西侧任意入口（双入口可同时接两种成品油！）。注意：重油需接火炬塔或裂化器。'
            : 'Press P to connect Distiller Gasoline/Diesel/LPG outlets to the Loading Bay west inlets (2 fuels per bay!).',
        actions: [
          {
            label: t(locale, 'guideBtnPipe'),
            icon: <Cable size={12} />,
            onClick: () => setTool('pipe'),
            green: true,
          },
        ],
      };
    }

    if (!hasHeavyOutlet && !hasCracker) {
      return {
        stepTag: locale === 'zh' ? '防憋压提示' : 'PRESSURE TIP',
        title: locale === 'zh' ? '处理塔底重油防止分馏塔停机' : 'Relieve Heavy Oil to Prevent Stalls',
        desc:
          locale === 'zh'
            ? '分馏塔底「重油」若满仓会导致整座塔憋压停产！阶段 1 可先建「火炬塔」临时泄压，阶段 2 换「催化裂化 (FCC)」赚钱。'
            : 'If bottom Heavy Oil fills up, the tower stalls! Pipe it to a Flare Stack in Stage 1, or a Cat Cracker in Stage 2.',
        actions: [
          ...(!hasFlare
            ? [
                {
                  label: t(locale, 'guideBtnFlare'),
                  icon: <Flame size={12} />,
                  onClick: () => setTool('build', 'flare_stack'),
                },
              ]
            : []),
          {
            label: t(locale, 'guideBtnPipe'),
            icon: <Cable size={12} />,
            onClick: () => setTool('pipe'),
            green: true,
          },
        ],
      };
    }

    if (sim.stage >= 2 && sim.activeContracts.length === 0 && sim.completedContractsCount === 0) {
      return {
        stepTag: locale === 'zh' ? '进阶盈利' : 'GROWTH',
        title: locale === 'zh' ? '供应链已就绪，可签约商业合同！' : 'Supply Chain Ready — Sign a Contract!',
        desc:
          locale === 'zh'
            ? '你的炼厂已稳定出货，现在前往「合同」栏签约供油订单即可赚取丰厚现金奖金与研发点 EP！'
            : 'Your refinery is delivering fuel! Open the Contracts tab to sign supply deals for bonus cash and EP.',
        actions: [
          {
            label: t(locale, 'guideBtnContracts'),
            icon: <Briefcase size={12} />,
            onClick: () => setTab('contracts'),
            green: true,
          },
        ],
      };
    }

    return null;
  })();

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
      actionLabel: hasExtraction ? t(locale, 'guideBtnDistiller') : t(locale, 'guideBtnPumpjack'),
      icon: hasExtraction ? <Factory size={12} /> : <Hammer size={12} />,
      onAction: () => setTool('build', hasExtraction ? 'distillation_tower' : 'pumpjack'),
    },
    {
      id: 'step3',
      done: hasCrudeToDistiller,
      highlight: true,
      title: t(locale, 'guideStep3Title'),
      desc: t(locale, 'guideStep3Desc'),
      actionLabel: t(locale, 'guideBtnPipe'),
      icon: <Cable size={12} />,
      onAction: () => setTool('pipe'),
    },
    {
      id: 'step4',
      done: hasLoadingBay && hasRefinedToLoader,
      highlight: true,
      title: t(locale, 'guideStep4Title'),
      desc: t(locale, 'guideStep4Desc'),
      actionLabel: hasLoadingBay ? t(locale, 'guideBtnPipe') : t(locale, 'guideBtnLoader'),
      icon: hasLoadingBay ? <Cable size={12} /> : <Truck size={12} />,
      onAction: () => (hasLoadingBay ? setTool('pipe') : setTool('build', 'loading_bay')),
    },
    {
      id: 'step5',
      done: hasSoldStarterFuel,
      title: t(locale, 'guideStep5Title'),
      desc: t(locale, 'guideStep5Desc'),
      actionLabel: hasFlare ? t(locale, 'guideBtnPipe') : t(locale, 'guideBtnFlare'),
      icon: hasFlare ? <Cable size={12} /> : <Flame size={12} />,
      onAction: () => (hasFlare ? setTool('pipe') : setTool('build', 'flare_stack')),
    },
    {
      id: 'step6',
      done: hasAdvancedOrContract,
      title: t(locale, 'guideStep6Title'),
      desc: t(locale, 'guideStep6Desc'),
      actionLabel: t(locale, 'guideBtnContracts'),
      icon: <Briefcase size={12} />,
      onAction: () => setTab('contracts'),
    },
  ];

  const activeStepId = guideSteps.find((s) => !s.done)?.id ?? null;

  return (
    <div className="hud-card milestones-panel hud-interactive">
      <div className="panel-header">
        <div className="panel-tabs">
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
        </div>

        <button
          className="hud-btn"
          style={{ padding: '2px 6px' }}
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
        </button>
      </div>

      {/* TAB 1 (DEFAULT): STAGE MILESTONES + LIVE NEXT-STEP GUIDANCE */}
      {!collapsed && tab === 'milestones' && (
        <div>
          {nextStep && (
            <div className="next-step-box">
              <div className="next-step-head">
                <span className="next-step-badge">
                  <Compass size={11} /> {t(locale, 'nextStepBadge')}
                </span>
                <span className="next-step-tag num-mono">{nextStep.stepTag}</span>
              </div>
              <div className="next-step-title">{nextStep.title}</div>
              <p className="next-step-desc">{nextStep.desc}</p>
              <div className="next-step-actions">
                {nextStep.actions.map((act, idx) => (
                  <button
                    key={idx}
                    className={`guide-action-btn ${act.green ? 'green' : ''}`}
                    style={{ margin: 0 }}
                    onClick={act.onClick}
                  >
                    {act.icon}
                    <span>{act.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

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

      {/* TAB 2: FULL 6-STEP ENGINEERING GUIDE */}
      {!collapsed && tab === 'guide' && (
        <div className="guide-list">
          {guideSteps.map((step) => {
            const isActive = step.id === activeStepId;
            return (
              <div
                key={step.id}
                className={`guide-step ${step.done ? 'done' : ''} ${isActive ? 'active' : ''} ${
                  step.highlight && !step.done && isActive ? 'smart-pipe-callout' : ''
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

      {/* TAB 3: COMMERCIAL CONTRACTS */}
      {!collapsed && tab === 'contracts' && (
        <div className="contracts-wrap">
          {!hasRefinedToLoader && sim.stats.totalFuelSold < 1 && (
            <div className="contract-readiness-tip">
              <span>{t(locale, 'contractNotReadyNotice')}</span>
              <button
                className="guide-action-btn"
                style={{ margin: '6px 0 0 0' }}
                onClick={() => setTab('milestones')}
              >
                <Flag size={11} />
                <span>{t(locale, 'milestonesTitle')}</span>
              </button>
            </div>
          )}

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
    </div>
  );
};

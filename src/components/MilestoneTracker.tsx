import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Flag } from 'lucide-react';
import { t } from '../i18n/strings';
import { useGameStore } from '../store/useGameStore';

export const MilestoneTracker: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const locale = useGameStore((s) => s.locale);
  useGameStore((s) => s.tickCount);
  const [collapsed, setCollapsed] = useState(false);

  const stageTasks = sim.milestones.filter((m) => m.stage === sim.stage);
  const allDone = sim.milestones.every((m) => m.completed);

  return (
    <div className="hud-card milestones-panel hud-interactive">
      <div className="panel-header">
        <div className="panel-title">
          <Flag size={14} color="#ff6b00" />
          <span>
            {t(locale, 'milestonesTitle')} · {t(locale, 'stageLabel')} {sim.stage}/4
          </span>
        </div>
        <button className="hud-btn" style={{ padding: '2px 6px' }} onClick={() => setCollapsed((c) => !c)}>
          {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
        </button>
      </div>

      {!collapsed && (
        <div>
          {allDone ? (
            <div style={{ fontSize: 12, color: '#16a34a', fontWeight: 600 }}>
              {t(locale, 'stageCompleted')}
            </div>
          ) : (
            stageTasks.map((task) => (
              <div key={task.id} className="task-item">
                <div className={`task-check ${task.completed ? 'done' : ''}`}>
                  {task.completed && <Check size={11} strokeWidth={3} />}
                </div>
                <div>
                  <div
                    style={{
                      textDecoration: task.completed ? 'line-through' : 'none',
                      color: task.completed ? '#64748b' : '#141923',
                      fontWeight: 600,
                    }}
                  >
                    {locale === 'zh' ? task.labelZh : task.labelEn}
                  </div>
                  <div className="task-progress num-mono">
                    {task.current} / {task.target}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

import React, { useEffect } from 'react';
import { BuildDock } from './components/BuildDock';
import { FrameBudgetOverlay } from './components/FrameBudgetOverlay';
import { InspectorPanel } from './components/InspectorPanel';
import { MarketDrawer } from './components/MarketDrawer';
import { MilestoneTracker } from './components/MilestoneTracker';
import { TechAndAchievementsDrawer } from './components/TechAndAchievementsDrawer';
import { TitleModal } from './components/TitleModal';
import { TopTelemetryBar } from './components/TopTelemetryBar';
import { VictoryModal } from './components/VictoryModal';
import { OilDioramaScene } from './scene/OilDioramaScene';
import { useGameStore } from './store/useGameStore';

export const App: React.FC = () => {
  const toggleCutaway = useGameStore((s) => s.toggleCutaway);
  const rotateBuild = useGameStore((s) => s.rotateBuild);
  const setTool = useGameStore((s) => s.setTool);
  const selectBuilding = useGameStore((s) => s.selectBuilding);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const togglePerfHud = useGameStore((s) => s.togglePerfHud);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.key === 'F3') {
        e.preventDefault();
        togglePerfHud();
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'c') toggleCutaway();
      else if (k === 'r') rotateBuild();
      else if (k === 'p') setTool('pipe');
      else if (k === 's') setTool('survey');
      else if (k === 'x') setTool('demolish');
      else if (k === 'escape') {
        setTool('select');
        selectBuilding(null);
      } else if (e.code === 'Space') {
        e.preventDefault();
        const curSpeed = useGameStore.getState().speed;
        setSpeed(curSpeed === 0 ? 1 : 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleCutaway, rotateBuild, setTool, selectBuilding, setSpeed, togglePerfHud]);

  return (
    <div className="app-shell">
      <div className="canvas-layer">
        <OilDioramaScene />
      </div>

      <div className="hud-layer">
        <TopTelemetryBar />

        <div className="middle-row">
          <MilestoneTracker />
          <InspectorPanel />
        </div>

        <BuildDock />
      </div>

      <FrameBudgetOverlay />
      <MarketDrawer />
      <TechAndAchievementsDrawer />
      <VictoryModal />
      <TitleModal />
    </div>
  );
};

export default App;

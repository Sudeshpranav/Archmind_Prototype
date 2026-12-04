import { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { Navbar } from './components/Navbar';
import { PredictionStudio } from './components/PredictionStudio';
import { ProjectOverview } from './components/ProjectOverview';
import type { AppView, SystemStatus } from './types/archmind';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);

  useEffect(() => {
    fetch('/api/system-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ok) {
          setSystemStatus(data as SystemStatus);
        }
      })
      .catch(() => {
        // Non-blocking status check
      });
  }, []);

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#080D18] text-slate-100">
        <Navbar activeView={activeView} onNavigateView={handleNavigate} />
        {activeView === 'overview' ? (
          <ProjectOverview
            onEnterStudio={() => handleNavigate('studio')}
            systemStatus={systemStatus}
          />
        ) : (
          <PredictionStudio systemStatus={systemStatus} />
        )}
      </div>
    </MotionConfig>
  );
}

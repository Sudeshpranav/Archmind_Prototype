import type { AppView } from '../types/archmind';

interface NavbarProps {
  activeView: AppView;
  onNavigateView: (view: AppView) => void;
}

export function Navbar({ activeView, onNavigateView }: NavbarProps) {
  const scrollToSection = (sectionId: string) => {
    if (activeView !== 'overview') {
      onNavigateView('overview');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#080D18]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigateView('overview')}
          className="flex shrink-0 items-center gap-2.5 text-left whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0 text-emerald-400"
          >
            <path
              d="M3.5 19.5L12 4.5L20.5 19.5H3.5Z"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            <path
              d="M8 19.5L12 12L16 19.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <line x1="12" y1="4.5" x2="12" y2="12" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap">
            ArchMind AI
          </span>
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          {activeView === 'overview' ? (
            <>
              <button
                type="button"
                onClick={() => scrollToSection('overview-intro')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-400 focus-visible:outline-none focus-visible:text-emerald-400"
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('architecture')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-400 focus-visible:outline-none focus-visible:text-emerald-400"
              >
                Architecture
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('capabilities')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-400 focus-visible:outline-none focus-visible:text-emerald-400"
              >
                Capabilities
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('sustainability')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-400 focus-visible:outline-none focus-visible:text-emerald-400"
              >
                Sustainability
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('team')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-400 focus-visible:outline-none focus-visible:text-emerald-400"
              >
                Team
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigateView('overview')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-400"
              >
                Project Overview
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('architecture')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-400"
              >
                Architecture
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('capabilities')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-400"
              >
                Capabilities
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('sustainability')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-emerald-400"
              >
                Sustainability
              </button>
            </>
          )}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex shrink-0 items-center">
          {activeView === 'overview' ? (
            <button
              type="button"
              onClick={() => onNavigateView('studio')}
              className="whitespace-nowrap shrink-0 rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors duration-150 hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080D18]"
            >
              Prediction Studio
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateView('overview')}
              className="whitespace-nowrap shrink-0 rounded-md border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition-colors duration-150 hover:border-slate-600 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              Exit Studio
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

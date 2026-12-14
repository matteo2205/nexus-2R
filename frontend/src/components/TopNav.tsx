'use client';

import type { TabId } from '../types/simulator';

interface TopNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

const CENTER_TABS: { id: TabId; label: string }[] = [
  { id: 'setup', label: 'SET PARAMETERS' },
  { id: 'simulation', label: 'VIEW SIMULATION' },
  { id: 'data', label: 'GET DATA' },
];

export function TopNav({ activeTab, onSelectTab }: TopNavProps) {
  const getTabClasses = (tabId: TabId) => {
    const isActive = activeTab === tabId;
    return `rounded-lg border px-5 py-3 text-xs sm:text-sm font-bold tracking-wider transition cursor-pointer ${
      isActive
        ? 'border-cyan-400/70 bg-cyan-400/15 text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.16)]'
        : 'border-gray-800 bg-[#0b0f17] text-gray-400 hover:border-gray-700 hover:text-gray-100'
    }`;
  };

  return (
    <header className="sticky top-0 z-20 border-b border-gray-800 bg-[#111827]/95 backdrop-blur">
      <div className="grid w-full grid-cols-1 items-center gap-4 px-5 py-4 md:grid-cols-3">
        <div className="flex items-center justify-between md:justify-start">
          <button
            type="button"
            onClick={() => onSelectTab('setup')}
            title="Go to SET PARAMETERS"
            className="flex items-center gap-2.5 rounded-lg py-1 pr-2 text-left transition hover:opacity-85 cursor-pointer"
          >
            <span className="text-2xl leading-none" aria-hidden="true">
              🦾
            </span>
            <span className="text-xl sm:text-2xl font-black tracking-widest text-white">
              NEXUS 2R
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('more' as TabId)}
            className={`${getTabClasses('more' as TabId)} md:hidden`}
          >
            MORE
          </button>
        </div>

        <nav
          className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3"
          aria-label="Primary navigation"
        >
          {CENTER_TABS.map((tab) => (
            <button
              key={String(tab.id)}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={getTabClasses(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="hidden items-center justify-end md:flex">
          <button
            type="button"
            onClick={() => onSelectTab('more' as TabId)}
            className={getTabClasses('more' as TabId)}
          >
            MORE
          </button>
        </div>
      </div>
    </header>
  );
}
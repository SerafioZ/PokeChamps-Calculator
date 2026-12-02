import React from 'react';
import { Heart } from 'lucide-react';

export type AppTab = 'calculator' | 'database' | 'type-calc';

const DONATION_URL = 'https://tako.id/SerafioZ';

interface HeaderNavProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  totalPokemonCount: number;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  activeTab,
  onChangeTab,
  totalPokemonCount,
}) => {
  const handleOpenDonate = async () => {
    try {
      if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('open_donation_url');
        return;
      }
    } catch {
      // Fallback to browser window.open if invoke fails
    }
    window.open(DONATION_URL, '_blank', 'noopener,noreferrer');
  };

  return (
    <header className="h-12 shrink-0 sticky top-0 z-20 border-b border-white/[0.07] bg-[#0B0C0E] px-4 sm:px-5">
      <div className="max-w-[1800px] h-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="sr-only">Pokémon Champions Calculator</h1>

          <nav
            aria-label="Primary views"
            className="flex items-center gap-1 bg-[#14161A] border border-white/[0.07] p-1 rounded-lg"
          >
            <button
              type="button"
              onClick={() => onChangeTab('calculator')}
              aria-current={activeTab === 'calculator' ? 'page' : undefined}
              className={`px-3.5 py-1 rounded-md text-[13px] font-semibold transition-colors ${
                activeTab === 'calculator'
                  ? 'bg-[#F4F4F5] text-[#0B0C0E]'
                  : 'text-[#A6AAB4] hover:text-[#F4F4F5] hover:bg-[#1B1E24]'
              }`}
            >
              Calculator
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('database')}
              aria-current={activeTab === 'database' ? 'page' : undefined}
              className={`px-3.5 py-1 rounded-md text-[13px] font-semibold transition-colors tabular-nums ${
                activeTab === 'database'
                  ? 'bg-[#F4F4F5] text-[#0B0C0E]'
                  : 'text-[#A6AAB4] hover:text-[#F4F4F5] hover:bg-[#1B1E24]'
              }`}
            >
              Database ({totalPokemonCount})
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('type-calc')}
              aria-current={activeTab === 'type-calc' ? 'page' : undefined}
              className={`px-3.5 py-1 rounded-md text-[13px] font-semibold transition-colors ${
                activeTab === 'type-calc'
                  ? 'bg-[#F4F4F5] text-[#0B0C0E]'
                  : 'text-[#A6AAB4] hover:text-[#F4F4F5] hover:bg-[#1B1E24]'
              }`}
            >
              Type Calculator
            </button>
          </nav>
        </div>

        <button
          type="button"
          onClick={handleOpenDonate}
          title={`Support on Tako (${DONATION_URL})`}
          aria-label="Donate on Tako (opens in browser)"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-semibold bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35 hover:bg-[#F59E0B]/24 hover:border-[#F59E0B]/55 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B]"
        >
          <Heart className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          <span>Donate</span>
        </button>
      </div>
    </header>
  );
};

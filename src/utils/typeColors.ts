import { MoveCalcResult, PokemonType } from '../types/pokemon';

export const TYPE_BADGE_CLASSES: Record<PokemonType, string> = {
  Normal: 'bg-[#94A3B8]/15 text-[#E2E8F0] border border-[#94A3B8]/28',
  Fire: 'bg-[#F97316]/15 text-[#FDBA74] border border-[#F97316]/30',
  Water: 'bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/30',
  Electric: 'bg-[#EAB308]/15 text-[#FEF08A] border border-[#EAB308]/30',
  Grass: 'bg-[#22C55E]/15 text-[#86EFAC] border border-[#22C55E]/30',
  Ice: 'bg-[#06B6D4]/15 text-[#67E8F9] border border-[#06B6D4]/30',
  Fighting: 'bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/30',
  Poison: 'bg-[#A855F7]/15 text-[#D8B4FE] border border-[#A855F7]/30',
  Ground: 'bg-[#D97706]/16 text-[#FCD34D] border border-[#D97706]/30',
  Flying: 'bg-[#38BDF8]/15 text-[#BAE6FD] border border-[#38BDF8]/28',
  Psychic: 'bg-[#EC4899]/15 text-[#F9A8D4] border border-[#EC4899]/30',
  Bug: 'bg-[#84CC16]/15 text-[#BEF264] border border-[#84CC16]/30',
  Rock: 'bg-[#B45309]/18 text-[#FDE68A] border border-[#D97706]/30',
  Ghost: 'bg-[#8B5CF6]/16 text-[#C4B5FD] border border-[#8B5CF6]/30',
  Dragon: 'bg-[#5B6CF9]/16 text-[#C7D2FE] border border-[#5B6CF9]/32',
  Dark: 'bg-[#78716C]/20 text-[#E7E5E4] border border-[#A8A29E]/30',
  Steel: 'bg-[#64748B]/18 text-[#CBD5E1] border border-[#94A3B8]/30',
  Fairy: 'bg-[#F472B6]/15 text-[#FBCFE8] border border-[#F472B6]/30',
};

export const TYPE_GLOW_RGB: Record<PokemonType, string> = {
  Normal: '148, 163, 184',
  Fire: '249, 115, 22',
  Water: '59, 130, 246',
  Electric: '234, 179, 8',
  Grass: '34, 197, 94',
  Ice: '6, 182, 212',
  Fighting: '239, 68, 68',
  Poison: '168, 85, 247',
  Ground: '217, 119, 6',
  Flying: '56, 189, 248',
  Psychic: '236, 72, 153',
  Bug: '132, 204, 22',
  Rock: '202, 138, 4',
  Ghost: '139, 92, 246',
  Dragon: '91, 108, 249',
  Dark: '168, 162, 158',
  Steel: '148, 163, 184',
  Fairy: '244, 114, 182',
};

export function getOffensiveKOBadgeClass(badge: MoveCalcResult['koBadge']): string {
  switch (badge) {
    case 'OHKO':
    case 'Possible OHKO':
      return 'bg-emerald-950/85 text-emerald-300 border border-emerald-600/50';
    case '2HKO':
    case 'Possible 2HKO':
      return 'bg-amber-950/85 text-amber-300 border border-amber-600/50';
    case '3HKO':
      return 'bg-[#1B1E24] text-[#E4E4E7] border border-white/[0.1]';
    case 'Immune':
      return 'bg-rose-950/80 text-rose-300 border border-rose-700/50';
    default:
      return 'bg-[#1B1E24] text-[#A6AAB4] border border-white/[0.08]';
  }
}

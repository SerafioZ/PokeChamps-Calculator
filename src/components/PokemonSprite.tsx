import React, { useEffect, useState } from 'react';
import { SpeciesData } from '../types/pokemon';

interface PokemonSpriteProps {
  species: SpeciesData;
  size?: 'sm' | 'md' | 'lg';
  priority?: boolean;
  className?: string;
}

const SIZE_CONFIG = {
  sm: { box: 'w-8 h-8 text-[10px]', px: 32 },
  md: { box: 'w-10 h-10 text-xs', px: 40 },
  lg: { box: 'w-12 h-12 text-xs', px: 48 },
};

export const PokemonSprite: React.FC<PokemonSpriteProps> = ({
  species,
  size = 'md',
  priority = false,
  className = '',
}) => {
  const spriteUrl = `${import.meta.env.BASE_URL}sprites/pokemon/${
    species.spriteFile || `${species.id}.webp`
  }`;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [spriteUrl]);

  const cfg = SIZE_CONFIG[size];

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.box} ${className}`}
    >
      {!imgFailed ? (
        <img
          src={spriteUrl}
          alt={species.name}
          width={cfg.px}
          height={cfg.px}
          loading={priority ? undefined : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      ) : (
        <div className="w-full h-full rounded-md bg-[#1A1A1F] text-[#D4D4D8] flex items-center justify-center font-semibold uppercase">
          {species.name.slice(0, 3)}
        </div>
      )}
    </div>
  );
};

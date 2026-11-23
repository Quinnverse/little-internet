import React from 'react';
import type { CompanionProfile, GardenPlant, MemoryEntry } from '../types.ts';

export const PolaroidIllustration: React.FC<{
  preset: NonNullable<MemoryEntry['illustrationPreset']>;
  className?: string;
}> = ({ preset, className = 'w-full h-36' }) => {
  switch (preset) {
    case 'kyoto-torii':
      return (
        <svg viewBox="0 0 240 160" className={className} role="img" aria-label="Kyoto path illustration">
          <defs>
            <linearGradient id="skyKyoto" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#DDE7DF" />
              <stop offset="100%" stopColor="#F3EFE4" />
            </linearGradient>
          </defs>
          <rect width="240" height="160" fill="url(#skyKyoto)" />
          <path d="M0 112 Q60 95 120 110 T240 105 L240 160 L0 160 Z" fill="#849B87" opacity="0.55" />
          <path d="M88 160 L108 106 L132 106 L152 160 Z" fill="#D5CCC0" />
          {/* Torii gate */}
          <rect x="76" y="54" width="88" height="8" rx="3" fill="#B84A32" />
          <rect x="86" y="68" width="68" height="6" rx="2" fill="#B84A32" />
          <rect x="94" y="60" width="9" height="72" fill="#A53E28" />
          <rect x="137" y="60" width="9" height="72" fill="#A53E28" />
          {/* Rain streaks */}
          <g stroke="#5F7A6A" strokeWidth="1" opacity="0.35">
            <line x1="30" y1="18" x2="24" y2="42" />
            <line x1="65" y1="24" x2="59" y2="48" />
            <line x1="184" y1="15" x2="178" y2="39" />
            <line x1="210" y1="30" x2="204" y2="54" />
          </g>
        </svg>
      );
    case 'seaside-walk':
      return (
        <svg viewBox="0 0 240 160" className={className} role="img" aria-label="Seaside dusk illustration">
          <defs>
            <linearGradient id="duskSea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F2D7B6" />
              <stop offset="55%" stopColor="#E7B89B" />
              <stop offset="100%" stopColor="#8CA4B5" />
            </linearGradient>
          </defs>
          <rect width="240" height="160" fill="url(#duskSea)" />
          <circle cx="178" cy="54" r="18" fill="#FFF2D6" opacity="0.9" />
          <rect x="0" y="92" width="240" height="68" fill="#5D7B8E" />
          <path d="M18 104 H74 M120 116 H196 M44 128 H110" stroke="#DCE8EE" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
          <path d="M0 124 L240 142 L240 160 L0 160 Z" fill="#46403B" />
          {/* Tram silhouette */}
          <rect x="28" y="88" width="64" height="26" rx="4" fill="#2F5241" />
          <rect x="34" y="94" width="12" height="10" rx="1" fill="#FBE6B7" />
          <rect x="52" y="94" width="12" height="10" rx="1" fill="#FBE6B7" />
          <rect x="70" y="94" width="12" height="10" rx="1" fill="#FBE6B7" />
        </svg>
      );
    case 'rainy-window':
      return (
        <svg viewBox="0 0 240 160" className={className} role="img" aria-label="Rainy studio window">
          <rect width="240" height="160" fill="#D4E0DA" />
          <rect x="24" y="16" width="192" height="128" rx="4" fill="#A9C1B8" stroke="#5E5248" strokeWidth="6" />
          <line x1="120" y1="16" x2="120" y2="144" stroke="#5E5248" strokeWidth="4" />
          <line x1="24" y1="82" x2="216" y2="82" stroke="#5E5248" strokeWidth="4" />
          <circle cx="72" cy="54" r="3" fill="#FFF" opacity="0.7" />
          <circle cx="152" cy="44" r="2.5" fill="#FFF" opacity="0.7" />
          <circle cx="164" cy="112" r="3.5" fill="#FFF" opacity="0.65" />
          {/* Little potted sprout on sill */}
          <rect x="150" y="122" width="24" height="18" rx="2" fill="#C25934" />
          <path d="M162 122 V108 M162 114 Q152 106 150 112 M162 112 Q172 104 174 111" stroke="#2F6B4F" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'desk-tea':
      return (
        <svg viewBox="0 0 240 160" className={className} role="img" aria-label="Teacup and notebook on desk">
          <rect width="240" height="160" fill="#F2E8D9" />
          <rect x="28" y="34" width="106" height="96" rx="4" fill="#FFFDF8" stroke="#D5CBBF" strokeWidth="2" />
          <line x1="42" y1="56" x2="116" y2="56" stroke="#D5CBBF" strokeWidth="2" />
          <line x1="42" y1="72" x2="108" y2="72" stroke="#D5CBBF" strokeWidth="2" />
          <line x1="42" y1="88" x2="112" y2="88" stroke="#D5CBBF" strokeWidth="2" />
          {/* Matcha ceramic cup */}
          <ellipse cx="176" cy="108" rx="28" ry="10" fill="#D5CBBF" />
          <rect x="152" y="72" width="48" height="36" rx="12" fill="#E6DFD3" stroke="#9C8F82" strokeWidth="2" />
          <ellipse cx="176" cy="74" rx="22" ry="7" fill="#5D8A66" />
          <path d="M168 58 Q164 46 170 38 M184 56 Q188 44 182 36" stroke="#A89B8C" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.6" />
        </svg>
      );
    case 'film-camera':
      return (
        <svg viewBox="0 0 240 160" className={className} role="img" aria-label="35mm analog camera">
          <rect width="240" height="160" fill="#EAE2D6" />
          <rect x="52" y="48" width="136" height="74" rx="8" fill="#2D2A27" />
          <rect x="52" y="48" width="136" height="22" rx="4" fill="#D8D2C8" />
          <rect x="92" y="36" width="44" height="14" rx="3" fill="#C9C1B5" />
          <circle cx="120" cy="86" r="26" fill="#44403C" stroke="#D8D2C8" strokeWidth="3" />
          <circle cx="120" cy="86" r="14" fill="#1C1917" />
          <circle cx="114" cy="80" r="4" fill="#7892A8" opacity="0.65" />
          <circle cx="168" cy="59" r="5" fill="#C25934" />
        </svg>
      );
    case 'book-stack':
      return (
        <svg viewBox="0 0 240 160" className={className} role="img" aria-label="Stack of books">
          <rect width="240" height="160" fill="#EDE6DA" />
          <rect x="44" y="108" width="152" height="24" rx="3" fill="#2F6B4F" />
          <rect x="54" y="84" width="134" height="24" rx="3" fill="#C25934" />
          <rect x="64" y="60" width="118" height="24" rx="3" fill="#465A6E" />
          <rect x="68" y="65" width="110" height="4" fill="#FAF8F4" opacity="0.4" />
          <path d="M138 60 L138 40 L146 46 L154 40 L154 60" fill="#D9A441" />
        </svg>
      );
  }
};

export const PlantSvg: React.FC<{
  species: GardenPlant['species'];
  stage: GardenPlant['stage'];
  className?: string;
}> = ({ species, stage, className = 'w-14 h-14' }) => {
  const scale = stage === 1 ? 0.72 : stage === 2 ? 0.88 : 1;

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {/* Ceramic pot */}
      <path d="M18 44 H46 L42 58 H22 Z" fill="#C97B59" />
      <rect x="16" y="40" width="32" height="5" rx="2" fill="#B56847" />
      <g transform={`translate(32, 40) scale(${scale}) translate(-32, -40)`}>
        {species === 'bonsai' && (
          <>
            <path d="M32 40 Q28 28 36 20 Q40 15 34 12" stroke="#6B4F3A" strokeWidth="4.5" fill="none" strokeLinecap="round" />
            <ellipse cx="26" cy="22" rx="10" ry="6" fill="#2F6B4F" />
            <ellipse cx="38" cy="14" rx="11" ry="7" fill="#3D7F5F" />
            {stage >= 2 && <ellipse cx="42" cy="24" rx="8" ry="5" fill="#2F6B4F" />}
          </>
        )}
        {species === 'hydrangea' && (
          <>
            <line x1="32" y1="40" x2="32" y2="20" stroke="#3F704D" strokeWidth="2.5" />
            <ellipse cx="23" cy="30" rx="7" ry="4" fill="#4A8259" transform="rotate(-20 23 30)" />
            <ellipse cx="41" cy="30" rx="7" ry="4" fill="#4A8259" transform="rotate(20 41 30)" />
            <circle cx="32" cy="16" r="9" fill="#7D9EC0" />
            <circle cx="27" cy="15" r="3" fill="#B6CEE6" />
            <circle cx="36" cy="14" r="3" fill="#A5C2DF" />
            <circle cx="32" cy="19" r="3" fill="#B6CEE6" />
          </>
        )}
        {species === 'camellia' && (
          <>
            <line x1="32" y1="40" x2="32" y2="18" stroke="#3F704D" strokeWidth="2.5" />
            <ellipse cx="24" cy="29" rx="7" ry="3.5" fill="#2F6B4F" transform="rotate(-25 24 29)" />
            <ellipse cx="40" cy="27" rx="7" ry="3.5" fill="#2F6B4F" transform="rotate(25 40 27)" />
            <circle cx="32" cy="15" r="7.5" fill="#D16B5A" />
            <circle cx="32" cy="15" r="3" fill="#F3C776" />
          </>
        )}
        {species === 'fern' && (
          <>
            <path d="M32 40 Q22 26 16 18" stroke="#2F6B4F" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <path d="M32 40 Q32 22 32 10" stroke="#3D7F5F" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <path d="M32 40 Q42 26 48 18" stroke="#2F6B4F" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <circle cx="16" cy="18" r="2.5" fill="#4B916E" />
            <circle cx="32" cy="10" r="2.5" fill="#4B916E" />
            <circle cx="48" cy="18" r="2.5" fill="#4B916E" />
          </>
        )}
        {species === 'sunflower' && (
          <>
            <line x1="32" y1="40" x2="32" y2="18" stroke="#4A7C59" strokeWidth="3" />
            <circle cx="32" cy="16" r="10" fill="#E6AE35" />
            <circle cx="32" cy="16" r="5" fill="#5D4037" />
          </>
        )}
        {species === 'sprout' && (
          <>
            <line x1="32" y1="40" x2="32" y2="24" stroke="#3F704D" strokeWidth="2.5" />
            <ellipse cx="25" cy="24" rx="6" ry="3.5" fill="#52916A" transform="rotate(-25 25 24)" />
            <ellipse cx="39" cy="24" rx="6" ry="3.5" fill="#52916A" transform="rotate(25 39 24)" />
          </>
        )}
      </g>
    </svg>
  );
};

export const CompanionSvg: React.FC<{
  species: CompanionProfile['species'];
  className?: string;
}> = ({ species, className = 'w-14 h-14' }) => {
  switch (species) {
    case 'cat':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="36" r="18" fill="#E7D7C1" stroke="#44403C" strokeWidth="2" />
          <polygon points="18,24 20,10 29,20" fill="#E7D7C1" stroke="#44403C" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="46,24 44,10 35,20" fill="#E7D7C1" stroke="#44403C" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="26" cy="35" r="2.3" fill="#1C1917" />
          <circle cx="38" cy="35" r="2.3" fill="#1C1917" />
          <polygon points="30,39 34,39 32,42" fill="#C25934" />
          <path d="M27 44 Q32 47 37 44" stroke="#44403C" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'frog':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <ellipse cx="32" cy="38" rx="19" ry="15" fill="#749E72" stroke="#2D4A36" strokeWidth="2" />
          <circle cx="23" cy="23" r="6" fill="#749E72" stroke="#2D4A36" strokeWidth="2" />
          <circle cx="41" cy="23" r="6" fill="#749E72" stroke="#2D4A36" strokeWidth="2" />
          <circle cx="23" cy="23" r="2.5" fill="#1C1917" />
          <circle cx="41" cy="23" r="2.5" fill="#1C1917" />
          <path d="M24 40 Q32 45 40 40" stroke="#2D4A36" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'penguin':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <ellipse cx="32" cy="35" rx="17" ry="20" fill="#3B3E45" />
          <ellipse cx="32" cy="39" rx="12" ry="14" fill="#FAF8F4" />
          <circle cx="26" cy="28" r="2.2" fill="#1C1917" />
          <circle cx="38" cy="28" r="2.2" fill="#1C1917" />
          <polygon points="29,32 35,32 32,36" fill="#E39B38" />
        </svg>
      );
    case 'lantern':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M20 50 Q20 18 32 16 Q44 18 44 50 Q38 46 32 50 Q26 46 20 50 Z" fill="#F5EBD6" stroke="#78716C" strokeWidth="2" />
          <circle cx="27" cy="31" r="2.3" fill="#1C1917" />
          <circle cx="37" cy="31" r="2.3" fill="#1C1917" />
          <circle cx="32" cy="39" r="3" fill="#E8A94B" opacity="0.65" />
        </svg>
      );
  }
};

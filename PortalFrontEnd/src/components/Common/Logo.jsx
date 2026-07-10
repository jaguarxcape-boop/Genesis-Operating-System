import React from 'react';

export default function Logo({ size = 32, className = '' }) {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox="0 0 100 100" 
      width={size} 
      height={size} 
      className={`brand-logo-svg ${className}`}
    >
      {/* <!-- Gradients --> */}
      <defs>
        <linearGradient id="kenteGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="hsl(var(--kente-red, 0 72% 50%))" />
          <stop offset="50%" stop-color="hsl(var(--kente-gold, 38 92% 50%))" />
          <stop offset="100%" stop-color="hsl(var(--kente-green, 142 70% 40%))" />
        </linearGradient>
      </defs>

      {/* <!-- Kente Shield Outer Border --> */}
      <path 
        d="M10,10 L90,10 L90,50 C90,75 50,95 50,95 C50,95 10,75 10,50 Z" 
        fill="none" 
        stroke="url(#kenteGradient)" 
        strokeWidth="5" 
        strokeLinecap="round"
      />
      
      {/* <!-- Inner Shield Background --> */}
      <path 
        d="M13,13 L87,13 L87,49 C87,72 50,91 50,91 C50,91 13,72 13,49 Z" 
        fill="hsl(var(--bg-surface, 222 47% 4%))" 
      />
      
      {/* <!-- Ghana Flag Stripes inside Shield --> */}
      <rect x="20" y="22" width="60" height="9" fill="hsl(var(--kente-red, 0 72% 50%))" />
      <rect x="20" y="31" width="60" height="9" fill="hsl(var(--kente-gold, 38 92% 50%))" />
      <rect x="20" y="40" width="60" height="9" fill="hsl(var(--kente-green, 142 70% 40%))" />
      
      {/* <!-- Black Star of Ghana in the center gold stripe --> */}
      <polygon 
        points="50,26 52,31 57,31 53,34 55,39 50,36 45,39 47,34 43,31 48,31" 
        fill="#000000" 
      />
      
      {/* <!-- Open Academic Book outline --> */}
      <path 
        d="M30,62 C35,57 45,57 50,60 C55,57 65,57 70,62 L70,48 C65,43 55,43 50,46 C45,43 35,43 30,48 Z" 
        fill="none" 
        stroke="hsl(var(--cyan-400, 38 92% 58%))" 
        strokeWidth="3.5" 
        strokeLinecap="round" 
        strokeLinejoin="round"
      />
      <line 
        x1="50" 
        y1="46" 
        x2="50" 
        y2="60" 
        stroke="hsl(var(--cyan-400, 38 92% 58%))" 
        strokeWidth="3.5" 
        strokeLinecap="round"
      />
    </svg>
  );
}

import React from 'react';
import logo from '../../assets/genesisos-wordmark.svg';

export default function Logo({ size = 32, className = '' }) {
  const fontSize = typeof size === 'number' ? size * 0.85 : size;
  return (
    <div 
      className={`neu-logo-container ${className}`}
      style={{ fontSize: `${fontSize}px` }}
    >
      <span className="neu-logo-text">
        <span className="neu-logo-genesis">Genesis</span>
        <span className="neu-logo-os">Os</span>
      </span>
    </div>
  );
}


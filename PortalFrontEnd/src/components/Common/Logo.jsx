import React from 'react';
import logo from '../../assets/genesisos-wordmark.svg';

export default function Logo({ size = 32, className = '' }) {
  return (
    <img 
      src={logo} 
      alt="GenesisOs Logo" 
      height={size} 
      className={`brand-logo-img ${className}`}
      style={{ objectFit: 'contain', height: size, width: 'auto' }}
    />
  );
}


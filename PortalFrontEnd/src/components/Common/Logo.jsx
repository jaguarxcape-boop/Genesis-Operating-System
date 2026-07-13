import React from 'react';
import logo from '../../assets/logo.png';

export default function Logo({ size = 32, className = '' }) {
  return (
    <img 
      src={logo} 
      alt="Genesis OS Logo" 
      width={size} 
      height={size} 
      className={`brand-logo-img ${className}`}
      style={{ objectFit: 'contain' }}
    />
  );
}


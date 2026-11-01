import React from 'react';

const GenesisLogo = ({ width, height = "64px", className = "", theme = "dark" }) => {
    const isLight = theme === 'light';
    const resolvedWidth = width && width !== "auto" ? width : height && height !== "auto"
        ? `${Math.round((250 / 70) * parseFloat(height))}px`
        : "250px";
    const resolvedHeight = height && height !== "auto" ? height : "70px";
    
    // Theme colors
    const pillFill = isLight ? "#ffffff" : "#111827";
    const textFill = isLight ? "#111827" : "#ffffff";
    const shadowLight = isLight ? "#ffffff" : "#1f2937";
    const shadowDark = isLight ? "rgba(0,0,0,0.15)" : "#000000";

    return (
        <svg 
            width={resolvedWidth}
            height={resolvedHeight}
            viewBox="0 0 250 70" 
            fill="none" 
            xmlns="http://www.w3.org/2000/svg"
            className={className}
            style={{ overflow: 'visible', filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.1))' }}
        >
            <defs>
                {/* Neumorphic Shadow Filter */}
                <filter id={`neumorphic-pill-${theme}`} x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="3" dy="3" stdDeviation="4" floodColor={shadowDark} floodOpacity={isLight ? "1" : "0.6"} />
                    <feDropShadow dx="-3" dy="-3" stdDeviation="4" floodColor={shadowLight} floodOpacity={isLight ? "1" : "0.5"} />
                </filter>
                
                {/* Modern Gradient for "OS" */}
                <linearGradient id="os-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ec4899" />
                    <stop offset="100%" stopColor="#8b5cf6" />
                </linearGradient>
            </defs>

            {/* Background pill (Neumorphic) */}
            <rect 
                x="5" y="5" 
                width="240" height="60" 
                rx="30" 
                fill={pillFill} 
                filter={`url(#neumorphic-pill-${theme})`}
            />

            {/* Text */}
            <text 
                x="125" y="46" 
                fontFamily="system-ui, -apple-system, sans-serif" 
                fontWeight="800" 
                fontSize="32" 
                letterSpacing="-0.5"
                textAnchor="middle"
                fill={textFill}
            >
                Genesis<tspan fill="url(#os-gradient)">Os</tspan>
            </text>
        </svg>
    );
};

export default GenesisLogo;

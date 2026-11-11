import React from 'react';

/**
 * MetricCard — KPI / stat card.
 * Visual hierarchy:
 *   30% structured card surface (bordered, raised)
 *   10% vibrant glowing accent (icon glow + optional accent border + glow orb)
 */
export default function MetricCard({
  label,
  value,
  icon: Icon,
  trend,
  trendDirection = 'neutral', // 'up' | 'down' | 'neutral'
  accent = false,
  spark = false,
  className = '',
}) {
  const trendMap = {
    up: 'st-metric__trend--up',
    down: 'st-metric__trend--down',
    neutral: 'st-metric__trend--neutral',
  };

  return (
    <div
      className={`st-metric ${accent ? 'st-metric--accent' : ''} ${className}`}
    >
      <div className="st-metric__body">
        <div className="st-metric__label">
          {Icon && <Icon size={16} strokeWidth={2} />}
          <span>{label}</span>
        </div>
        <div className="st-metric__value">{value}</div>
        {trend && (
          <div className={`st-metric__trend ${trendMap[trendDirection]}`}>
            {trendDirection === 'up' && <span>▲</span>}
            {trendDirection === 'down' && <span>▼</span>}
            <span>{trend}</span>
          </div>
        )}
        {spark && <div className="st-metric__spark" aria-hidden="true" />}
      </div>
    </div>
  );
}

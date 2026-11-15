import { TrendingUp, TrendingDown } from 'lucide-react';

export default function StatCard({ label, value, trend, trendLabel, icon, iconColor }) {
  const isPositive = trend && trend > 0;
  const TrendIcon = isPositive ? TrendingUp : TrendingDown;

  return (
    <article className="glass-card stat-card">
      <div className="stat-icon" style={{ color: iconColor || 'var(--accent-emerald)' }}>
        {icon}
      </div>
      <div className="stat-info">
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
        {trend !== undefined && (
          <div className={`stat-trend ${isPositive ? 'positive' : 'negative'}`}>
            <TrendIcon size={14} aria-hidden="true" />
            <span>{Math.abs(trend)}%</span>
            {trendLabel && <span className="stat-label">{trendLabel}</span>}
          </div>
        )}
      </div>
    </article>
  );
}
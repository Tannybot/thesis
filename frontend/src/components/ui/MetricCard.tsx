import type { ComponentType, CSSProperties } from 'react';
import AnimatedValue from './AnimatedValue';

type MetricCardProps = {
  label: string;
  value: number | string;
  icon: ComponentType<{ size?: number }>;
  tone?: string;
  visual?: 'livestock' | 'verified' | 'records' | 'activity';
};

export default function MetricCard({ label, value, icon: Icon, tone = 'var(--emerald)', visual = 'activity' }: MetricCardProps) {
  return (
    <div
      className="ui-card animate-in metric-card-shell"
      data-visual={visual}
      style={{ '--metric-tone': tone } as CSSProperties}
    >
      <div className="ui-card-body metric-card">
        <div className="metric-card-header">
          <div className="metric-card-icon">
            <Icon size={22} />
          </div>
        </div>
        <div>
          <p className="metric-card-value"><AnimatedValue value={value} /></p>
          <p className="metric-card-label">{label}</p>
        </div>
      </div>
    </div>
  );
}

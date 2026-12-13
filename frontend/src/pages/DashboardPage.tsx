import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  HeartPulse,
  PawPrint,
  Syringe,
  Sun,
  Users,
  PlusCircle,
  ClipboardList,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  type BarShapeProps,
} from 'recharts';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import type { ActivityItem, DashboardStats } from '@/types';
import CollapsibleText from '@/components/ui/CollapsibleText';
import { Card, SectionTitle } from '@/components/ui/Card';
import PageSkeleton from '@/components/ui/PageSkeleton';

const COLORS = ['var(--ink-chart)', '#26cfbf', '#178bea', '#9ec9fe', '#f8ad59', '#9875dc'];
const tooltipStyle = {
  background: '#22232a', border: 'none', borderRadius: 12, color: '#fff',
  fontSize: 12, padding: '10px 14px', boxShadow: '0 8px 20px #10182824',
};
const tooltipProps = { contentStyle: tooltipStyle, itemStyle: { color: '#fff' }, cursor: false };

function ShareCard({ title, count, total, active = false }: {
  title: string; count: number; total: number; active?: boolean;
}) {
  const percent = total ? Math.round(count / total * 100) : 0;
  return (
    <Card className={active ? 'share-card active-share' : 'share-card new-share'}>
      <h2>{title}{active ? <PawPrint size={17} /> : <span><CalendarDays size={13} />30 days</span>}</h2>
      <div className="share-reading">
        <strong>{active ? percent + '%' : count}</strong>
        <span>{active ? count + ' active' : percent + '% of herd'}</span>
      </div>
      <div className="share-track" aria-hidden="true"><div style={{ width: percent + '%' }} /></div>
    </Card>
  );
}

function HealthBar({ x, y, width, height, fill }: BarShapeProps) {
  const radius = Math.min(12, width / 2, height / 2);
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx={radius} fill={fill} />
      <rect x={x} y={y} width={width} height={height * 0.32} rx={radius} fill="url(#health-stripes)" />
    </g>
  );
}

export default function DashboardPage() {
  const { isAdmin, user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [healthData, setHealthData] = useState<{ monthly_records: { month: string; count: number }[] } | null>(null);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [healthError, setHealthError] = useState('');
  const [activityError, setActivityError] = useState('');

  useEffect(() => {
    loadDashboard();
  }, []);

  async function loadDashboard() {
    setError('');
    setHealthError('');
    setActivityError('');
    try {
      const [statsRes, healthRes, activityRes] = await Promise.allSettled([
        api.get<DashboardStats>('/dashboard/stats'),
        api.get<{ monthly_records: { month: string; count: number }[] }>('/dashboard/health-overview'),
        api.get<ActivityItem[]>('/dashboard/recent-activity'),
      ]);
      if (statsRes.status === 'fulfilled') setStats(statsRes.value.data);
      else setError('Could not load dashboard statistics. Please try again later.');
      if (healthRes.status === 'fulfilled') setHealthData(healthRes.value.data);
      else setHealthError('Could not load health records.');
      if (activityRes.status === 'fulfilled') setActivities(activityRes.value.data);
      else setActivityError('Could not load recent activity.');
    } catch (err) {
      console.error('Failed to load dashboard', err);
      setError('Could not load the dashboard. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return <PageSkeleton variant="dashboard" />;
  }

  if (!stats) return <div className="empty-state glass-card" role="alert">{error}</div>;

  const pendingRecords = stats.health_alerts + stats.upcoming_vaccinations;
  const activePercent = stats.total_animals > 0 ? Math.round((stats.active_animals / stats.total_animals) * 100) : 0;
  const monthlyHealthTotal = healthData?.monthly_records.reduce((total, month) => total + month.count, 0) ?? 0;
  const statusBalance = [
    { label: 'Active', value: stats.active_animals, color: '#26cfbf' },
    { label: 'Sold', value: stats.sold_animals, color: '#178bea' },
    { label: 'Deceased', value: stats.deceased_animals, color: '#a3cafd' },
    { label: 'Other', value: stats.total_animals - stats.active_animals - stats.sold_animals - stats.deceased_animals, color: '#acb4c4' },
  ].filter((item) => item.value > 0);
  const quickActions = isAdmin ? [
    { label: 'Monitor Animals', to: '/animals', icon: PawPrint },
    { label: 'Review Health', to: '/health-records', icon: HeartPulse },
    { label: 'Vaccination Queue', to: '/vaccinations', icon: Syringe },
    { label: 'Manage Users', to: '/users', icon: Users },
  ] : [
    { label: 'Animals', to: '/animals', icon: PlusCircle },
    { label: 'Review Health', to: '/health-records', icon: HeartPulse },
    { label: 'Vaccination Queue', to: '/vaccinations', icon: Syringe },
    { label: 'Trace Movements', to: '/supply-chain', icon: ClipboardList },
  ];
  const eventsByDay = new Map<string, number>();
  for (const activity of activities) {
    const day = activity.date.slice(0, 10);
    eventsByDay.set(day, (eventsByDay.get(day) ?? 0) + 1);
  }
  const eventTrend = Array.from(eventsByDay, ([day, count]) => ({ day, count })).reverse();

  const mobileStats = [
    { label: 'Active animals', value: stats.active_animals, note: `${activePercent}% of herd`, visual: 'ring', icon: PawPrint },
    { label: 'Needs attention', value: pendingRecords, note: 'Alerts and vaccinations', visual: 'gauge', icon: HeartPulse },
    { label: 'Recent events', value: activities.length, note: 'Latest herd activity', visual: 'bars', icon: Activity },
    { label: isAdmin ? 'New animals' : 'Due vaccinations', value: isAdmin ? stats.recent_registrations : stats.upcoming_vaccinations, note: isAdmin ? 'Last 30 days' : 'Upcoming doses', visual: 'sun', icon: isAdmin ? Sun : Syringe },
  ];

  return (
    <div className="page-shell dashboard-page">
      <div className="dashboard-mobile-summary">
        <p className="dashboard-mobile-greeting">Good Day! <strong>{user?.full_name?.trim() || 'User'}</strong></p>
        <h1>{stats.total_animals}</h1>
        <p>Total animals <span aria-hidden="true">•</span> All time</p>
      </div>
      <div className="dashboard-mobile-stats">
        {mobileStats.map((item) => (
          <div className="mobile-stat-card" key={item.label}>
            <p className="mobile-stat-label">{item.label}</p>
            <div className={`mobile-stat-visual mobile-stat-${item.visual}`} style={{ '--mobile-progress': `${activePercent}%` } as CSSProperties} aria-hidden="true">
              {item.visual === 'bars' ? <div className="mobile-stat-bars"><i /><i /><i /><i /><i /></div> : <item.icon size={36} />}
            </div>
            <div className="mobile-stat-reading">
              <strong>{item.value}</strong>
              <small>{item.note}</small>
            </div>
          </div>
        ))}
      </div>

      <div className="herd-grid">
        <ShareCard title="Active livestock" count={stats.active_animals} total={stats.total_animals} active />
        <ShareCard title="New registrations" count={stats.recent_registrations} total={stats.total_animals} />

        <Card className="growth-overview">
          <h2>
            {isAdmin ? 'Total animals' : 'My animals'}
            <Link to="/animals" aria-label="View animals"><ArrowUpRight size={18} /></Link>
          </h2>
          <strong>{stats.total_animals}</strong>
          <p>Active animals by growth stage</p>
          {stats.growth_stage_breakdown.length ? (
            <div className="growth-plot">
              <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 220, height: 120 }}>
                <BarChart data={stats.growth_stage_breakdown} margin={{ top: 10, left: 0, right: 0, bottom: 0 }}>
                  <XAxis dataKey="stage" hide />
                  <Tooltip {...tooltipProps} />
                  <Bar dataKey="count" name="Animals" fill="#fff" radius={[20, 20, 20, 20]} maxBarSize={36} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
              <div className="growth-labels">
                {stats.growth_stage_breakdown.map(({ stage, count }, index) => (
                  <span key={index} title={stage + ' · ' + count}>{stage}</span>
                ))}
              </div>
            </div>
          ) : <div className="plot-empty">No active animals yet</div>}
        </Card>

        <Card className="status-overview">
          <h2>Herd status<Link to="/animals">View animals <ArrowUpRight size={14} /></Link></h2>
          {statusBalance.length ? (
            <div className="breakdown">
              <div className="status-stack" aria-hidden="true">
                {statusBalance.map(item => <i key={item.label} style={{ flexGrow: item.value, background: item.color }} />)}
              </div>
              <ul>
                {statusBalance.map(item => (
                  <li key={item.label}>
                    <i style={{ background: item.color }} />{item.label}
                    <small>{Math.round(item.value / stats.total_animals * 100)}%</small>
                    <b>{item.value}</b>
                  </li>
                ))}
              </ul>
            </div>
          ) : <div className="plot-empty">No status data yet</div>}
        </Card>

        <Card className="species-overview">
          <h2>Species distribution<span>{stats.species_breakdown.length} species</span></h2>
          {stats.species_breakdown.length ? (
            <div className="breakdown">
              <div className="species-plot">
                <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 120, height: 120 }}>
                  <PieChart>
                    <Pie data={stats.species_breakdown} dataKey="count" nameKey="species" startAngle={90} endAngle={-270}
                      outerRadius="98%" innerRadius="73%" paddingAngle={4} cornerRadius={6} stroke="none" isAnimationActive={false}>
                      {stats.species_breakdown.map((item, i) => <Cell key={item.species} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip {...tooltipProps} allowEscapeViewBox={{ x: true }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul>
                {stats.species_breakdown.map((item, i) => (
                  <li key={item.species}><i style={{ background: COLORS[i % COLORS.length] }} />{item.species}<b>{item.count}</b></li>
                ))}
              </ul>
            </div>
          ) : <div className="plot-empty">No species data yet</div>}
        </Card>

        <Card className="attention-overview">
          <h2>Needs attention<HeartPulse size={17} /></h2>
          <div className="attention-counts">
            <strong>{pendingRecords}</strong>
            <div>
              <Link to="/health-records">{stats.health_alerts} health alerts</Link>
              <Link to="/vaccinations">{stats.upcoming_vaccinations} vaccinations due</Link>
            </div>
          </div>
        </Card>

        <Card className="health-overview">
          <h2>Monthly health records<Link to="/health-records">View records <ArrowUpRight size={14} /></Link></h2>
          {healthError ? <div className="plot-empty" role="alert">{healthError}</div> : healthData?.monthly_records.length ? (
            <>
              <p>{monthlyHealthTotal} records added in the last 180 days</p>
              <div className="health-plot">
                <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 520, height: 160 }}>
                  <BarChart data={healthData.monthly_records} margin={{ top: 12, bottom: 0, left: 0, right: 0 }}>
                    <defs>
                      <pattern id="health-stripes" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-55)">
                        <rect width="3.5" height="5" fill="var(--panel)" />
                      </pattern>
                    </defs>
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tickMargin={10} tick={{ fontSize: 11 }}
                      tickFormatter={(month: string) => /^\d{4}-\d{2}$/.test(month)
                        ? new Date(month + '-01T00:00:00').toLocaleString('en', { month: 'short' }) : month} />
                    <Tooltip {...tooltipProps} />
                    <Bar name="Records" dataKey="count" fill="#a3cbfc" maxBarSize={58} shape={HealthBar}
                      activeBar={props => <HealthBar {...props} fill="#1687e7" />} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : <div className="plot-empty">No health records yet</div>}
        </Card>

        <Card className="events-overview">
          <h2>Recent events<Activity size={17} /></h2>
          {activityError ? <div className="plot-empty">Activity unavailable</div> : (
            <>
              <strong>{activities.length}</strong>
              <p>Events by date</p>
              {eventTrend.length ? (
                <div className="event-plot">
                  <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 220, height: 76 }}>
                    <AreaChart data={eventTrend} margin={{ left: 5, right: 5, top: 10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="events-fill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="white" stopOpacity=".32" />
                          <stop offset="100%" stopColor="white" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="day" hide />
                      <Tooltip {...tooltipProps} />
                      <Area type="monotone" dataKey="count" name="Events" stroke="#fff" strokeWidth={2} fill="url(#events-fill)"
                        dot={{ r: 3, fill: '#fff' }} isAnimationActive={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                  <div><span>{eventTrend[0].day}</span>{eventTrend.length > 1 && <span>{eventTrend[eventTrend.length - 1].day}</span>}</div>
                </div>
              ) : <div className="plot-empty">No recent events</div>}
            </>
          )}
        </Card>

        <Card className="activity-overview">
          <SectionTitle icon={<Activity size={20} style={{ color: 'var(--emerald)' }} />} title="Recent Activity" />
          <div className="activity-list activity-list-tall">
            {activityError ? <div className="empty-state" role="alert">{activityError}</div> : activities.length > 0 ? (
              activities.slice(0, 10).map((activity, i) => (
                <div key={i} className="activity-row">
                  <span
                    className="activity-dot"
                    style={{
                      background:
                        activity.type === 'registration' ? 'var(--emerald)' :
                        activity.type === 'health' ? 'var(--amber)' :
                        activity.type === 'movement' ? 'var(--cyan)' : 'var(--indigo)',
                    }}
                  />
                  <div className="min-w-0">
                    <p className="activity-title">{activity.title}</p>
                    <p className="activity-copy">
                      <CollapsibleText text={activity.description} collapsedLength={92} />
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state"><Activity size={36} /> No recent activity</div>
            )}
          </div>
        </Card>

        <Card className="quick-overview">
          <h2>Quick actions</h2>
          <div className="workflow-list">
            {quickActions.map(action => (
              <Link key={action.label} to={action.to} className="workflow-link">
                <action.icon size={17} />
                <span>{action.label}</span>
                {action.to === '/users' && <b>{stats.total_users ?? 0} users</b>}
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

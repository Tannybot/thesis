import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  HeartPulse,
  PawPrint,
  ShieldCheck,
  Syringe,
  Sun,
  Users,
  PlusCircle,
  ClipboardList,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import type { ActivityItem, DashboardStats } from '@/types';
import CollapsibleText from '@/components/ui/CollapsibleText';
import { Card, SectionTitle } from '@/components/ui/Card';
import MetricCard from '@/components/ui/MetricCard';
import PageHeader from '@/components/ui/PageHeader';
import PageSkeleton from '@/components/ui/PageSkeleton';

const COLORS = ['var(--emerald)', 'var(--cyan)', 'var(--indigo)', 'var(--amber)', 'var(--rose)', 'var(--violet)'];

const tooltipStyle = {
  background: 'var(--panel)',
  border: '1px solid var(--line)',
  borderRadius: '9px',
  color: 'var(--text)',
  padding: '12px 14px',
  boxShadow: 'var(--shadow)',
};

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
    { label: 'Active', value: stats.active_animals, color: 'var(--emerald)' },
    { label: 'Sold', value: stats.sold_animals, color: 'var(--amber)' },
    { label: 'Deceased', value: stats.deceased_animals, color: 'var(--rose)' },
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
  const statCards = isAdmin ? [
    { label: 'Total Animals', value: stats.total_animals, icon: PawPrint, tone: 'var(--emerald)', visual: 'livestock' as const },
    { label: 'Active Animals', value: stats.active_animals, icon: ShieldCheck, tone: 'var(--cyan)', visual: 'verified' as const },
    { label: 'Alerts & Due', value: pendingRecords, icon: AlertTriangle, tone: 'var(--amber)', visual: 'records' as const },
    { label: 'Recent Events', value: activities.length, icon: Activity, tone: 'var(--indigo)', visual: 'activity' as const },
  ] : [
    { label: 'My Animals', value: stats.total_animals, icon: PawPrint, tone: 'var(--emerald)', visual: 'livestock' as const },
    { label: 'Active Livestock', value: stats.active_animals, icon: Activity, tone: 'var(--cyan)', visual: 'verified' as const },
    { label: 'Health Alerts', value: stats.health_alerts, icon: AlertTriangle, tone: 'var(--amber)', visual: 'records' as const },
    { label: 'Due Vaccinations', value: stats.upcoming_vaccinations, icon: Syringe, tone: 'var(--rose)', visual: 'activity' as const },
  ];
  const mobileStats = [
    { label: 'Active animals', value: stats.active_animals, note: `${activePercent}% of herd`, visual: 'ring', icon: PawPrint },
    { label: 'Needs attention', value: pendingRecords, note: 'Alerts and vaccinations', visual: 'gauge', icon: HeartPulse },
    { label: 'Recent events', value: activities.length, note: 'Latest herd activity', visual: 'bars', icon: Activity },
    { label: isAdmin ? 'New this month' : 'Due vaccinations', value: isAdmin ? stats.recent_registrations : stats.upcoming_vaccinations, note: isAdmin ? 'Animals registered' : 'Upcoming doses', visual: 'sun', icon: isAdmin ? Sun : Syringe },
  ];

  return (
    <div className="page-shell dashboard-page">
      <PageHeader eyebrow={<span className="page-eyebrow">Livestock monitoring</span>} title="Livestock overview" />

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

      <div className="dashboard-bento">
        <section className="page-section dashboard-bento-health">
          <Card className="dashboard-health-card">
            <div className="dashboard-hero-heading">
              <div>
                <span className="dashboard-hero-kicker">Health activity</span>
                <h2>Health records</h2>
                <p>Monthly recorded events</p>
              </div>
              <Link to="/health-records" className="dashboard-hero-link">View records</Link>
            </div>
            {!healthError && healthData && <div className="dashboard-hero-value"><strong>{monthlyHealthTotal}</strong><span>records in overview</span></div>}
            {healthError ? <div className="empty-state" role="alert">{healthError}</div> : healthData && healthData.monthly_records.length > 0 ? (
              <ResponsiveContainer width="100%" height={135}>
                <BarChart data={healthData.monthly_records} margin={{ top: 8, right: 10, left: -22, bottom: 0 }}>
                  <defs>
                    <linearGradient id="healthGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#d4ffd5" stopOpacity={1} />
                      <stop offset="100%" stopColor="#68dba7" stopOpacity={0.72} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(221,255,228,.15)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: '#d4efe0', fontSize: 12 }} axisLine={false} tickLine={false} tickMargin={12} />
                  <YAxis tick={{ fill: '#d4efe0', fontSize: 12 }} axisLine={false} tickLine={false} tickMargin={12} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" fill="url(#healthGradient)" radius={[6, 6, 0, 0]} maxBarSize={50} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="empty-state"><HeartPulse size={38} /> No health records yet</div>
            )}
          </Card>
        </section>

        <section className="page-section dashboard-bento-insight">
          <Card className="dashboard-insight-card">
            <div className="dashboard-insight-copy">
              <span className="dashboard-insight-eyebrow">Livestock status</span>
              <h2>Active livestock</h2>
              <p><strong>{activePercent}%</strong> active across {stats.total_animals} animals</p>
            </div>
            <div className="status-ring" style={{ '--ring-value': `${activePercent}%` } as CSSProperties}>
              <div>
                <strong>{activePercent}%</strong>
                <span>active</span>
              </div>
            </div>
            <div className="status-legend">
              {statusBalance.length > 0 ? statusBalance.map((item) => (
                <span key={item.label}><i style={{ background: item.color }} /> {item.label}: {item.value}</span>
              )) : <span><i /> No status data</span>}
            </div>
            <Link to="/animals" className="dashboard-insight-link">View animals <span aria-hidden="true">↗</span></Link>
          </Card>
        </section>
        <section className="page-section dashboard-bento-metrics">
          <div className="grid-stat-tiles">
            {statCards.map((card) => (
              <MetricCard key={card.label} {...card} />
            ))}
          </div>
        </section>

        <section className="page-section dashboard-bento-activity">
            <Card className="dashboard-activity-card">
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
        </section>

        <section className="page-section dashboard-bento-charts">
          <div className="grid-charts">
            <Card className="dashboard-species-card">
              <SectionTitle icon={<PawPrint size={20} style={{ color: 'var(--emerald)' }} />} title="Species Distribution" />
              {stats.species_breakdown.length > 0 ? (
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={stats.species_breakdown}
                      dataKey="count"
                      nameKey="species"
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      innerRadius={58}
                      paddingAngle={5}
                      isAnimationActive={false}
                      stroke="var(--panel)"
                      strokeWidth={2}
                    >
                      {stats.species_breakdown.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend verticalAlign="top" wrapperStyle={{ paddingBottom: 22, fontSize: 12 }} formatter={(value) => <span style={{ color: 'var(--muted)' }}>{value}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty-state"><PawPrint size={38} /> No species data yet</div>
              )}
            </Card>

            <Card className="dashboard-growth-card">
              <SectionTitle icon={<Activity size={20} style={{ color: 'var(--cyan)' }} />} title="Growth Stages" />
              {stats.growth_stage_breakdown.length > 0 ? (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={stats.growth_stage_breakdown} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                    <defs>
                      <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--cyan)" stopOpacity={1} />
                        <stop offset="100%" stopColor="var(--indigo)" stopOpacity={0.75} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                    <XAxis dataKey="stage" tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={{ stroke: 'var(--line)' }} tickLine={false} tickMargin={12} />
                    <YAxis tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} tickMargin={12} />
                    <Tooltip cursor={{ fill: 'var(--accent-soft)' }} contentStyle={tooltipStyle} />
                    <Bar dataKey="count" fill="url(#barGradient)" radius={[6, 6, 0, 0]} maxBarSize={64} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty-state"><Activity size={38} /> No growth data yet</div>
              )}
            </Card>
          </div>
        </section>

        <section className="page-section dashboard-bento-command">
            <Card className="dashboard-command-card">
              <div className="grid-admin-tiles dashboard-command-tiles">
                {[
                  ...(isAdmin ? [{ label: 'Total Users', value: stats.total_users ?? 0, icon: Users, color: 'var(--indigo)' }] : []),
                  { label: 'New this month', value: stats.recent_registrations, icon: PawPrint, color: 'var(--emerald)' },
                  { label: 'Sold', value: stats.sold_animals, icon: ShieldCheck, color: 'var(--amber)' },
                  { label: 'Deceased', value: stats.deceased_animals, icon: HeartPulse, color: 'var(--rose)' },
                ].map((item) => (
                  <div key={item.label} className="dashboard-mini-card command-stat">
                    <item.icon size={18} style={{ color: item.color }} />
                    <p className="metric-card-value">{item.value}</p>
                    <p className="metric-card-label">{item.label}</p>
                  </div>
                ))}
              </div>

              <div className="dashboard-command-body">
                <div className="dashboard-actions-panel">
                  <h3>Quick actions</h3>
                  <div className="workflow-list">
                    {quickActions.map((action) => (
                      <Link key={action.label} to={action.to} className="workflow-link">
                        <action.icon size={17} />
                        <span>{action.label}</span>
                      </Link>
                    ))}
                  </div>
                </div>

              </div>
            </Card>
        </section>

      </div>
    </div>
  );
}

import { Suspense, useState } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import Sidebar from './Sidebar';
import TopNav from './TopNav';
import PageHeader from '@/components/ui/PageHeader';
import MobileNav from './MobileNav';
import PageSkeleton from '@/components/ui/PageSkeleton';

export default function AppLayout() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="spinner" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  const overview = location.pathname === '/';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className={`app-layout${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <Sidebar collapsed={sidebarCollapsed} onToggleCollapsed={() => setSidebarCollapsed((current) => !current)} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      <TopNav />
      <div className="app-main">
        {overview && (
          <PageHeader>
            <div className="overview-welcome">
              <h1>{greeting}{user?.full_name?.trim() && `, ${user.full_name.trim()}`}</h1>
              <p>HerdScan · Livestock overview</p>
            </div>
          </PageHeader>
        )}

        <main className="app-content" id="main-content" tabIndex={-1}>
          <Suspense fallback={<>{!overview && <PageHeader />}<PageSkeleton /></>}><Outlet /></Suspense>
        </main>
      </div>
      <MobileNav mobileOpen={mobileOpen} onOpenMenu={() => setMobileOpen(true)} />
    </div>
  );
}

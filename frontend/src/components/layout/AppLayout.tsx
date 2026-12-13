import { Suspense, useState } from 'react';
import { Link, Outlet, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import Sidebar from './Sidebar';
import NotificationCenter from './NotificationCenter';
import ProfileMenu from './ProfileMenu';
import SearchCommand from './SearchCommand';
import TopNav from './TopNav';
import MobileNav from './MobileNav';
import PageSkeleton from '@/components/ui/PageSkeleton';
import AppLogo from '@/components/ui/AppLogo';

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
    <div className={`app-layout${sidebarCollapsed ? ' sidebar-collapsed' : ''}${overview ? ' overview-layout' : ''}`}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <Sidebar collapsed={sidebarCollapsed} onToggleCollapsed={() => setSidebarCollapsed((current) => !current)} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      <div className="app-main">
        <header className="app-header">
          <Link to="/" className="top-brand" aria-label="HerdScan overview">
            <AppLogo />
            <span>HerdScan</span>
          </Link>
          <TopNav />
          {overview && (
            <div className="overview-welcome">
              <h1>{greeting}{user?.full_name?.trim() && `, ${user.full_name.trim()}`}</h1>
              <p>HerdScan · Livestock overview</p>
            </div>
          )}
          <div className="top-tools">
            <SearchCommand />
            <NotificationCenter />
            <ProfileMenu />
          </div>
        </header>

        <main className="app-content" id="main-content" tabIndex={-1}>
          <Suspense fallback={<PageSkeleton />}><Outlet /></Suspense>
        </main>
      </div>
      <MobileNav mobileOpen={mobileOpen} onOpenMenu={() => setMobileOpen(true)} />
    </div>
  );
}

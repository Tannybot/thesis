import { useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import AppLogo from '@/components/ui/AppLogo';
import { adminItems, navItems } from './navigation';

export default function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, setMobileOpen }: { collapsed: boolean; onToggleCollapsed: () => void; mobileOpen: boolean; setMobileOpen: Dispatch<SetStateAction<boolean>> }) {
  const { user, isAdmin, logout } = useAuth();

  useEffect(() => {
    if (!mobileOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileOpen(false);
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mobileOpen, setMobileOpen]);

  return (
    <>
      <button
        className="mobile-sidebar-toggle lg:hidden header-action"
        onClick={() => setMobileOpen(true)}
        id="sidebar-toggle"
        aria-label="Open navigation"
        aria-expanded={mobileOpen}
        aria-controls="app-navigation"
      >
        <Menu size={22} />
      </button>

      {mobileOpen && (
        <button
          type="button"
          className="sidebar-backdrop lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        />
      )}

      <aside id="app-navigation" className={`app-sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Primary navigation">
        <div className="brand-block">
          <div className="sidebar-brand-main">
            <div className="brand-mark">
              <AppLogo />
            </div>
            <div className="min-w-0">
              <h1 className="brand-title">HerdScan</h1>
            </div>
          </div>
          <button
            className="sidebar-collapse header-action"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
          </button>
          <button
            className="sidebar-close lg:hidden header-action"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 py-5 overflow-y-auto">
          <p className="nav-section-label">Operations</p>
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setMobileOpen(false)}
              title={collapsed ? item.label : undefined}
            >
              <item.icon size={18} />
              <span>{item.label}</span>
            </NavLink>
          ))}

          {isAdmin && (
            <>
              <div className="mx-5 my-4" style={{ borderTop: '1px solid var(--line)' }} />
              <p className="nav-section-label">Administration</p>
              {adminItems.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                >
                  <item.icon size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </>
          )}
        </nav>

        <div className="sidebar-user">
          <div className="flex items-center gap-3 mb-4 min-w-0">
            <span className="avatar">{user?.full_name?.charAt(0).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white truncate">{user?.full_name}</p>
              <p className="text-xs capitalize" style={{ color: 'var(--muted)' }}>{user?.role_name}</p>
            </div>
            {isAdmin ? <ShieldCheck size={18} style={{ color: 'var(--amber)' }} /> : <Activity size={18} style={{ color: 'var(--cyan)' }} />}
          </div>
          <button onClick={logout} className="nav-item w-full" style={{ margin: 0, color: 'var(--rose)' }} id="logout-btn">
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

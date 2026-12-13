import { Menu } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { navItems } from './navigation';

export default function MobileNav({ mobileOpen, onOpenMenu }: { mobileOpen: boolean; onOpenMenu: () => void }) {
  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      {navItems.slice(0, 3).map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          end={item.path === '/'}
          className={({ isActive }) => `mobile-bottom-link${isActive ? ' active' : ''}`}
        >
          <item.icon size={21} aria-hidden="true" />
          <span>{item.path === '/' ? 'Home' : item.path === '/health-records' ? 'Health' : item.label}</span>
        </NavLink>
      ))}
      <button
        type="button"
        className={`mobile-bottom-link mobile-bottom-more${mobileOpen ? ' active' : ''}`}
        onClick={onOpenMenu}
        aria-label="Open all navigation"
        aria-expanded={mobileOpen}
        aria-controls="app-navigation"
      >
        <Menu size={21} aria-hidden="true" />
        <span>More</span>
      </button>
    </nav>
  );
}

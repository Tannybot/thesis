import { NavLink } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { adminItems, navItems } from './navigation';

export default function TopNav() {
  const { isAdmin } = useAuth();
  return (
    <nav className="top-nav" aria-label="Primary navigation">
      {[...navItems, ...(isAdmin ? adminItems : [])].map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          end={item.path === '/'}
          className={({ isActive }) => `top-nav-link${isActive ? ' active' : ''}`}
        >
          <item.icon size={20} aria-hidden="true" />
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

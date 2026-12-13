import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import NotificationCenter from '@/components/layout/NotificationCenter';
import ProfileMenu from '@/components/layout/ProfileMenu';
import SearchCommand from '@/components/layout/SearchCommand';
import AppLogo from './AppLogo';

type PageHeaderProps = {
  title?: string;
  subtitle?: ReactNode;
  children?: ReactNode;
};

export default function PageHeader({ title, subtitle, children }: PageHeaderProps) {
  return (
    <header className="app-header">
      <Link to="/" className="top-brand" aria-label="HerdScan overview">
        <AppLogo size={32} />
        <span>HerdScan</span>
      </Link>
      {title ? (
        <div className="page-toolbar">
          <div className="page-header">
            <h1 className="page-title">{title}</h1>
            {subtitle && <p className="page-subtitle">{subtitle}</p>}
          </div>
          {children}
        </div>
      ) : children}
      <div className="top-tools">
        <SearchCommand />
        <NotificationCenter />
        <ProfileMenu />
      </div>
    </header>
  );
}

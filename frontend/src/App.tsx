/* Main App — React Router setup with auth-protected routes */
import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from '@/hooks/AuthProvider';
import AppLayout from '@/components/layout/AppLayout';
import LoginPage from '@/pages/LoginPage';
import PageSkeleton from '@/components/ui/PageSkeleton';
import AppErrorBoundary from '@/components/ui/AppErrorBoundary';
import NotFoundPage from '@/pages/NotFoundPage';

const Register = lazy(() => import('@/pages/Register'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const AnimalsPage = lazy(() => import('@/pages/AnimalsPage'));
const AnimalDetailPage = lazy(() => import('@/pages/AnimalDetailPage'));
const PublicTracePage = lazy(() => import('@/pages/PublicTracePage'));
const HealthRecordsPage = lazy(() => import('@/pages/HealthRecordsPage'));
const TreatmentsPage = lazy(() => import('@/pages/TreatmentsPage'));
const VaccinationsPage = lazy(() => import('@/pages/VaccinationsPage'));
const SupplyChainPage = lazy(() => import('@/pages/SupplyChainPage'));
const UsersPage = lazy(() => import('@/pages/UsersPage'));

function AppRoutes() {
  const location = useLocation();
  return (
    <AppErrorBoundary key={location.pathname}>
      <Suspense fallback={<div className="route-loading"><PageSkeleton /></div>}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<Register />} />
          <Route path="/trace/:token" element={<PublicTracePage />} />
          <Route element={<AppLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/animals" element={<AnimalsPage />} />
            <Route path="/animals/:id" element={<AnimalDetailPage />} />
            <Route path="/health-records" element={<HealthRecordsPage />} />
            <Route path="/treatments" element={<TreatmentsPage />} />
            <Route path="/vaccinations" element={<VaccinationsPage />} />
            <Route path="/supply-chain" element={<SupplyChainPage />} />
            <Route path="/users" element={<UsersPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </AppErrorBoundary>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

/* Main App — React Router setup with auth-protected routes */
import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '@/hooks/AuthProvider';
import AppLayout from '@/components/layout/AppLayout';
import LoginPage from '@/pages/LoginPage';
import PageSkeleton from '@/components/ui/PageSkeleton';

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

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<div className="route-loading"><PageSkeleton /></div>}>
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<Register />} />
            <Route path="/trace/:token" element={<PublicTracePage />} />

            {/* Protected routes */}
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

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

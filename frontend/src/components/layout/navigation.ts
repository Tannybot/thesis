import { Heart, LayoutDashboard, PawPrint, Pill, Syringe, Truck, Users } from 'lucide-react';

export const navItems = [
  { path: '/', label: 'Overview', icon: LayoutDashboard },
  { path: '/animals', label: 'Animals', icon: PawPrint },
  { path: '/health-records', label: 'Health Records', icon: Heart },
  { path: '/treatments', label: 'Treatments', icon: Pill },
  { path: '/vaccinations', label: 'Vaccinations', icon: Syringe },
  { path: '/supply-chain', label: 'Supply Chain', icon: Truck },
];

export const adminItems = [
  { path: '/users', label: 'Users', icon: Users },
];

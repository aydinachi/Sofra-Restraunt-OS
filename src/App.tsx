import React, { useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LayoutShell, NavDestination, ROLE_NAV_CONFIG } from './components/LayoutShell';
import { AppProvider, useApp } from './context/AppContext';
import { t } from './i18n/translations';
import { AccountantDashboard } from './views/AccountantDashboard';
import { CustomerPortal } from './views/CustomerPortal';
import { KitchenDisplay } from './views/KitchenDisplay';
import { OwnerDashboard } from './views/OwnerDashboard';
import { WaiterDashboard } from './views/WaiterDashboard';

const RoleWorkspace: React.FC = () => {
  const { activeRole, currentUser, language, orders, inventory, complaints, isLoadingData } = useApp();

  const navItems: NavDestination[] = useMemo(() => {
    const activeOrdersCount = orders.filter(
      (o) => !['completed', 'cancelled'].includes(o.status)
    ).length;
    const myActiveOrdersCount = orders.filter(
      (o) => o.customerId === currentUser.uid && !['completed', 'cancelled'].includes(o.status)
    ).length;
    const readyCount = orders.filter((o) => o.status === 'ready').length;
    const newKdsCount = orders.filter((o) => o.status === 'new').length;
    const lowStockCount = inventory.filter((i) => i.currentStock <= i.minThreshold).length;
    const openComplaints = complaints.filter((c) => c.status !== 'resolved').length;

    if (activeRole === 'customer') {
      return [
        { id: 'menu', label: t(language, 'nav_menu'), icon: ROLE_NAV_CONFIG.UtensilsCrossed },
        {
          id: 'orders',
          label: t(language, 'nav_orders'),
          icon: ROLE_NAV_CONFIG.ClipboardList,
          badgeCount: myActiveOrdersCount,
        },
        {
          id: 'reservations',
          label: t(language, 'nav_reservations'),
          icon: ROLE_NAV_CONFIG.CalendarClock,
        },
        {
          id: 'feedback',
          label: t(language, 'nav_feedback'),
          icon: ROLE_NAV_CONFIG.MessageSquareHeart,
        },
      ];
    }

    if (activeRole === 'waiter') {
      return [
        { id: 'tables', label: t(language, 'nav_tables'), icon: ROLE_NAV_CONFIG.LayoutDashboard },
        { id: 'pos', label: t(language, 'nav_pos'), icon: ROLE_NAV_CONFIG.UtensilsCrossed },
        {
          id: 'orders',
          label: t(language, 'nav_orders'),
          icon: ROLE_NAV_CONFIG.ClipboardList,
          badgeCount: readyCount > 0 ? readyCount : activeOrdersCount,
        },
        { id: 'history', label: t(language, 'nav_history'), icon: ROLE_NAV_CONFIG.Receipt },
      ];
    }

    if (activeRole === 'chef') {
      return [
        {
          id: 'kds',
          label: t(language, 'nav_kds'),
          icon: ROLE_NAV_CONFIG.ChefHat,
          badgeCount: newKdsCount,
        },
        {
          id: 'stock',
          label: t(language, 'nav_stock'),
          icon: ROLE_NAV_CONFIG.Package,
          badgeCount: lowStockCount,
        },
      ];
    }

    if (activeRole === 'owner') {
      return [
        { id: 'overview', label: t(language, 'nav_overview'), icon: ROLE_NAV_CONFIG.LayoutDashboard },
        {
          id: 'orders',
          label: t(language, 'nav_orders'),
          icon: ROLE_NAV_CONFIG.ClipboardList,
          badgeCount: activeOrdersCount,
        },
        { id: 'menuMgmt', label: t(language, 'nav_menuMgmt'), icon: ROLE_NAV_CONFIG.UtensilsCrossed },
        {
          id: 'stock',
          label: t(language, 'nav_stock'),
          icon: ROLE_NAV_CONFIG.Package,
          badgeCount: lowStockCount,
        },
        {
          id: 'reservations',
          label: t(language, 'nav_reservations'),
          icon: ROLE_NAV_CONFIG.CalendarClock,
        },
        {
          id: 'feedback',
          label: t(language, 'nav_feedback'),
          icon: ROLE_NAV_CONFIG.MessageSquareHeart,
          badgeCount: openComplaints,
        },
        { id: 'analytics', label: t(language, 'nav_analytics'), icon: ROLE_NAV_CONFIG.TrendingUp },
        { id: 'team', label: t(language, 'nav_team'), icon: ROLE_NAV_CONFIG.Users },
      ];
    }

    // Accountant
    return [
      { id: 'ledger', label: t(language, 'nav_ledger'), icon: ROLE_NAV_CONFIG.FileSpreadsheet },
      { id: 'reports', label: t(language, 'nav_reports'), icon: ROLE_NAV_CONFIG.Receipt },
    ];
  }, [activeRole, currentUser.uid, language, orders, inventory, complaints]);

  const [activeTab, setActiveTab] = useState<string>(navItems[0]?.id || 'menu');

  // Reset to role's home tab when switching roles
  useEffect(() => {
    setActiveTab(navItems[0]?.id || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRole]);

  // Ensure activeTab always belongs to the activeRole's permitted routes
  useEffect(() => {
    if (!navItems.some((item) => item.id === activeTab)) {
      setActiveTab(navItems[0]?.id || '');
    }
  }, [navItems, activeTab]);

  return (
    <LayoutShell activeTab={activeTab} onSelectTab={setActiveTab} navItems={navItems}>
      {isLoadingData ? (
        <div className="space-y-4">
          <div className="h-36 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />
            <div className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />
            <div className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />
          </div>
        </div>
      ) : (
        <>
          {activeRole === 'customer' && (
            <CustomerPortal activeTab={activeTab} onSelectTab={setActiveTab} />
          )}
          {activeRole === 'waiter' && (
            <WaiterDashboard activeTab={activeTab} onSelectTab={setActiveTab} />
          )}
          {activeRole === 'chef' && <KitchenDisplay activeTab={activeTab} />}
          {activeRole === 'owner' && (
            <OwnerDashboard activeTab={activeTab} onSelectTab={setActiveTab} />
          )}
          {activeRole === 'accountant' && (
            <AccountantDashboard activeTab={activeTab} />
          )}
        </>
      )}
    </LayoutShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RoleWorkspace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}

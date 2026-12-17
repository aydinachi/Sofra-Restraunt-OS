import React, { useState } from 'react';
import {
  Bell,
  CalendarClock,
  ChefHat,
  ClipboardList,
  Database,
  FileSpreadsheet,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu as MenuIcon,
  MessageSquareHeart,
  MoreHorizontal,
  Package,
  Receipt,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getRoleLabel, LANGUAGES, t } from '../i18n/translations';
import { UserRole } from '../types/models';
import { LanguageFlag } from './LanguageFlag';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';

export interface NavDestination {
  id: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  badgeCount?: number;
}

interface LayoutShellProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  navItems: NavDestination[];
  children: React.ReactNode;
}

const ALL_ROLES: UserRole[] = ['customer', 'waiter', 'chef', 'owner', 'accountant'];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeTab,
  onSelectTab,
  navItems,
  children,
}) => {
  const {
    mode,
    currentUser,
    activeRole,
    actualRole,
    language,
    setLanguage,
    switchDemoRole,
    previewRoleAsOwner,
    loginWithGoogle,
    logout,
    resetDemoData,
    seedDemoToCloud,
    hasSeededCloud,
    notifications,
    markNotificationRead,
    queuedOpsCount,
    toastMessage,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const relevantNotifs = notifications.filter(
    (n) => n.targetRole === activeRole || n.targetUserId === currentUser.uid
  );
  const unreadCount = relevantNotifs.filter((n) => !n.isRead).length;

  const canSwitchRoles = mode === 'demo' || actualRole === 'owner';

  const handleRoleChange = (role: UserRole) => {
    if (mode === 'demo') {
      switchDemoRole(role);
    } else if (actualRole === 'owner') {
      previewRoleAsOwner(role);
    }
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-800 text-white shrink-0">
            <UtensilsCrossed className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            {t(language, 'appName')}
          </span>
        </div>

        {/* Role & Workspace Switcher for Demo / Owner */}
        {canSwitchRoles && (
          <div className="border-b border-slate-200 p-4">
            <label
              htmlFor="desktop-role-select"
              className="block text-xs font-medium text-slate-500 mb-1.5"
            >
              {mode === 'demo' ? t(language, 'demoSandbox') : t(language, 'workspaceView')}
            </label>
            <select
              id="desktop-role-select"
              value={activeRole}
              onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-emerald-700 focus:outline-none"
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {getRoleLabel(r, language)}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-emerald-800 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums font-semibold ${
                      isActive ? 'text-emerald-100' : 'text-emerald-800'
                    }`}
                  >
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Sidebar Account & Language */}
        <div className="border-t border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              {t(language, 'languageLabel')}
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLanguage(l.code)}
                  title={l.label}
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    language === l.code
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <LanguageFlag code={l.code} className="h-3 w-4.5 rounded-[2px] shrink-0" />
                  <span>{l.short}</span>
                </button>
              ))}
            </div>
          </div>

          {mode === 'cloud' && actualRole === 'owner' && !hasSeededCloud && (
            <button
              type="button"
              onClick={seedDemoToCloud}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition-colors cursor-pointer"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{t(language, 'seedCloudData')}</span>
            </button>
          )}

          {mode === 'demo' && (
            <button
              type="button"
              onClick={resetDemoData}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t(language, 'resetDemoData')}</span>
            </button>
          )}

          <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {currentUser.displayName}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {getRoleLabel(activeRole, language)} ·{' '}
                {mode === 'cloud' ? t(language, 'liveCloud') : t(language, 'demoSandbox')}
              </p>
            </div>
            {mode === 'cloud' ? (
              <button
                type="button"
                onClick={logout}
                title={t(language, 'signOut')}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={loginWithGoogle}
                title={t(language, 'signInGoogle')}
                className="flex h-9 px-2.5 items-center gap-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Google</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top Header Bar (Clean 3-Zone Contract) */}
        <header className="no-print sticky top-0 z-30 h-14 pt-safe border-b border-slate-200 bg-white/95 backdrop-blur-sm px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand / Context */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t(language, 'openNavigation')}
              className="lg:hidden flex h-11 w-11 -ml-1.5 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
            <span className="font-display text-base font-bold text-slate-900 whitespace-nowrap truncate">
              <span className="sm:hidden">{t(language, 'appName')}</span>
              <span className="hidden sm:inline">{t(language, 'restaurantTag')}</span>
            </span>
          </div>

          {/* Zone 2: Quick Mode Context */}
          <div className="hidden md:flex items-center gap-4 text-xs text-slate-500 whitespace-nowrap">
            <span>{getRoleLabel(activeRole, language)}</span>
            <span aria-hidden="true">·</span>
            <span>{mode === 'cloud' ? t(language, 'liveCloud') : t(language, 'demoSandbox')}</span>
          </div>

          {/* Zone 3: Actions (Notifications, Install PWA on tablet/desktop) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label={t(language, 'notificationsTitle')}
                aria-expanded={notifOpen}
                className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-slate-950/25 sm:bg-transparent"
                    onClick={() => setNotifOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="dialog"
                    aria-label={t(language, 'notificationsTitle')}
                    className="fixed inset-x-3 top-[62px] z-50 sm:inset-x-auto sm:right-4 lg:right-6 sm:top-[62px] sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[min(72dvh,460px)]"
                  >
                    <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 bg-slate-50/70 shrink-0">
                      <span className="text-xs font-bold text-slate-900">
                        {t(language, 'notificationsTitle')} ({unreadCount})
                      </span>
                      <div className="flex items-center gap-2">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              relevantNotifs
                                .filter((n) => !n.isRead)
                                .forEach((n) => markNotificationRead(n.id));
                            }}
                            className="text-xs font-semibold text-emerald-800 hover:text-emerald-900 px-2 py-1 rounded-lg hover:bg-emerald-50 cursor-pointer"
                          >
                            {t(language, 'markAllRead')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          aria-label={t(language, 'close')}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto overscroll-contain p-2 divide-y divide-slate-100">
                      {relevantNotifs.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-500">
                          {t(language, 'noNotifications')}
                        </p>
                      ) : (
                        relevantNotifs.slice(0, 12).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markNotificationRead(n.id);
                              setNotifOpen(false);
                            }}
                            className={`w-full text-left py-2.5 px-3 rounded-xl transition-colors cursor-pointer ${
                              n.isRead ? 'opacity-65 hover:bg-slate-50' : 'bg-emerald-50/70 hover:bg-emerald-50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 truncate">
                                {n.title}
                              </span>
                              {!n.isRead && (
                                <span className="text-[10px] font-bold text-emerald-800 shrink-0">
                                  {t(language, 'notifNewBadge')}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600 line-clamp-2 break-words">{n.message}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden sm:flex">
              <PWAInstallButton label={t(language, 'installApp')} />
            </div>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 w-full max-w-7xl mx-auto px-3 py-4 sm:p-6 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Thumb-Zone Navigation) */}
      <nav
        aria-label="Mobile quick navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-flow-col auto-cols-fr min-h-[60px]">
          {(navItems.length > 4 ? navItems.slice(0, 3) : navItems).map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 px-1 min-h-[48px] cursor-pointer ${
                  isActive ? 'text-emerald-800 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-medium truncate max-w-[76px]">
                  {item.label}
                </span>
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span className="absolute top-1.5 right-1/4 rounded-full bg-emerald-700 px-1.5 font-mono text-[9px] font-bold text-white tabular-nums">
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
          {navItems.length > 4 && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-1 min-h-[48px] cursor-pointer ${
                navItems.slice(3).some((n) => n.id === activeTab)
                  ? 'text-emerald-800 font-semibold'
                  : 'text-slate-500'
              }`}
            >
              <MoreHorizontal className="h-5 w-5" />
              <span className="text-[10px] font-medium truncate max-w-[76px]">
                {t(language, 'nav_more')}
              </span>
            </button>
          )}
        </div>
      </nav>

      {/* Mobile Drawer for Role Switcher & Auth */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col p-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <span className="font-display text-lg font-bold text-slate-900">
                {t(language, 'appName')}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain">
              {canSwitchRoles && (
                <div className="py-3.5 border-b border-slate-200">
                  <p className="text-xs font-medium text-slate-500 mb-2">
                    {mode === 'demo' ? t(language, 'demoSandbox') : t(language, 'workspaceRole')}
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {ALL_ROLES.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleRoleChange(r)}
                        className={`text-left rounded-lg px-3 py-2.5 min-h-[42px] text-sm font-medium cursor-pointer ${
                          activeRole === r
                            ? 'bg-emerald-800 text-white'
                            : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {getRoleLabel(r, language)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="py-3 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 min-h-[42px] text-sm font-medium cursor-pointer ${
                        activeTab === item.id
                          ? 'bg-emerald-50 text-emerald-900'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2.5 pb-safe">
              <div className="sm:hidden">
                <PWAInstallButton label={t(language, 'installApp')} fullWidth />
              </div>
              {mode === 'cloud' ? (
                <button
                  type="button"
                  onClick={logout}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 min-h-[44px] text-sm font-medium text-slate-700 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t(language, 'signOut')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={loginWithGoogle}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 min-h-[44px] text-sm font-medium text-white cursor-pointer"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{t(language, 'signInGoogle')}</span>
                </button>
              )}

              {/* Mobile Language Selector with Flags at bottom of hamburger menu */}
              <div className="pt-2.5 border-t border-slate-100">
                <p className="text-xs font-medium text-slate-500 mb-2">
                  {t(language, 'languageLabel')}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {LANGUAGES.map((l) => {
                    const active = language === l.code;
                    return (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() => setLanguage(l.code)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 min-h-[48px] text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-700/20'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <LanguageFlag code={l.code} className="h-4 w-6 rounded-[3px] shadow-2xs shrink-0" />
                        <span className="truncate max-w-full">{l.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="no-print fixed top-16 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-sm z-50 rounded-xl border border-emerald-700/20 bg-emerald-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg text-center sm:text-left"
        >
          {toastMessage}
        </div>
      )}

      <OfflineIndicator
        message={t(language, 'offlineBanner')}
        queuedCount={queuedOpsCount}
        queuedLabel={t(language, 'queuedOps')}
      />
    </div>
  );
};

export const ROLE_NAV_CONFIG = {
  LayoutDashboard,
  UtensilsCrossed,
  ClipboardList,
  CalendarClock,
  MessageSquareHeart,
  ChefHat,
  Package,
  TrendingUp,
  Users,
  FileSpreadsheet,
  Receipt,
  ShieldCheck,
};

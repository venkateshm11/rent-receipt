import type { ReactNode } from 'react';
import {
  Home,
  Users,
  FilePlus2,
  History,
  Settings,
  Building2,
  WifiOff,
  Download,
  LogOut,
  Wifi,
} from 'lucide-react';
import type { AppRoute, OwnerProfile, PropertySettings } from '../types';
import { formatDisplayDate, getCurrentIstDateParts } from '../lib/dateUtils';

const NAV_ITEMS: Array<{ id: AppRoute; label: string; shortLabel: string; icon: typeof Home }> = [
  { id: 'home', label: 'Dashboard', shortLabel: 'Home', icon: Home },
  { id: 'tenants', label: 'Tenants', shortLabel: 'Tenants', icon: Users },
  { id: 'receipts', label: 'Generate Receipt', shortLabel: 'Receipts', icon: FilePlus2 },
  { id: 'history', label: 'Payment History', shortLabel: 'History', icon: History },
  { id: 'settings', label: 'Settings & Backup', shortLabel: 'Settings', icon: Settings },
];

export function AppShell({
  route,
  onNavigate,
  settings,
  owner,
  isOnline,
  canInstall,
  onInstall,
  onSignOut,
  children,
}: {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  settings: PropertySettings;
  owner: OwnerProfile;
  isOnline: boolean;
  canInstall: boolean;
  onInstall: () => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const istToday = getCurrentIstDateParts();

  return (
    <div className="min-h-dvh bg-[#F7F8F6] text-[#17211C] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 border-r border-[#E3E7E3] bg-white z-30">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-[#E3E7E3]">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1B4332] text-white shadow-xs">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p
              className="truncate text-lg font-bold text-[#132E22] leading-tight"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              {settings.propertyName || 'Chennakeshava Nilaya'}
            </p>
            <p className="text-[11px] font-medium text-[#6C7871]">
              {settings.totalFlats} Flats · Rent Manager
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#1B4332] text-white shadow-xs'
                    : 'text-[#4D5952] hover:bg-[#F2F7F4] hover:text-[#1B4332]'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#E3E7E3] p-3 space-y-2">
          <div
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
              isOnline
                ? 'bg-[#F2F7F4] text-[#1B4332]'
                : 'bg-[#FEF6E8] text-[#94560A] border border-[#F3D8B1]'
            }`}
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5 shrink-0" /> : <WifiOff className="h-3.5 w-3.5 shrink-0" />}
            <span>{isOnline ? 'Connected · IST' : 'Offline Mode'}</span>
          </div>

          {canInstall ? (
            <button
              type="button"
              onClick={onInstall}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#1B4332]/25 bg-[#F2F7F4] px-3 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#E8F3EC]"
            >
              <Download className="h-3.5 w-3.5" />
              Install App
            </button>
          ) : null}

          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F7F8F6] px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#17211C]">{owner.name}</p>
              <p className="truncate text-[10px] text-[#6C7871]">{owner.email}</p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign Out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-[#6C7871] hover:bg-white hover:text-[#9B2C2C] transition-colors shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Mobile Sticky Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[#E3E7E3] bg-white/95 backdrop-blur-sm px-4 py-3 pt-safe lg:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1B4332] text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p
                className="truncate text-base font-bold text-[#132E22] leading-tight"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                {settings.propertyName || 'Chennakeshava Nilaya'}
              </p>
              <p className="text-[10px] font-medium text-[#6C7871]">
                {formatDisplayDate(istToday.isoDate)} · IST
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canInstall ? (
              <button
                type="button"
                onClick={onInstall}
                aria-label="Install app"
                className="inline-flex items-center gap-1 rounded-lg border border-[#1B4332]/25 bg-[#F2F7F4] px-2.5 py-1.5 text-[11px] font-semibold text-[#1B4332]"
              >
                <Download className="h-3.5 w-3.5" />
                Install
              </button>
            ) : null}
            {!isOnline ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF6E8] border border-[#F3D8B1] px-2 py-1 text-[10px] font-semibold text-[#94560A]">
                <WifiOff className="h-3 w-3" />
                Offline
              </span>
            ) : null}
          </div>
        </header>

        {/* Global Offline Banner */}
        {!isOnline ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2 border-b border-[#F3D8B1] bg-[#FEF6E8] px-4 py-2 text-xs font-medium text-[#8C4F08]"
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>
              You are offline. Cached records can be viewed, but saving payments or issuing receipts is
              disabled until Firebase reconnects.
            </span>
          </div>
        ) : null}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5 pb-24 sm:px-6 lg:py-7 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[#E3E7E3] bg-white/95 backdrop-blur-sm pb-safe lg:hidden"
      >
        <div className="grid grid-cols-5 h-16 max-w-xl mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  active ? 'text-[#1B4332]' : 'text-[#6C7871] hover:text-[#17211C]'
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-[#E8F3EC]' : 'bg-transparent'
                  }`}
                >
                  <Icon className={`h-4.5 w-4.5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                </span>
                <span className={`text-[10px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Menu, WifiOff, X } from 'lucide-react';
import { useKumbhPark } from '../services/kumbhparkStore';

export type AppRoute =
  | { name: 'home' }
  | { name: 'search'; area?: string; vehicle?: 'all' | 'car' | 'bike'; maxPrice?: string }
  | { name: 'listing'; id: string }
  | { name: 'auth'; mode?: 'login' | 'register' | 'reset'; returnTo?: AppRoute }
  | { name: 'visitor' }
  | { name: 'owner' }
  | { name: 'listing-form'; editId?: string }
  | { name: 'admin' }
  | { name: 'help' }
  | { name: 'error'; code: '403' | '404' | '503'; detail?: string };

interface LayoutProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ currentRoute, onNavigate, children }) => {
  const { currentUser, logout } = useKumbhPark();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const navigateAndClose = (route: AppRoute) => {
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  const navItems: Array<{ label: string; route: AppRoute; active: boolean }> = [
    { label: 'Home', route: { name: 'home' }, active: currentRoute.name === 'home' },
    { label: 'Search Parking', route: { name: 'search' }, active: currentRoute.name === 'search' || currentRoute.name === 'listing' },
    ...(currentUser?.role === 'visitor'
      ? [{ label: 'My Bookings', route: { name: 'visitor' } as AppRoute, active: currentRoute.name === 'visitor' }]
      : []),
    ...(currentUser?.role === 'owner'
      ? [{ label: 'Owner Portal', route: { name: 'owner' } as AppRoute, active: currentRoute.name === 'owner' || currentRoute.name === 'listing-form' }]
      : []),
    ...(currentUser?.role === 'admin'
      ? [{ label: 'Admin Console', route: { name: 'admin' } as AppRoute, active: currentRoute.name === 'admin' }]
      : []),
    ...(!currentUser
      ? [
          { label: 'List Space', route: { name: 'auth', mode: 'register' } as AppRoute, active: false },
        ]
      : []),
    { label: 'Help & Safety', route: { name: 'help' }, active: currentRoute.name === 'help' },
  ];

  const handlePrimaryAction = async () => {
    if (!currentUser) {
      navigateAndClose({ name: 'auth', mode: 'login' });
    } else {
      await logout();
      navigateAndClose({ name: 'home' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F6] text-[#1B1C1A]">
      {isOffline && (
        <div
          role="alert"
          className="bg-[#FFE8CC] text-[#5C3000] border-b border-[#8F4E00]/25 px-4 py-2 text-xs font-medium flex items-center justify-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>You appear to be offline. Cached pages remain visible; booking submissions require network connection.</span>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FBF9F6]/95 backdrop-blur-sm border-b border-[#DEC0B6]/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateAndClose({ name: 'home' })}
            className="font-display text-xl font-bold tracking-tight text-[#1B1C1A] hover:text-[#943400] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#943400] rounded"
          >
            KumbhPark
          </button>

          {/* Zone 2: 4-5 Concise Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigateAndClose(item.route)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#943400] rounded-t ${
                  item.active
                    ? 'text-[#943400] border-[#943400]'
                    : 'text-[#57423A] border-transparent hover:text-[#1B1C1A] hover:border-[#DEC0B6]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="hidden md:inline-flex items-center justify-center min-h-[40px] px-5 py-2 rounded-lg bg-[#943400] text-[#FFFFFF] text-sm font-semibold hover:bg-[#B44B1A] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#943400]"
            >
              {currentUser ? 'Sign out' : 'Sign in'}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#DEC0B6] bg-[#FFFFFF] text-[#1B1C1A]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#DEC0B6]/60 bg-[#FFFFFF] px-4 py-4 flex flex-col gap-2">
            {currentUser && (
              <div className="px-3 py-2 text-xs text-[#57423A] border-b border-[#EAE8E5] mb-1">
                Signed in as <strong className="text-[#1B1C1A]">{currentUser.name}</strong> ({currentUser.role})
              </div>
            )}
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigateAndClose(item.route)}
                className={`min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold ${
                  item.active ? 'bg-[#FBDCD1]/50 text-[#943400]' : 'text-[#1B1C1A] hover:bg-[#F5F3F0]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="mt-2 min-h-[44px] px-4 rounded-lg bg-[#943400] text-[#FFFFFF] text-sm font-semibold"
            >
              {currentUser ? 'Sign out' : 'Sign in / Register'}
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 w-full">{children}</main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#DEC0B6]/60 bg-[#F5F3F0] mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="font-display text-base font-semibold text-[#1B1C1A]">
              KumbhPark · Nashik Kumbh Mela 2027
            </span>
            <p className="text-xs text-[#57423A]">
              Free community platform. No online payments — settle agreed hourly rates directly with the host on arrival.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onNavigate({ name: 'help' })}
              className="text-[#943400] hover:underline whitespace-nowrap"
            >
              Help &amp; Safety
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'search' })}
              className="text-[#57423A] hover:text-[#1B1C1A] hover:underline whitespace-nowrap"
            >
              Browse Spaces
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'admin' })}
              className="text-[#57423A] hover:text-[#1B1C1A] hover:underline whitespace-nowrap"
            >
              Admin Console
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

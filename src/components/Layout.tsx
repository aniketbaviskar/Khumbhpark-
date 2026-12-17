import React, { useEffect, useState } from 'react';
import { Menu, ParkingSquare, WifiOff, X } from 'lucide-react';
import { AppRoute, routeToUrl } from '../router';
import { useKumbhPark } from '../services/kumbhparkStore';

export type { AppRoute };

interface LayoutProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ currentRoute, onNavigate, children }) => {
  const { currentUser, logout } = useKumbhPark();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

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

  const handleLinkClick = (e: React.MouseEvent, route: AppRoute) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigateAndClose(route);
  };

  const navItems: Array<{ label: string; route: AppRoute; active: boolean }> = [
    { label: 'Home', route: { name: 'home' }, active: currentRoute.name === 'home' },
    {
      label: 'Find Parking',
      route: { name: 'search' },
      active: currentRoute.name === 'search' || currentRoute.name === 'listing',
    },
    {
      label: 'How It Works',
      route: { name: 'how-it-works' },
      active: currentRoute.name === 'how-it-works',
    },
    { label: 'About', route: { name: 'about' }, active: currentRoute.name === 'about' },
    { label: 'Contact', route: { name: 'contact' }, active: currentRoute.name === 'contact' },
    ...(currentUser?.role === 'visitor'
      ? [
          {
            label: 'My Bookings',
            route: { name: 'visitor' } as AppRoute,
            active: currentRoute.name === 'visitor',
          },
        ]
      : []),
    ...(currentUser?.role === 'owner'
      ? [
          {
            label: 'Owner Portal',
            route: { name: 'owner' } as AppRoute,
            active: currentRoute.name === 'owner' || currentRoute.name === 'listing-form',
          },
        ]
      : []),
    ...(currentUser?.role === 'admin'
      ? [
          {
            label: 'Admin Console',
            route: { name: 'admin' } as AppRoute,
            active: currentRoute.name === 'admin',
          },
        ]
      : []),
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
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#059669] focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {isOffline && (
        <div
          role="alert"
          className="bg-[#FFF7ED] text-[#9A3412] border-b border-[#EA580C]/25 px-4 py-2 text-xs font-medium flex items-center justify-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            You appear to be offline. Cached pages remain visible; live searches and bookings require a network connection.
          </span>
        </div>
      )}

      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href={routeToUrl({ name: 'home' })}
            onClick={(e) => handleLinkClick(e, { name: 'home' })}
            className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight text-[#0F172A] hover:text-[#059669] transition-colors whitespace-nowrap shrink-0 rounded-lg"
          >
            <span className="w-8 h-8 rounded-lg bg-[#059669] text-white inline-flex items-center justify-center">
              <ParkingSquare className="w-5 h-5" aria-hidden="true" />
            </span>
            <span>KumbhPark</span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FFF7ED] text-[#EA580C] border border-[#EA580C]/20">
              Nashik 2027
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-6" aria-label="Primary navigation">
            {navItems.map((item) => (
              <a
                key={item.label}
                href={routeToUrl(item.route)}
                onClick={(e) => handleLinkClick(e, item.route)}
                aria-current={item.active ? 'page' : undefined}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                  item.active
                    ? 'text-[#059669] border-[#059669] font-semibold'
                    : 'text-[#475569] border-transparent hover:text-[#0F172A] hover:border-[#CBD5E1]'
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {!currentUser && (
              <a
                href={routeToUrl({ name: 'auth', mode: 'register' })}
                onClick={(e) => handleLinkClick(e, { name: 'auth', mode: 'register' })}
                className="hidden sm:inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] text-sm font-semibold hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
              >
                List Space
              </a>
            )}

            <button
              type="button"
              onClick={handlePrimaryAction}
              className="hidden lg:inline-flex items-center justify-center min-h-[40px] px-5 py-2 rounded-xl bg-[#059669] text-white text-sm font-semibold hover:bg-[#047857] transition-colors whitespace-nowrap shrink-0"
            >
              {currentUser ? 'Sign out' : 'Sign in'}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#E2E8F0] bg-white px-4 py-4 flex flex-col gap-1.5 shadow-lg">
            {currentUser && (
              <div className="px-3 py-2 text-xs text-[#475569] border-b border-[#E2E8F0] mb-1">
                Signed in as <strong className="text-[#0F172A]">{currentUser.name}</strong> ({currentUser.role})
              </div>
            )}
            {navItems.map((item) => (
              <a
                key={item.label}
                href={routeToUrl(item.route)}
                onClick={(e) => handleLinkClick(e, item.route)}
                aria-current={item.active ? 'page' : undefined}
                className={`min-h-[44px] px-3 rounded-xl flex items-center text-sm font-semibold ${
                  item.active
                    ? 'bg-[#ECFDF5] text-[#065F46]'
                    : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                {item.label}
              </a>
            ))}
            {!currentUser && (
              <a
                href={routeToUrl({ name: 'auth', mode: 'register' })}
                onClick={(e) => handleLinkClick(e, { name: 'auth', mode: 'register' })}
                className="min-h-[44px] px-3 rounded-xl flex items-center text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                List Your Parking Space
              </a>
            )}
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="mt-2 min-h-[44px] px-4 rounded-xl bg-[#059669] text-white text-sm font-semibold hover:bg-[#047857]"
            >
              {currentUser ? 'Sign out' : 'Sign in'}
            </button>
          </div>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>

      <footer className="border-t border-[#E2E8F0] bg-[#F8FAFC] mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="flex flex-col gap-3">
            <div className="inline-flex items-center gap-2 font-display text-lg font-bold text-[#0F172A]">
              <span className="w-7 h-7 rounded-lg bg-[#059669] text-white inline-flex items-center justify-center">
                <ParkingSquare className="w-4 h-4" aria-hidden="true" />
              </span>
              KumbhPark
            </div>
            <p className="text-sm text-[#475569] leading-relaxed">
              Community-driven smart parking marketplace connecting Nashik &amp; Trimbakeshwar property owners with Simhastha Kumbh Mela 2027 visitors.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">Explore</h2>
            <a
              href="/find-parking"
              onClick={(e) => handleLinkClick(e, { name: 'search' })}
              className="text-sm text-[#475569] hover:text-[#059669]"
            >
              Find Parking
            </a>
            <a
              href="/how-it-works"
              onClick={(e) => handleLinkClick(e, { name: 'how-it-works' })}
              className="text-sm text-[#475569] hover:text-[#059669]"
            >
              How It Works
            </a>
            <a
              href="/about"
              onClick={(e) => handleLinkClick(e, { name: 'about' })}
              className="text-sm text-[#475569] hover:text-[#059669]"
            >
              About Us
            </a>
            <a
              href="/contact"
              onClick={(e) => handleLinkClick(e, { name: 'contact' })}
              className="text-sm text-[#475569] hover:text-[#059669]"
            >
              Contact &amp; Support
            </a>
            <a
              href="/help"
              onClick={(e) => handleLinkClick(e, { name: 'help' })}
              className="text-sm text-[#475569] hover:text-[#059669]"
            >
              Help &amp; Safety
            </a>
          </div>

          <div className="flex flex-col gap-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">Partners &amp; Accounts</h2>
            <a
              href="/register"
              onClick={(e) => handleLinkClick(e, { name: 'auth', mode: 'register' })}
              className="text-sm text-[#475569] hover:text-[#059669]"
            >
              List Your Parking Space
            </a>
            <a
              href="/login"
              onClick={(e) => handleLinkClick(e, { name: 'auth', mode: 'login' })}
              className="text-sm text-[#475569] hover:text-[#059669]"
            >
              Sign In
            </a>
            <a
              href="/dashboard"
              onClick={(e) => handleLinkClick(e, { name: 'visitor' })}
              className="text-sm text-[#475569] hover:text-[#059669]"
            >
              Visitor Bookings
            </a>
            <a
              href="/owner"
              onClick={(e) => handleLinkClick(e, { name: 'owner' })}
              className="text-sm text-[#475569] hover:text-[#059669]"
            >
              Partner Dashboard
            </a>
          </div>

          <div className="flex flex-col gap-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">Nashik Support Desk</h2>
            <p className="text-sm text-[#475569]">
              Serving Panchavati, Ramkund, Tapovan, Trimbak Road &amp; Nashik Road.
            </p>
            <p className="font-mono text-xs text-[#059669] font-medium">support@kumbhpark.in</p>
            <p className="text-xs text-[#64748B]">
              Independent community marketplace. Not an official government portal.
            </p>
          </div>
        </div>
        <div className="border-t border-[#E2E8F0] py-4 px-4 sm:px-6 text-center text-xs text-[#64748B] flex flex-wrap items-center justify-center gap-4">
          <span>© {new Date().getFullYear()} KumbhPark · Nashik–Trimbakeshwar Simhastha Kumbh 2027</span>
          <a
            href="/terms"
            onClick={(e) => handleLinkClick(e, { name: 'terms' })}
            className="hover:text-[#059669] underline"
          >
            Terms &amp; Conditions
          </a>
          <a
            href="/privacy"
            onClick={(e) => handleLinkClick(e, { name: 'privacy' })}
            className="hover:text-[#059669] underline"
          >
            Privacy Policy
          </a>
        </div>
      </footer>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { AppRoute, parseUrlToRoute, routeToUrl } from './router';
import { KumbhParkProvider, useKumbhPark } from './services/kumbhparkStore';
import { AboutPage } from './pages/AboutPage';
import { AuthPage } from './pages/AuthPage';
import { ContactPage } from './pages/ContactPage';
import { ErrorPage } from './pages/ErrorPage';
import { HelpSafetyPage } from './pages/HelpSafetyPage';
import { HomePage } from './pages/HomePage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { LegalPage } from './pages/LegalPage';
import { ListingDetailPage } from './pages/ListingDetailPage';
import { SearchPage } from './pages/SearchPage';

const AdminConsolePage = lazy(() =>
  import('./pages/AdminConsolePage').then((m) => ({ default: m.AdminConsolePage }))
);
const ListingFormPage = lazy(() =>
  import('./pages/ListingFormPage').then((m) => ({ default: m.ListingFormPage }))
);
const OwnerDashboardPage = lazy(() =>
  import('./pages/OwnerDashboardPage').then((m) => ({ default: m.OwnerDashboardPage }))
);
const VisitorDashboardPage = lazy(() =>
  import('./pages/VisitorDashboardPage').then((m) => ({ default: m.VisitorDashboardPage }))
);

function routeTitle(route: AppRoute): string {
  switch (route.name) {
    case 'home':
      return 'KumbhPark — Smart Parking Marketplace for Nashik Kumbh Mela 2027';
    case 'search':
      return 'Find Parking in Nashik & Trimbakeshwar | KumbhPark';
    case 'listing':
      return 'Parking Space Details & Booking | KumbhPark';
    case 'how-it-works':
      return 'How It Works | KumbhPark';
    case 'about':
      return 'About Us | KumbhPark';
    case 'contact':
      return 'Contact & Support | KumbhPark';
    case 'help':
      return 'Help & Safety Guide | KumbhPark';
    case 'terms':
      return 'Terms & Conditions | KumbhPark';
    case 'privacy':
      return 'Privacy Policy | KumbhPark';
    case 'auth':
      return route.mode === 'register'
        ? 'Create Account | KumbhPark'
        : route.mode === 'reset'
        ? 'Reset Password | KumbhPark'
        : 'Sign In | KumbhPark';
    case 'visitor':
      return 'My Bookings | KumbhPark';
    case 'owner':
      return 'Parking Partner Portal | KumbhPark';
    case 'listing-form':
      return route.editId ? 'Edit Parking Listing | KumbhPark' : 'Register Parking Space | KumbhPark';
    case 'admin':
      return 'Admin Moderation Console | KumbhPark';
    case 'error':
      return `Error ${route.code} | KumbhPark`;
  }
}

const AppRouter: React.FC = () => {
  const { currentUser } = useKumbhPark();
  const [route, setRoute] = useState<AppRoute>(() =>
    parseUrlToRoute(window.location.pathname, window.location.search)
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseUrlToRoute(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.title = routeTitle(route);
  }, [route]);

  const navigate = useCallback((next: AppRoute) => {
    const nextUrl = routeToUrl(next);
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.pushState(null, '', nextUrl);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const renderScreen = () => {
    switch (route.name) {
      case 'home':
        return <HomePage onNavigate={navigate} />;

      case 'search':
        return (
          <SearchPage
            initialArea={route.area}
            initialDate={route.date}
            initialStartTime={route.startTime}
            initialEndTime={route.endTime}
            initialVehicle={route.vehicle}
            initialMaxPrice={route.maxPrice}
            onNavigate={navigate}
          />
        );

      case 'listing':
        return <ListingDetailPage listingId={route.id} onNavigate={navigate} />;

      case 'how-it-works':
        return <HowItWorksPage onNavigate={navigate} />;

      case 'about':
        return <AboutPage onNavigate={navigate} />;

      case 'contact':
        return <ContactPage onNavigate={navigate} />;

      case 'help':
        return <HelpSafetyPage onNavigate={navigate} />;

      case 'terms':
        return <LegalPage kind="terms" onNavigate={navigate} />;

      case 'privacy':
        return <LegalPage kind="privacy" onNavigate={navigate} />;

      case 'auth':
        return (
          <AuthPage
            initialMode={route.mode}
            resetToken={route.resetToken}
            returnTo={route.returnTo}
            onNavigate={navigate}
          />
        );

      case 'visitor':
        if (!currentUser) {
          return <AuthPage initialMode="login" returnTo={route} onNavigate={navigate} />;
        }
        if (currentUser.role !== 'visitor') {
          return (
            <ErrorPage
              initialCode="403"
              detail="Visitor Dashboard is restricted to Visitor accounts."
              onNavigate={navigate}
            />
          );
        }
        return <VisitorDashboardPage onNavigate={navigate} />;

      case 'owner':
        if (!currentUser) {
          return <AuthPage initialMode="login" returnTo={route} onNavigate={navigate} />;
        }
        if (currentUser.role !== 'owner') {
          return (
            <ErrorPage
              initialCode="403"
              detail="Owner Portal is restricted to Parking Owner accounts."
              onNavigate={navigate}
            />
          );
        }
        return <OwnerDashboardPage onNavigate={navigate} />;

      case 'listing-form':
        if (!currentUser) {
          return <AuthPage initialMode="login" returnTo={route} onNavigate={navigate} />;
        }
        if (currentUser.role !== 'owner') {
          return (
            <ErrorPage
              initialCode="403"
              detail="Only Parking Owners can create or edit parking space listings."
              onNavigate={navigate}
            />
          );
        }
        return <ListingFormPage editId={route.editId} onNavigate={navigate} />;

      case 'admin':
        if (!currentUser) {
          return <AuthPage initialMode="login" returnTo={route} onNavigate={navigate} />;
        }
        if (currentUser.role !== 'admin') {
          return (
            <ErrorPage
              initialCode="403"
              detail="Admin Moderation Console is restricted to authorised operators."
              onNavigate={navigate}
            />
          );
        }
        return <AdminConsolePage onNavigate={navigate} />;

      case 'error':
        return (
          <ErrorPage
            initialCode={route.code}
            detail={route.detail}
            onNavigate={navigate}
          />
        );
    }
  };

  return (
    <Layout currentRoute={route} onNavigate={navigate}>
      <Suspense
        fallback={
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
            <div className="h-48 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] animate-pulse" />
          </div>
        }
      >
        {renderScreen()}
      </Suspense>
    </Layout>
  );
};

export default function App() {
  return (
    <KumbhParkProvider>
      <AppRouter />
    </KumbhParkProvider>
  );
}

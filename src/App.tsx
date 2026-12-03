/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState } from 'react';
import { AppRoute, Layout } from './components/Layout';
import { KumbhParkProvider, useKumbhPark } from './services/kumbhparkStore';
import { HomePage } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { ListingDetailPage } from './pages/ListingDetailPage';
import { AuthPage } from './pages/AuthPage';
import { VisitorDashboardPage } from './pages/VisitorDashboardPage';
import { OwnerDashboardPage } from './pages/OwnerDashboardPage';
import { ListingFormPage } from './pages/ListingFormPage';
import { AdminConsolePage } from './pages/AdminConsolePage';
import { HelpSafetyPage } from './pages/HelpSafetyPage';
import { ErrorPage } from './pages/ErrorPage';

const AppRouter: React.FC = () => {
  const { currentUser } = useKumbhPark();
  const [route, setRoute] = useState<AppRoute>({ name: 'home' });

  const navigate = (next: AppRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const renderScreen = () => {
    switch (route.name) {
      case 'home':
        return <HomePage onNavigate={navigate} />;

      case 'search':
        return (
          <SearchPage
            initialArea={route.area}
            initialVehicle={route.vehicle}
            initialMaxPrice={route.maxPrice}
            onNavigate={navigate}
          />
        );

      case 'listing':
        return <ListingDetailPage listingId={route.id} onNavigate={navigate} />;

      case 'auth':
        return (
          <AuthPage
            initialMode={route.mode}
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

      case 'help':
        return <HelpSafetyPage onNavigate={navigate} />;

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
      {renderScreen()}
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

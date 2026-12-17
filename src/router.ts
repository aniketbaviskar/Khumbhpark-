export type AppRoute =
  | { name: 'home' }
  | {
      name: 'search';
      area?: string;
      date?: string;
      startTime?: string;
      endTime?: string;
      vehicle?: 'all' | 'two_wheeler' | 'car' | 'suv' | 'tempo' | 'bus' | 'bike';
      maxPrice?: string;
    }
  | { name: 'listing'; id: string }
  | { name: 'how-it-works' }
  | { name: 'about' }
  | { name: 'contact' }
  | { name: 'help' }
  | { name: 'terms' }
  | { name: 'privacy' }
  | { name: 'auth'; mode?: 'login' | 'register' | 'reset'; resetToken?: string; returnTo?: AppRoute }
  | { name: 'visitor' }
  | { name: 'owner' }
  | { name: 'listing-form'; editId?: string }
  | { name: 'admin' }
  | { name: 'error'; code: '403' | '404' | '503'; detail?: string };

export function routeToUrl(route: AppRoute): string {
  switch (route.name) {
    case 'home':
      return '/';
    case 'search': {
      const params = new URLSearchParams();
      if (route.area) params.set('area', route.area);
      if (route.date) params.set('date', route.date);
      if (route.startTime) params.set('startTime', route.startTime);
      if (route.endTime) params.set('endTime', route.endTime);
      if (route.vehicle && route.vehicle !== 'all') params.set('vehicle', route.vehicle);
      if (route.maxPrice) params.set('maxPrice', route.maxPrice);
      const qs = params.toString();
      return qs ? `/find-parking?${qs}` : '/find-parking';
    }
    case 'listing':
      return `/parking/${encodeURIComponent(route.id)}`;
    case 'how-it-works':
      return '/how-it-works';
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'help':
      return '/help';
    case 'terms':
      return '/terms';
    case 'privacy':
      return '/privacy';
    case 'auth':
      if (route.mode === 'register') return '/register';
      if (route.mode === 'reset') {
        return route.resetToken
          ? `/reset-password?token=${encodeURIComponent(route.resetToken)}`
          : '/reset-password';
      }
      return '/login';
    case 'visitor':
      return '/dashboard';
    case 'owner':
      return '/owner';
    case 'listing-form':
      return route.editId
        ? `/owner/listings/${encodeURIComponent(route.editId)}/edit`
        : '/owner/listings/new';
    case 'admin':
      return '/admin';
    case 'error':
      return `/error/${route.code}`;
  }
}

export function parseUrlToRoute(pathname: string, search: string): AppRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (cleanPath === '/') return { name: 'home' };

  if (cleanPath === '/find-parking' || cleanPath === '/search') {
    const vehicleParam = params.get('vehicle');
    const vehicle =
      vehicleParam === 'car' ||
      vehicleParam === 'bike' ||
      vehicleParam === 'two_wheeler' ||
      vehicleParam === 'suv' ||
      vehicleParam === 'tempo' ||
      vehicleParam === 'bus'
        ? vehicleParam
        : 'all';
    return {
      name: 'search',
      area: params.get('area') || undefined,
      date: params.get('date') || undefined,
      startTime: params.get('startTime') || undefined,
      endTime: params.get('endTime') || undefined,
      vehicle,
      maxPrice: params.get('maxPrice') || undefined,
    };
  }

  if (cleanPath.startsWith('/parking/')) {
    const id = decodeURIComponent(cleanPath.slice('/parking/'.length));
    if (id) return { name: 'listing', id };
  }

  if (cleanPath === '/how-it-works') return { name: 'how-it-works' };
  if (cleanPath === '/about') return { name: 'about' };
  if (cleanPath === '/contact') return { name: 'contact' };
  if (cleanPath === '/help' || cleanPath === '/help-and-safety') return { name: 'help' };
  if (cleanPath === '/terms') return { name: 'terms' };
  if (cleanPath === '/privacy') return { name: 'privacy' };
  if (cleanPath === '/login') return { name: 'auth', mode: 'login' };
  if (cleanPath === '/register') return { name: 'auth', mode: 'register' };
  if (cleanPath === '/reset-password') {
    return {
      name: 'auth',
      mode: 'reset',
      resetToken: params.get('token') || undefined,
    };
  }
  if (cleanPath === '/dashboard') return { name: 'visitor' };
  if (cleanPath === '/owner') return { name: 'owner' };
  if (cleanPath === '/owner/listings/new') return { name: 'listing-form' };

  const editMatch = cleanPath.match(/^\/owner\/listings\/([^/]+)\/edit$/);
  if (editMatch) {
    return { name: 'listing-form', editId: decodeURIComponent(editMatch[1]) };
  }

  if (cleanPath === '/admin') return { name: 'admin' };

  if (cleanPath === '/error/403') return { name: 'error', code: '403' };
  if (cleanPath === '/error/503') return { name: 'error', code: '503' };

  return {
    name: 'error',
    code: '404',
    detail: `No page exists at "${cleanPath}".`,
  };
}

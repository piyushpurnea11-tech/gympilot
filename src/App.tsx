import React, { useEffect, useState } from 'react';
import { apiFetch, setInMemoryToken } from './lib/api.ts';
import { logOutFirebase } from './lib/firebase.ts';
import { AgencyPanel } from './components/AgencyPanel.tsx';
import { AuthPortal } from './components/AuthPortal.tsx';
import { OwnerPanel } from './components/OwnerPanel.tsx';
import { PlatformHome } from './components/PlatformHome.tsx';
import { PublicGymWebsite } from './components/PublicGymWebsite.tsx';
import { ToastStack, type ToastItem } from './components/StatusBadge.tsx';
import { TrainerPanel } from './components/TrainerPanel.tsx';
import type { AuthUser } from './types/platform.ts';

function parseRoute(pathname: string): { view: 'home' | 'login' | 'dashboard' | 'gym'; slug?: string } {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized.startsWith('/gym/')) {
    const slug = normalized.slice('/gym/'.length).split('/')[0];
    if (slug) return { view: 'gym', slug };
  }
  if (normalized === '/login') return { view: 'login' };
  if (
    normalized === '/dashboard' ||
    normalized === '/admin' ||
    normalized === '/agency' ||
    normalized === '/owner' ||
    normalized === '/trainer'
  ) {
    return { view: 'dashboard' };
  }
  return { view: 'home' };
}

export default function App() {
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = (type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  };

  const navigate = (path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(parseRoute(path));
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    apiFetch<{ authenticated: boolean; user: AuthUser | null }>('/api/auth/session')
      .then((res) => {
        setUser(res.user);
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  const handleAuthenticated = (authenticatedUser: AuthUser) => {
    setUser(authenticatedUser);
    navigate('/dashboard');
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    try {
      await logOutFirebase();
    } catch {
      // ignore
    }
    setInMemoryToken(null);
    setToasts([]);
    setUser(null);
    navigate('/login');
  };

  const renderBody = () => {
    if (route.view === 'gym' && route.slug) {
      return (
        <PublicGymWebsite
          slug={route.slug}
          onNavigateHome={() => navigate('/')}
          onNavigateLogin={() => navigate(user ? '/dashboard' : '/login')}
        />
      );
    }

    if (route.view === 'login') {
      if (user) {
        // Redirect signed-in users straight to their panel
        if (user.role === 'SUPER_ADMIN') {
          return (
            <AgencyPanel
              user={user}
              onLogout={handleLogout}
              onNavigateWebsite={(slug) => navigate(`/gym/${slug}`)}
              onToast={pushToast}
            />
          );
        }
        if (user.role === 'GYM_OWNER') {
          return (
            <OwnerPanel
              user={user}
              onLogout={handleLogout}
              onNavigateWebsite={(slug) => navigate(`/gym/${slug}`)}
              onToast={pushToast}
            />
          );
        }
        return <TrainerPanel user={user} onLogout={handleLogout} onToast={pushToast} />;
      }
      return (
        <AuthPortal
          onAuthenticated={handleAuthenticated}
          onNavigateHome={() => navigate('/')}
        />
      );
    }

    if (route.view === 'dashboard') {
      if (checkingAuth) {
        return (
          <div className="min-h-screen bg-[#0B0B0F] text-[#A1A1AA] flex items-center justify-center text-sm">
            Verifying session...
          </div>
        );
      }
      if (!user) {
        return (
          <AuthPortal
            onAuthenticated={handleAuthenticated}
            onNavigateHome={() => navigate('/')}
          />
        );
      }
      if (user.role === 'SUPER_ADMIN') {
        return (
          <AgencyPanel
            user={user}
            onLogout={handleLogout}
            onNavigateWebsite={(slug) => navigate(`/gym/${slug}`)}
            onToast={pushToast}
          />
        );
      }
      if (user.role === 'GYM_OWNER') {
        return (
          <OwnerPanel
            user={user}
            onLogout={handleLogout}
            onNavigateWebsite={(slug) => navigate(`/gym/${slug}`)}
            onToast={pushToast}
          />
        );
      }
      return <TrainerPanel user={user} onLogout={handleLogout} onToast={pushToast} />;
    }

    return (
      <PlatformHome
        isAuthenticated={Boolean(user)}
        onNavigateLogin={() => navigate('/login')}
        onNavigateDashboard={() => navigate('/dashboard')}
        onNavigateWebsite={(slug) => navigate(`/gym/${slug}`)}
      />
    );
  };

  return (
    <>
      {renderBody()}
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}

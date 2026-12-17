import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-indigo-100 bg-white/90 px-8 py-7 shadow-xl shadow-indigo-500/10">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
          <p className="font-display text-sm font-bold text-slate-700">
            Verificando sesión de Host...
          </p>
        </div>
      </div>
    );
  }

  if (!user || user.isAnonymous) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

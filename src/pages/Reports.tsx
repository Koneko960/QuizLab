import { Link } from 'react-router-dom';
import { ArrowLeft, BarChart3, Sparkles } from 'lucide-react';

export default function Reports() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="w-full max-w-xl space-y-5 rounded-3xl border border-indigo-100 bg-white/95 p-8 text-center shadow-xl shadow-indigo-500/10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
          <BarChart3 className="h-7 w-7" />
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
          <Sparkles className="h-3.5 w-3.5" />
          Próximamente en Fase 3
        </span>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">
          Reportes y Auditoría (<code>/usage_logs</code>)
        </h1>
        <p className="text-sm text-slate-500">
          Aquí consultarás el historial de partidas completadas (fecha, creador,
          modo, total de jugadores, puntaje promedio) y exportación a CSV.
        </p>
        <div className="pt-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  Download,
  Flame,
  Search,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { exportUsageLogsToCSV, fetchUsageLogs } from '../lib/usageLogService';
import type { GameMode, UsageLog } from '../types/quizlab';

export default function Reports() {
  const { user, isDemoSession } = useAuth();
  const [logs, setLogs] = useState<UsageLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | GameMode>('all');

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    fetchUsageLogs(user.uid, isDemoSession)
      .then((items) => {
        if (!active) return;
        setLogs(items);
      })
      .catch((error) => {
        if (!active) return;
        setErrorMsg(
          error instanceof Error
            ? error.message
            : 'No se pudieron cargar los reportes.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, isDemoSession]);

  const filteredLogs = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return logs.filter((log) => {
      const mode = log.mode ?? log.gameMode;
      if (modeFilter !== 'all' && mode !== modeFilter) return false;
      if (!term) return true;
      return (
        log.sessionTitle.toLowerCase().includes(term) ||
        log.roomCode.toLowerCase().includes(term) ||
        (log.createdBy || log.hostEmail).toLowerCase().includes(term)
      );
    });
  }, [logs, searchTerm, modeFilter]);

  const kpis = useMemo(() => {
    const totalGames = filteredLogs.length;
    const totalParticipants = filteredLogs.reduce(
      (acc, l) => acc + (l.totalPlayers ?? 0),
      0,
    );
    const avgScoreGlobal =
      totalGames > 0
        ? Math.round(
            filteredLogs.reduce(
              (acc, l) => acc + (l.avgScore ?? l.averageScore ?? 0),
              0,
            ) / totalGames,
          )
        : 0;
    return { totalGames, totalParticipants, avgScoreGlobal };
  }, [filteredLogs]);

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Encabezado */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-indigo-100 bg-white/95 p-5 shadow-md shadow-indigo-500/5 sm:p-6">
          <div className="flex items-center gap-3">
            <Link
              to="/dashboard"
              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
                  <BarChart3 className="h-3 w-3" />
                  /usage_logs
                </span>
                {isDemoSession && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                    Modo Demo
                  </span>
                )}
              </div>
              <h1 className="font-display text-2xl font-extrabold text-slate-900">
                Historial y Reportes de Uso
              </h1>
            </div>
          </div>

          <button
            type="button"
            disabled={filteredLogs.length === 0}
            onClick={() => exportUsageLogsToCSV(filteredLogs)}
            className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-extrabold text-white text-shadow-crisp shadow-md shadow-emerald-500/20 transition hover:bg-emerald-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Exportar a CSV
          </button>
        </header>

        {/* Tarjetas KPI */}
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-3xl border border-indigo-100 bg-white/95 p-5 shadow-md">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
              <span>Partidas completadas</span>
              <Sparkles className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="font-display tabular-nums mt-2 text-3xl font-black text-indigo-700">
              {kpis.totalGames}
            </div>
          </div>

          <div className="rounded-3xl border border-sky-100 bg-white/95 p-5 shadow-md">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
              <span>Participantes acumulados</span>
              <Users className="h-4 w-4 text-sky-600" />
            </div>
            <div className="font-display tabular-nums mt-2 text-3xl font-black text-sky-700">
              {kpis.totalParticipants}
            </div>
          </div>

          <div className="rounded-3xl border border-amber-100 bg-white/95 p-5 shadow-md">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
              <span>Puntaje promedio</span>
              <Trophy className="h-4 w-4 text-amber-500" />
            </div>
            <div className="font-display tabular-nums mt-2 text-3xl font-black text-slate-900">
              {kpis.avgScoreGlobal.toLocaleString()} pts
            </div>
          </div>
        </section>

        {/* Filtros */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
            {(
              [
                { id: 'all', label: 'Todos los modos' },
                { id: 'standard', label: 'Estándar' },
                { id: 'battle_royale', label: 'Battle Royale' },
              ] as const
            ).map((opt) => {
              const active = modeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setModeFilter(opt.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar por sesión, PIN o creador..."
              className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-xs font-medium text-slate-800 shadow-xs outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* Tabla */}
        <section className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white/95 shadow-lg">
          {loading ? (
            <div className="p-10 text-center text-xs font-bold text-slate-500">
              Cargando historial de uso...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-12 text-center">
              <BarChart3 className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-700">
                No hay partidas registradas con ese filtro
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Al completar una partida en el podio del Host, se guardará
                automáticamente aquí.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-extrabold tracking-wider text-slate-500 uppercase">
                  <tr>
                    <th className="px-5 py-3.5">Fecha</th>
                    <th className="px-5 py-3.5">Sesión / PIN</th>
                    <th className="px-5 py-3.5">Creador</th>
                    <th className="px-5 py-3.5">Preguntas</th>
                    <th className="px-5 py-3.5">Modo</th>
                    <th className="px-5 py-3.5">Participantes</th>
                    <th className="px-5 py-3.5">Puntaje prom.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((log) => {
                    const mode = log.mode ?? log.gameMode;
                    const avg = log.avgScore ?? log.averageScore ?? 0;
                    return (
                      <tr
                        key={log.roomCode}
                        className="transition hover:bg-indigo-50/30"
                      >
                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-slate-600">
                          {new Date(
                            log.completedAt || log.createdAt,
                          ).toLocaleString('es-MX', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-bold text-slate-900">
                            {log.sessionTitle}
                          </div>
                          <div className="tabular-nums text-[11px] font-semibold text-indigo-600">
                            PIN {log.roomCode}
                          </div>
                        </td>
                        <td className="px-5 py-4 font-medium text-slate-700">
                          {log.createdBy || log.hostDisplayName || log.hostEmail}
                        </td>
                        <td className="tabular-nums px-5 py-4 font-bold text-slate-800">
                          {log.questionCount}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              mode === 'battle_royale'
                                ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                                : 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
                            }`}
                          >
                            {mode === 'battle_royale' ? (
                              <Flame className="h-3 w-3" />
                            ) : (
                              <Trophy className="h-3 w-3" />
                            )}
                            {mode === 'battle_royale'
                              ? 'Battle Royale'
                              : 'Estándar'}
                          </span>
                        </td>
                        <td className="tabular-nums px-5 py-4 font-bold text-slate-800">
                          {log.totalPlayers}
                        </td>
                        <td className="tabular-nums px-5 py-4 font-extrabold text-indigo-700">
                          {avg.toLocaleString()} pts
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

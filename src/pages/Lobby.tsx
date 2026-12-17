import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Flame,
  Play,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { AvatarSVG } from '../components/AvatarSVG';
import { useAuth } from '../contexts/AuthContext';
import {
  BATTLE_ROYALE_MIN_PLAYERS,
  calculateBattleRoyaleCurve,
} from '../lib/battleRoyale';
import {
  startRoomGame,
  subscribeToRoomAsHost,
  updateRoomLobbyConfig,
} from '../lib/roomService';
import type { GameMode, RoomState } from '../types/quizlab';

export default function Lobby() {
  const { roomCode = '' } = useParams<{ roomCode: string }>();
  const { isDemoSession } = useAuth();
  const navigate = useNavigate();

  const [room, setRoom] = useState<RoomState | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!roomCode) return;
    setLoading(true);
    const unsub = subscribeToRoomAsHost(roomCode, isDemoSession, (nextRoom) => {
      setRoom(nextRoom);
      setLoading(false);
    });
    return unsub;
  }, [roomCode, isDemoSession]);

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined') return `/join?pin=${roomCode}`;
    return `${window.location.origin}/join?pin=${roomCode}`;
  }, [roomCode]);

  const playersList = useMemo(() => {
    if (!room) return [];
    return Object.values(room.players).sort((a, b) => a.joinedAt - b.joinedAt);
  }, [room]);

  const curve = useMemo(() => {
    if (!room) {
      return calculateBattleRoyaleCurve(0, 0);
    }
    return calculateBattleRoyaleCurve(
      playersList.length,
      room.questionsSnapshot.length,
    );
  }, [room, playersList.length]);

  const isBattleRoyaleBlocked =
    room?.gameMode === 'battle_royale' &&
    playersList.length < BATTLE_ROYALE_MIN_PLAYERS;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const handleCopyPin = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedPin(true);
      window.setTimeout(() => setCopiedPin(false), 1800);
    } catch {
      setCopiedPin(true);
      window.setTimeout(() => setCopiedPin(false), 1800);
    }
  };

  const handleModeChange = async (gameMode: GameMode) => {
    if (!room || room.gameMode === gameMode) return;
    setErrorMsg(null);
    try {
      await updateRoomLobbyConfig(roomCode, { gameMode }, isDemoSession);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'No se pudo actualizar el modo de juego.',
      );
    }
  };

  const handleToggleFullSync = async () => {
    if (!room) return;
    setErrorMsg(null);
    try {
      await updateRoomLobbyConfig(
        roomCode,
        { fullSyncMobile: !room.fullSyncMobile },
        isDemoSession,
      );
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'No se pudo actualizar la sincronización móvil.',
      );
    }
  };

  const handleStartGame = async () => {
    if (!room || isBattleRoyaleBlocked) return;
    setStarting(true);
    setErrorMsg(null);
    try {
      await startRoomGame(roomCode, isDemoSession);
      navigate(`/host/${roomCode}`);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'No se pudo iniciar la partida.',
      );
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="rounded-3xl border border-indigo-100 bg-white px-8 py-6 text-sm font-bold text-slate-700 shadow-lg">
          Abriendo Lobby {roomCode}...
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md space-y-4 rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-lg">
          <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" />
          <h2 className="font-display text-xl font-bold text-slate-900">
            Sala {roomCode} no encontrada
          </h2>
          <p className="text-xs text-slate-500">
            Es posible que la sala haya expirado o que no pertenezca a tu cuenta
            de Host.
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Barra superior */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-indigo-100 bg-white/95 px-5 py-4 shadow-md shadow-indigo-500/5">
          <div className="flex items-center gap-3">
            <Link
              to="/dashboard"
              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  Lobby en vivo
                </span>
                <span className="tabular-nums text-xs font-bold text-slate-500">
                  {room.questionsSnapshot.length} preguntas en snapshot
                </span>
              </div>
              <h1 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">
                {room.sessionTitle}
              </h1>
            </div>
          </div>

          <button
            type="button"
            disabled={starting || isBattleRoyaleBlocked}
            onClick={() => void handleStartGame()}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-extrabold text-white text-shadow-crisp shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-4 w-4 fill-current" />
            {starting ? 'Iniciando...' : '¡Comenzar partida!'}
          </button>
        </header>

        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
            {errorMsg}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Columna izquierda: PIN + QR */}
          <section className="flex flex-col items-center justify-between rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 p-6 text-center text-white shadow-xl shadow-indigo-500/20 lg:col-span-5 sm:p-8">
            <div className="w-full space-y-4">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold backdrop-blur">
                <QrCode className="h-3.5 w-3.5 text-amber-300" />
                Escanea o ingresa el PIN en quiz.koneko.pro
              </div>

              <div>
                <div className="text-xs font-bold tracking-widest text-indigo-100 uppercase">
                  PIN de la sala
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPin()}
                  className="font-display tabular-nums text-shadow-pop mt-1 inline-flex items-center gap-3 rounded-2xl bg-white/15 px-5 py-2 text-5xl font-black tracking-[0.18em] text-white backdrop-blur transition hover:bg-white/25 sm:text-6xl"
                  title="Copiar PIN"
                >
                  {roomCode}
                  {copiedPin ? (
                    <Check className="h-6 w-6 text-emerald-300" />
                  ) : (
                    <Copy className="h-6 w-6 opacity-80" />
                  )}
                </button>
              </div>

              <div className="mx-auto inline-flex rounded-3xl bg-white p-4 shadow-2xl">
                <QRCodeSVG
                  value={joinUrl}
                  size={196}
                  bgColor="#FFFFFF"
                  fgColor="#0F172A"
                  level="M"
                />
              </div>

              <div className="space-y-2 pt-2">
                <div className="truncate rounded-xl bg-slate-950/25 px-3 py-2 font-mono text-[11px] text-indigo-50">
                  {joinUrl}
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-md transition hover:bg-amber-300"
                  >
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedLink ? '¡Enlace copiado!' : 'Copiar enlace /join'}
                  </button>
                  <Link
                    to={`/join?pin=${roomCode}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/20 px-4 py-2 text-xs font-bold text-white backdrop-blur transition hover:bg-white/30"
                  >
                    Probar /join en nueva pestaña
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* Columna derecha: Configuración + Jugadores */}
          <div className="space-y-6 lg:col-span-7">
            {/* Panel de configuración */}
            <section className="space-y-5 rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-lg shadow-slate-900/5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  Configuración de la partida
                </h2>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                  Snapshot protegido
                </span>
              </div>

              {/* Selector Estándar vs Battle Royale */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void handleModeChange('standard')}
                  className={`rounded-2xl border-2 p-4 text-left transition ${
                    room.gameMode === 'standard'
                      ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/15'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900">
                      <Trophy className="h-4 w-4 text-indigo-600" />
                      Estándar
                    </span>
                    {room.gameMode === 'standard' && (
                      <Check className="h-4 w-4 text-indigo-600" />
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    Todos juegan todas las rondas acumulando puntos por rapidez
                    y racha.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => void handleModeChange('battle_royale')}
                  className={`rounded-2xl border-2 p-4 text-left transition ${
                    room.gameMode === 'battle_royale'
                      ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/15'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900">
                      <Flame className="h-4 w-4 text-rose-600" />
                      Battle Royale
                    </span>
                    {room.gameMode === 'battle_royale' && (
                      <Check className="h-4 w-4 text-rose-600" />
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    Eliminación progresiva por cortes automáticos (mín.{' '}
                    <strong className="tabular-nums">
                      {BATTLE_ROYALE_MIN_PLAYERS}
                    </strong>{' '}
                    jugadores).
                  </p>
                </button>
              </div>

              {/* Curva de cortes Battle Royale */}
              {room.gameMode === 'battle_royale' && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
                  {!curve.valid ? (
                    <div className="flex items-center gap-2.5 text-xs font-bold text-rose-800">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                      <span>
                        Battle Royale requiere mínimo{' '}
                        <span className="tabular-nums">
                          {BATTLE_ROYALE_MIN_PLAYERS}
                        </span>{' '}
                        jugadores. Faltan{' '}
                        <span className="tabular-nums">
                          {Math.max(
                            0,
                            BATTLE_ROYALE_MIN_PLAYERS - playersList.length,
                          )}
                        </span>{' '}
                        para habilitar el inicio.
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-extrabold text-rose-900">
                        <span>Curva automática de eliminación</span>
                        <span className="tabular-nums">
                          {playersList.length} jugadores → 1 ganador
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {curve.rounds.map((r) => (
                          <div
                            key={r.roundNumber}
                            className={`rounded-xl border px-2.5 py-1.5 text-[11px] ${
                              r.isFinale
                                ? 'border-amber-300 bg-amber-100 font-extrabold text-amber-950'
                                : 'border-rose-200 bg-white font-semibold text-slate-700'
                            }`}
                          >
                            <span className="tabular-nums">
                              R{r.roundNumber}:{' '}
                            </span>
                            {r.eliminatedCount > 0 ? (
                              <span className="tabular-nums text-rose-700">
                                -{r.eliminatedCount} (quedan {r.survivingPlayers})
                              </span>
                            ) : (
                              <span className="tabular-nums text-emerald-700">
                                Calentamiento ({r.survivingPlayers})
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Toggle fullSyncMobile */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      Sincronización móvil completa (<code>fullSyncMobile</code>)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Muestra el enunciado y la imagen también en el teléfono del
                      jugador (activado por defecto).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={room.fullSyncMobile}
                  onClick={() => void handleToggleFullSync()}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition ${
                    room.fullSyncMobile ? 'bg-indigo-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      room.fullSyncMobile ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </section>

            {/* Lista en vivo de jugadores */}
            <section className="rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-lg shadow-slate-900/5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-indigo-600" />
                  <h2 className="font-display text-lg font-extrabold text-slate-900">
                    Jugadores conectados
                  </h2>
                </div>
                <span className="tabular-nums rounded-full bg-indigo-50 px-3 py-1 text-xs font-extrabold text-indigo-700">
                  {playersList.length} en sala
                </span>
              </div>

              {playersList.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-10 text-center">
                  <Sparkles className="mx-auto h-8 w-8 text-indigo-400" />
                  <p className="mt-2 text-xs font-bold text-slate-700">
                    Esperando a que entren jugadores...
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Comparte el PIN o abre el enlace <code>/join</code> en otra
                    pestaña para probar la entrada en tiempo real.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {playersList.map((player) => (
                    <div
                      key={player.uid}
                      className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-2.5 shadow-xs"
                    >
                      <AvatarSVG config={player.avatar} size={42} />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-slate-900">
                          {player.nickname}
                        </div>
                        <div className="text-[10px] font-semibold text-emerald-600">
                          {player.isSpectator ? 'Espectador' : 'Listo'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

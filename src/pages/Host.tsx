import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MonitorPlay, Sparkles, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { subscribeToRoomAsHost } from '../lib/roomService';
import type { RoomState } from '../types/quizlab';

export default function Host() {
  const { roomCode = '' } = useParams<{ roomCode: string }>();
  const { isDemoSession } = useAuth();
  const [room, setRoom] = useState<RoomState | null>(null);

  useEffect(() => {
    if (!roomCode) return;
    return subscribeToRoomAsHost(roomCode, isDemoSession, setRoom);
  }, [roomCode, isDemoSession]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="w-full max-w-2xl space-y-6 rounded-3xl border border-indigo-100 bg-white/95 p-8 text-center shadow-xl shadow-indigo-500/10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg">
          <MonitorPlay className="h-7 w-7 text-amber-300" />
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">
            <Sparkles className="h-3.5 w-3.5" />
            Proyector Host · Fase 3
          </span>
          <h1 className="font-display text-3xl font-extrabold text-slate-900">
            {room?.sessionTitle ?? `Sala ${roomCode}`}
          </h1>
          <p className="text-sm text-slate-500">
            Esta vista alojará en la Fase 3 la cuenta regresiva 3-2-1,
            temporizador en vivo, bloqueo de respuestas, Battle Royale, grada de
            espectadores y podio con fuegos artificiales.
          </p>
        </div>

        {room && (
          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <div>
              <div className="text-slate-500">PIN</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-indigo-700">
                {room.roomCode}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Preguntas</div>
              <div className="font-display tabular-nums text-lg font-extrabold text-slate-900">
                {room.questionsSnapshot.length}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Jugadores</div>
              <div className="font-display tabular-nums inline-flex items-center gap-1 text-lg font-extrabold text-emerald-700">
                <Users className="h-4 w-4" />
                {Object.keys(room.players).length}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to={`/lobby/${roomCode}`}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al Lobby
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
          >
            Ir al Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

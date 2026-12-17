import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock, Gamepad2, Sparkles, Users } from 'lucide-react';
import { AvatarSVG, DEFAULT_AVATAR } from '../components/AvatarSVG';
import { useAuth } from '../contexts/AuthContext';
import {
  subscribeToRoomPublicInfo,
  type RoomPublicInfo,
} from '../lib/roomService';
import type { AvatarConfig } from '../types/quizlab';

interface StoredPlayerProfile {
  uid: string;
  nickname: string;
  avatar: AvatarConfig;
  isSpectator?: boolean;
}

export default function Play() {
  const { roomCode = '' } = useParams<{ roomCode: string }>();
  const { isDemoSession } = useAuth();
  const [roomInfo, setRoomInfo] = useState<RoomPublicInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const [profile] = useState<StoredPlayerProfile>(() => {
    try {
      const raw = sessionStorage.getItem(`quizlab_player_profile_${roomCode}`);
      if (raw) return JSON.parse(raw) as StoredPlayerProfile;
    } catch {
      // Ignorar errores de lectura
    }
    return {
      uid: '',
      nickname: 'Jugador',
      avatar: DEFAULT_AVATAR,
    };
  });

  useEffect(() => {
    if (!roomCode) return;
    setLoading(true);
    const unsub = subscribeToRoomPublicInfo(roomCode, isDemoSession, (info) => {
      setRoomInfo(info);
      setLoading(false);
    });
    return unsub;
  }, [roomCode, isDemoSession]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6 rounded-3xl border border-indigo-100 bg-white/95 p-7 text-center shadow-xl shadow-indigo-500/10">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500">
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-indigo-700">
            <Gamepad2 className="h-3.5 w-3.5" />
            PIN {roomCode}
          </span>
          <span className="tabular-nums inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-slate-700">
            <Users className="h-3.5 w-3.5 text-sky-600" />
            {roomInfo?.playersCount ?? 1} en sala
          </span>
        </div>

        <div className="flex flex-col items-center">
          <div className="animate-avatar-hop">
            <AvatarSVG
              config={profile.avatar}
              size={120}
              className="drop-shadow-lg"
            />
          </div>
          <h1 className="font-display mt-3 text-2xl font-extrabold text-slate-900">
            {profile.nickname}
          </h1>
          <p className="mt-1 text-xs font-semibold text-emerald-700">
            {profile.isSpectator
              ? 'Conectado como espectador'
              : '¡Estás dentro de la sala!'}
          </p>
        </div>

        <div className="rounded-2xl border border-violet-100 bg-violet-50/60 p-4 text-xs">
          {loading ? (
            <p className="font-semibold text-slate-600">
              Sincronizando estado de la sala...
            </p>
          ) : !roomInfo ? (
            <p className="font-semibold text-rose-700">
              La sala {roomCode} no está disponible o fue cerrada por el Host.
            </p>
          ) : (
            <div className="space-y-1.5">
              <div className="font-display text-sm font-extrabold text-slate-900">
                {roomInfo.sessionTitle}
              </div>
              <div className="inline-flex items-center gap-1.5 text-indigo-700 font-bold">
                <Clock className="h-3.5 w-3.5" />
                Estado actual: <span className="uppercase">{roomInfo.status}</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Modo {roomInfo.gameMode === 'battle_royale' ? 'Battle Royale' : 'Estándar'} ·
                Vista móvil sincronizada en Fase 3.
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-3 pt-1">
          <Link
            to="/join"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            Cambiar de sala
          </Link>
        </div>
      </div>
    </div>
  );
}

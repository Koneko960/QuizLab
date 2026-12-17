import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Gamepad2,
  Loader2,
  Shuffle,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  AVATAR_ACCESSORIES,
  AVATAR_ANIMALS,
  AVATAR_BACKGROUNDS,
  AvatarSVG,
  DEFAULT_AVATAR,
  getRandomAvatar,
} from '../components/AvatarSVG';
import { useAuth } from '../contexts/AuthContext';
import { checkRoomForJoin, joinRoomAsPlayer } from '../lib/roomService';
import type { AvatarConfig } from '../types/quizlab';

export default function Join() {
  const [searchParams] = useSearchParams();
  const initialPin = (searchParams.get('pin') ?? '')
    .replace(/\D/g, '')
    .slice(0, 6);

  const { signInAsPlayerAnonymously, isDemoSession } = useAuth();
  const navigate = useNavigate();

  const [pin, setPin] = useState(initialPin);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<AvatarConfig>(DEFAULT_AVATAR);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const paramPin = (searchParams.get('pin') ?? '')
      .replace(/\D/g, '')
      .slice(0, 6);
    if (paramPin) {
      setPin(paramPin);
    }
  }, [searchParams]);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanPin = pin.replace(/\D/g, '').slice(0, 6);
    if (cleanPin.length !== 6) {
      setErrorMsg('Ingresa un PIN válido de 6 dígitos.');
      return;
    }

    const cleanName = nickname.trim();
    if (!cleanName) {
      setErrorMsg('Escribe tu alias para que aparezca en el proyector.');
      return;
    }

    setJoining(true);
    try {
      const playerUser = await signInAsPlayerAnonymously();
      const useDemo = isDemoSession || playerUser.uid.startsWith('demo-');

      const roomCheck = await checkRoomForJoin(cleanPin, useDemo);
      if (!roomCheck.exists) {
        setErrorMsg(
          `No encontramos ninguna sala activa con el PIN ${cleanPin}. Verifica el código con el Host.`,
        );
        setJoining(false);
        return;
      }

      if (roomCheck.status === 'finished') {
        setErrorMsg('Esta partida ya finalizó.');
        setJoining(false);
        return;
      }

      const isSpectator = roomCheck.status !== 'lobby';

      await joinRoomAsPlayer(
        {
          roomCode: cleanPin,
          uid: playerUser.uid,
          nickname: cleanName,
          avatar,
          isSpectator,
        },
        useDemo,
      );

      sessionStorage.setItem(
        `quizlab_player_profile_${cleanPin}`,
        JSON.stringify({
          uid: playerUser.uid,
          nickname: cleanName,
          avatar,
          isSpectator,
        }),
      );

      navigate(`/play/${cleanPin}`);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'No pudimos conectarte a la sala.',
      );
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex items-center justify-between">
          <Link to="/login" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20">
              <Sparkles className="h-5 w-5 text-amber-300" />
            </div>
            <span className="font-display text-2xl font-extrabold text-slate-900">
              Quiz<span className="text-indigo-600">Lab</span>
            </span>
          </Link>

          <Link
            to="/login"
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            Soy Host
          </Link>
        </header>

        <form
          onSubmit={(e) => void handleJoin(e)}
          className="grid gap-6 rounded-3xl border border-indigo-100 bg-white/95 p-6 shadow-xl shadow-indigo-500/10 md:grid-cols-12 sm:p-8"
        >
          {/* Datos de acceso */}
          <div className="space-y-5 md:col-span-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-[11px] font-bold text-sky-700">
                <Gamepad2 className="h-3.5 w-3.5" />
                Entrada de Jugador
              </span>
              <h1 className="font-display mt-2 text-2xl font-extrabold text-slate-900">
                Únete a la partida
              </h1>
              <p className="text-xs text-slate-500">
                Personaliza tu avatar SVG y entra en segundos.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700 uppercase">
                PIN de la sala (6 dígitos)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="000000"
                className="font-display tabular-nums w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-2xl font-black tracking-[0.25em] text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700 uppercase">
                Tu alias
              </label>
              <div className="relative">
                <UserCheck className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  maxLength={24}
                  required
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Ej. AjoloteVeloz"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pr-4 pl-10 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={joining}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3.5 text-sm font-extrabold text-white text-shadow-crisp shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {joining ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              {joining ? 'Conectando a la sala...' : '¡Entrar a jugar!'}
            </button>
          </div>

          {/* Selector de Avatar SVG */}
          <div className="space-y-4 rounded-3xl border border-violet-100 bg-gradient-to-b from-violet-50/70 to-sky-50/50 p-5 md:col-span-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-800 uppercase">
                Tu Avatar SVG
              </span>
              <button
                type="button"
                onClick={() => setAvatar(getRandomAvatar())}
                className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs hover:bg-violet-700"
              >
                <Shuffle className="h-3 w-3" />
                Aleatorio
              </button>
            </div>

            <div className="flex justify-center py-1">
              <AvatarSVG
                config={avatar}
                size={116}
                className="drop-shadow-lg"
                title="Tu avatar en QuizLab"
              />
            </div>

            {/* Animal */}
            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-600 uppercase">
                Animal
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {AVATAR_ANIMALS.map((a) => {
                  const active = avatar.animal === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() =>
                        setAvatar((prev) => ({ ...prev, animal: a.id }))
                      }
                      title={a.label}
                      className={`flex flex-col items-center rounded-xl border p-1 transition ${
                        active
                          ? 'border-indigo-500 bg-white ring-2 ring-indigo-500/20'
                          : 'border-transparent bg-white/60 hover:bg-white'
                      }`}
                    >
                      <AvatarSVG
                        config={{
                          animal: a.id,
                          background: avatar.background,
                          accessory: 'none',
                        }}
                        size={32}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fondo */}
            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-600 uppercase">
                Fondo
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AVATAR_BACKGROUNDS.map((bg) => {
                  const active = avatar.background === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      title={bg.label}
                      onClick={() =>
                        setAvatar((prev) => ({ ...prev, background: bg.id }))
                      }
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        active
                          ? 'scale-110 border-slate-900 shadow'
                          : 'border-white hover:scale-105'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${bg.from}, ${bg.to})`,
                      }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Accesorio */}
            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-600 uppercase">
                Accesorio
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AVATAR_ACCESSORIES.map((acc) => {
                  const active = avatar.accessory === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() =>
                        setAvatar((prev) => ({ ...prev, accessory: acc.id }))
                      }
                      className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {acc.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

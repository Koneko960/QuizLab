import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Flame, Minus } from 'lucide-react';
import { AvatarSVG } from './AvatarSVG';
import type { LeaderboardEntry } from '../types/quizlab';

interface AnimatedLeaderboardProps {
  entries: LeaderboardEntry[];
  maxItems?: number;
}

function AnimatedScore({ target }: { target: number }) {
  const [display, setDisplay] = useState(0);
  const prevRef = useRef(0);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = target;
    if (startVal === endVal) {
      setDisplay(endVal);
      return;
    }

    const duration = 650;
    const startTime = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round(startVal + (endVal - startVal) * eased);
      setDisplay(nextVal);
      if (t < 1) {
        raf = window.requestAnimationFrame(step);
      } else {
        prevRef.current = endVal;
      }
    };

    raf = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(raf);
      prevRef.current = endVal;
    };
  }, [target]);

  return <>{display.toLocaleString()} pts</>;
}

export function AnimatedLeaderboard({
  entries,
  maxItems = 10,
}: AnimatedLeaderboardProps) {
  const visible = entries.slice(0, maxItems);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    setSettled(false);
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setSettled(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [entries]);

  return (
    <div className="space-y-2.5">
      {visible.map((entry) => {
        const deltaRows = entry.previousRank - entry.rank;
        const offsetPx = settled ? 0 : deltaRows * 74;

        return (
          <div
            key={entry.uid}
            style={{ transform: `translateY(${offsetPx}px)` }}
            className={`flex items-center justify-between gap-4 rounded-2xl border p-3.5 ${
              settled ? 'transition-transform duration-700 ease-out' : ''
            } ${
              entry.eliminated
                ? 'border-slate-200 bg-slate-50 opacity-65'
                : entry.rank === 1
                  ? 'border-amber-300 bg-amber-50/75 shadow-sm'
                  : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="tabular-nums flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-sm font-black text-white">
                #{entry.rank}
              </span>
              <AvatarSVG config={entry.avatar} size={42} />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-base font-extrabold text-slate-900">
                    {entry.nickname}
                  </span>

                  {entry.rankDelta > 0 ? (
                    <span className="tabular-nums inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-700">
                      <ArrowUp className="h-3 w-3" />+{entry.rankDelta}
                    </span>
                  ) : entry.rankDelta < 0 ? (
                    <span className="tabular-nums inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-black text-rose-700">
                      <ArrowDown className="h-3 w-3" />
                      {entry.rankDelta}
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                      <Minus className="h-3 w-3" />
                    </span>
                  )}

                  {entry.streak >= 2 && (
                    <span className="tabular-nums inline-flex items-center gap-0.5 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-extrabold text-orange-700">
                      <Flame className="h-3 w-3" />
                      {entry.streak}
                    </span>
                  )}

                  {entry.eliminated && (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                      Espectador
                    </span>
                  )}
                </div>

                <div className="text-[11px] text-slate-500">
                  <span className="tabular-nums">
                    {entry.correctCount} aciertos
                  </span>
                </div>
              </div>
            </div>

            <div className="font-display tabular-nums text-xl font-black text-indigo-700">
              <AnimatedScore target={entry.score} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import type { QuestionOption } from '../types/quizlab';

interface SortableSequenceListProps {
  order: string[];
  items: QuestionOption[];
  onChangeOrder: (nextOrder: string[]) => void;
  disabled?: boolean;
}

interface DragState {
  id: string;
  pointerId: number;
  startY: number;
  offsetY: number;
}

export function SortableSequenceList({
  order,
  items,
  onChangeOrder,
  disabled = false,
}: SortableSequenceListProps) {
  const [tapSelectedId, setTapSelectedId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const prevTopsRef = useRef<Record<string, number>>({});
  const dragStateRef = useRef<DragState | null>(null);
  dragStateRef.current = dragState;

  const captureRects = () => {
    const tops: Record<string, number> = {};
    for (const id of order) {
      const el = itemRefs.current[id];
      if (el) {
        tops[id] = el.getBoundingClientRect().top;
      }
    }
    prevTopsRef.current = tops;
  };

  useLayoutEffect(() => {
    const prevTops = prevTopsRef.current;
    if (Object.keys(prevTops).length === 0) return;

    const activeId = dragStateRef.current?.id;

    for (const id of order) {
      if (id === activeId) continue;
      const el = itemRefs.current[id];
      const oldTop = prevTops[id];
      if (!el || oldTop === undefined) continue;

      const newTop = el.getBoundingClientRect().top;
      const deltaY = oldTop - newTop;
      if (Math.abs(deltaY) < 1) continue;

      el.style.transition = 'none';
      el.style.transform = `translateY(${deltaY}px)`;
      // Force layout for smooth FLIP transition
      void el.getBoundingClientRect();

      window.requestAnimationFrame(() => {
        el.style.transition = 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translateY(0px)';
      });
    }

    prevTopsRef.current = {};
  }, [order]);

  const moveByArrow = (index: number, dir: -1 | 1) => {
    if (disabled) return;
    const target = index + dir;
    if (target < 0 || target >= order.length) return;
    captureRects();
    const next = [...order];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChangeOrder(next);
  };

  const handleTapSwap = (id: string) => {
    if (disabled || dragState) return;
    if (!tapSelectedId) {
      setTapSelectedId(id);
      return;
    }
    if (tapSelectedId === id) {
      setTapSelectedId(null);
      return;
    }
    const idxA = order.indexOf(tapSelectedId);
    const idxB = order.indexOf(id);
    if (idxA !== -1 && idxB !== -1) {
      captureRects();
      const next = [...order];
      [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      onChangeOrder(next);
    }
    setTapSelectedId(null);
  };

  const handleGripPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    id: string,
  ) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    setTapSelectedId(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      id,
      pointerId: e.pointerId,
      startY: e.clientY,
      offsetY: 0,
    });
  };

  const handleGripPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const currentDrag = dragStateRef.current;
    if (!currentDrag || currentDrag.pointerId !== e.pointerId) return;

    const nextOffsetY = e.clientY - currentDrag.startY;
    const currentIndex = order.indexOf(currentDrag.id);
    const draggedEl = itemRefs.current[currentDrag.id];

    if (currentIndex === -1 || !draggedEl) {
      setDragState({ ...currentDrag, offsetY: nextOffsetY });
      return;
    }

    const draggedRect = draggedEl.getBoundingClientRect();
    const draggedCenterY = draggedRect.top + draggedRect.height / 2;

    if (currentIndex > 0) {
      const prevId = order[currentIndex - 1];
      const prevEl = itemRefs.current[prevId];
      if (prevEl) {
        const prevRect = prevEl.getBoundingClientRect();
        const prevCenterY = prevRect.top + prevRect.height / 2;
        if (draggedCenterY < prevCenterY) {
          captureRects();
          const rowStep = draggedRect.top - prevRect.top;
          const nextOrder = [...order];
          [nextOrder[currentIndex - 1], nextOrder[currentIndex]] = [
            nextOrder[currentIndex],
            nextOrder[currentIndex - 1],
          ];
          onChangeOrder(nextOrder);
          setDragState({
            ...currentDrag,
            startY: currentDrag.startY - rowStep,
            offsetY: nextOffsetY + rowStep,
          });
          return;
        }
      }
    }

    if (currentIndex < order.length - 1) {
      const nextId = order[currentIndex + 1];
      const nextEl = itemRefs.current[nextId];
      if (nextEl) {
        const nextRect = nextEl.getBoundingClientRect();
        const nextCenterY = nextRect.top + nextRect.height / 2;
        if (draggedCenterY > nextCenterY) {
          captureRects();
          const rowStep = nextRect.top - draggedRect.top;
          const nextOrder = [...order];
          [nextOrder[currentIndex], nextOrder[currentIndex + 1]] = [
            nextOrder[currentIndex + 1],
            nextOrder[currentIndex],
          ];
          onChangeOrder(nextOrder);
          setDragState({
            ...currentDrag,
            startY: currentDrag.startY + rowStep,
            offsetY: nextOffsetY - rowStep,
          });
          return;
        }
      }
    }

    setDragState({ ...currentDrag, offsetY: nextOffsetY });
  };

  const handleGripPointerEnd = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const currentDrag = dragStateRef.current;
    if (!currentDrag || currentDrag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragState(null);
  };

  return (
    <div className="space-y-2 select-none">
      {(order ?? []).map((id, idx) => {
        const item = (items ?? []).find((entry) => entry.id === id);
        const isDragging = dragState?.id === id;
        const isTapPicked = tapSelectedId === id;

        return (
          <div
            key={id}
            ref={(el) => {
              itemRefs.current[id] = el;
            }}
            onClick={() => handleTapSwap(id)}
            style={
              isDragging
                ? {
                    transform: `translateY(${dragState.offsetY}px) scale(1.02)`,
                  }
                : undefined
            }
            className={`relative flex cursor-pointer items-center justify-between gap-2 rounded-2xl border-2 p-3 transition-shadow duration-300 ${
              isDragging
                ? 'z-20 border-indigo-500 bg-indigo-50/95 shadow-xl shadow-indigo-500/20'
                : isTapPicked
                  ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                disabled={disabled}
                aria-label={`Arrastrar ${item?.text ?? id}`}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => handleGripPointerDown(e, id)}
                onPointerMove={handleGripPointerMove}
                onPointerUp={handleGripPointerEnd}
                onPointerCancel={handleGripPointerEnd}
                className="touch-none rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600 cursor-grab active:cursor-grabbing disabled:opacity-30"
              >
                <GripVertical className="h-4 w-4" />
              </button>

              <span className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-xs font-black text-slate-950">
                {idx + 1}
              </span>

              <span className="truncate text-sm font-bold text-slate-900">
                {item?.text ?? id}
              </span>
            </div>

            <div
              className="flex shrink-0 items-center gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                disabled={disabled || idx === 0}
                onClick={() => moveByArrow(idx, -1)}
                aria-label="Subir"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={disabled || idx === order.length - 1}
                onClick={() => moveByArrow(idx, 1)}
                aria-label="Bajar"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

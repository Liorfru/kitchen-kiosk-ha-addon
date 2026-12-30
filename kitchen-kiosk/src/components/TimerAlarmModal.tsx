import React from 'react';
import { BellRing, Check, PauseCircle, Plus } from 'lucide-react';
import type { KitchenTimer } from '../types';
import { formatCountdown } from '../lib/kitchenUtils';

interface TimerAlarmModalProps {
  finishedTimers: KitchenTimer[];
  nowMs: number;
  musicPausedForAlarm: boolean;
  onDismissOne: (id: string) => void;
  onSnoozeOne: (id: string) => void;
  onDismissAll: () => void;
}

/**
 * Global full-screen alarm overlay that pops up over ANY tab (and wakes the screensaver)
 * whenever one or more kitchen timers finish. Supports multiple concurrent ringing timers
 * cleanly, with tap-anywhere dismiss and individual +1 min snooze.
 */
export const TimerAlarmModal: React.FC<TimerAlarmModalProps> = ({
  finishedTimers,
  nowMs,
  musicPausedForAlarm,
  onDismissOne,
  onSnoozeOne,
  onDismissAll
}) => {
  if (finishedTimers.length === 0) return null;

  const isMulti = finishedTimers.length > 1;

  return (
    <div
      dir="rtl"
      onClick={onDismissAll}
      className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-6 cursor-pointer select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-kiosk-surface border-4 border-amber-400 rounded-3xl p-7 shadow-2xl space-y-6 text-center"
      >
        {/* Flashing Bell Header */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-20 h-20 rounded-full bg-amber-500/25 border-2 border-amber-400 flex items-center justify-center animate-bounce">
            <BellRing className="w-11 h-11 text-amber-300" />
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-amber-300">
            {isMulti ? `${finishedTimers.length} טיימרים הסתיימו!` : 'הטיימר הסתיים!'}
          </h2>
          {musicPausedForAlarm && (
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-semibold">
              <PauseCircle className="w-4 h-4 text-rose-400" />
              <span>המוזיקה הושהתה ותחזור לנגן מיד לאחר האישור</span>
            </div>
          )}
        </div>

        {/* List of All Currently Ringing Timers */}
        <div className="space-y-3 max-h-[42vh] overflow-y-auto">
          {finishedTimers.map((t) => {
            const overdueSec = t.finishedAt
              ? Math.max(0, Math.floor((nowMs - t.finishedAt) / 1000))
              : 0;
            return (
              <div
                key={t.id}
                className="bg-kiosk-card border-2 border-amber-400/60 rounded-2xl px-5 py-4 flex items-center justify-between gap-4 flex-wrap"
              >
                <div className="text-right min-w-0 flex-1">
                  <div className="text-xl sm:text-2xl font-bold text-slate-100 truncate">
                    {t.label}
                  </div>
                  <div
                    dir="ltr"
                    className="text-sm font-mono font-bold text-amber-300 mt-0.5 text-right"
                  >
                    +{formatCountdown(overdueSec)}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSnoozeOne(t.id)}
                    className="h-12 px-4 rounded-xl bg-kiosk-surface hover:bg-kiosk-cardHover border border-kiosk-border text-slate-200 font-bold text-sm flex items-center gap-1.5 active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>1 דקה</span>
                  </button>
                  {isMulti && (
                    <button
                      type="button"
                      onClick={() => onDismissOne(t.id)}
                      className="h-12 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 font-bold text-sm flex items-center gap-1.5 active:scale-95"
                    >
                      <Check className="w-4 h-4" />
                      <span>אשר</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Giant Dismiss-All Touch Button */}
        <button
          type="button"
          onClick={onDismissAll}
          className="w-full py-5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-2xl shadow-xl active:scale-[0.99]"
        >
          {isMulti ? 'עצור אזעקה ואשר את כולם ✓' : 'עצור אזעקה · אישור ✓'}
        </button>

        <div className="text-xs text-slate-400">
          ניתן גם לגעת בכל מקום על המסך כדי לעצור את הצפצוף
        </div>
      </div>
    </div>
  );
};

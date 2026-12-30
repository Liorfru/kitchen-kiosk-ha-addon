import React, { useEffect, useState } from 'react';
import { StickyNote } from 'lucide-react';
import type { FamilyNote, WeatherData } from '../types';
import { WeatherIcon } from './WeatherIcon';

interface ScreensaverOverlayProps {
  now: Date;
  weather: WeatherData | null;
  notes: FamilyNote[];
  dimLevel: number;
  nextEventTitle?: string;
  onWake: () => void;
}

const NOTE_PALETTE: Record<
  FamilyNote['color'],
  { card: string; icon: string; badge: string }
> = {
  amber: {
    card: 'bg-amber-500/20 border-amber-400/70 text-amber-50 shadow-amber-500/10',
    icon: 'text-amber-300',
    badge: 'bg-amber-400'
  },
  teal: {
    card: 'bg-teal-500/20 border-teal-400/70 text-teal-50 shadow-teal-500/10',
    icon: 'text-teal-300',
    badge: 'bg-teal-400'
  },
  rose: {
    card: 'bg-rose-500/20 border-rose-400/70 text-rose-50 shadow-rose-500/10',
    icon: 'text-rose-300',
    badge: 'bg-rose-400'
  },
  indigo: {
    card: 'bg-indigo-500/20 border-indigo-400/70 text-indigo-50 shadow-indigo-500/10',
    icon: 'text-indigo-300',
    badge: 'bg-indigo-400'
  }
};

export const ScreensaverOverlay: React.FC<ScreensaverOverlayProps> = ({
  now,
  weather,
  notes,
  dimLevel,
  nextEventTitle,
  onWake
}) => {
  // Subtle pixel shift every 60 seconds to prevent screen burn-in on always-on tablet
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const id = setInterval(() => {
      setOffset({
        x: Math.round((Math.random() - 0.5) * 40),
        y: Math.round((Math.random() - 0.5) * 24)
      });
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');

  const dateLine = now.toLocaleDateString('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });

  const opacity = Math.max(0.7, Math.min(0.98, dimLevel || 0.92));

  return (
    <div
      onClick={onWake}
      onTouchStart={onWake}
      style={{ backgroundColor: `rgba(4, 6, 10, ${opacity})` }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center cursor-pointer select-none overflow-hidden"
    >
      <div
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
        className="transition-transform duration-1000 text-center space-y-5 px-8 w-full max-w-4xl"
      >
        {/* Clock + Date + Weather */}
        <div className="space-y-3">
          <div className="text-[104px] sm:text-[136px] font-mono font-bold leading-none tracking-tight text-slate-200/85 tabular-nums">
            {hours}:{minutes}
          </div>
          <div className="flex items-center justify-center gap-4 flex-wrap">
            <div className="text-2xl text-slate-300 font-medium">{dateLine}</div>
            {weather && (
              <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-white/5 border border-white/15 text-slate-200">
                <WeatherIcon icon={weather.current.icon} className="w-6 h-6" />
                <span className="text-xl font-bold tabular-nums">{weather.current.temp}°C</span>
                <span className="text-sm text-slate-400">{weather.city}</span>
              </div>
            )}
          </div>
        </div>

        {/* Prominent Colored Fridge Notes on Screensaver */}
        {notes.length > 0 && (
          <div dir="rtl" className="pt-3 w-full">
            <div
              className={`grid gap-3.5 mx-auto ${
                notes.length === 1
                  ? 'grid-cols-1 max-w-xl'
                  : 'grid-cols-1 sm:grid-cols-2 max-w-3xl'
              }`}
            >
              {notes.slice(0, 4).map((n) => {
                const palette = NOTE_PALETTE[n.color] || NOTE_PALETTE.amber;
                return (
                  <div
                    key={n.id}
                    className={`rounded-2xl border-2 px-5 py-4 text-right shadow-xl flex items-start gap-3.5 ${palette.card}`}
                  >
                    <div className="pt-1 shrink-0">
                      <StickyNote className={`w-6 h-6 ${palette.icon}`} />
                    </div>
                    <div className="text-lg sm:text-xl font-bold leading-snug whitespace-pre-wrap break-words flex-1">
                      {n.text}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {nextEventTitle && (
          <div className="text-base text-slate-300 pt-1">הבא ביומן: {nextEventTitle}</div>
        )}

        <div className="text-xs text-slate-600 pt-4">לחצו בכל מקום כדי להעיר את המסך</div>
      </div>
    </div>
  );
};

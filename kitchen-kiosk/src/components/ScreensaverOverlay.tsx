import React, { useEffect, useState } from 'react';
import type { WeatherData } from '../types';
import { WeatherIcon } from './WeatherIcon';

interface ScreensaverOverlayProps {
  now: Date;
  weather: WeatherData | null;
  dimLevel: number;
  nextEventTitle?: string;
  onWake: () => void;
}

export const ScreensaverOverlay: React.FC<ScreensaverOverlayProps> = ({
  now,
  weather,
  dimLevel,
  nextEventTitle,
  onWake
}) => {
  // Subtle pixel shift every 60 seconds to prevent screen burn-in on always-on tablet
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const id = setInterval(() => {
      setOffset({
        x: Math.round((Math.random() - 0.5) * 44),
        y: Math.round((Math.random() - 0.5) * 28)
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
      className="fixed inset-0 z-50 flex flex-col items-center justify-center cursor-pointer select-none"
    >
      <div
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
        className="transition-transform duration-1000 text-center space-y-5 px-8"
      >
        <div className="text-[112px] sm:text-[148px] font-mono font-bold leading-none tracking-tight text-slate-200/80 tabular-nums">
          {hours}:{minutes}
        </div>
        <div className="text-2xl text-slate-400 font-medium">{dateLine}</div>

        {weather && (
          <div className="inline-flex items-center gap-3 px-6 py-3 rounded-full bg-white/5 border border-white/10 text-slate-300">
            <WeatherIcon icon={weather.current.icon} className="w-7 h-7" />
            <span className="text-2xl font-bold tabular-nums">{weather.current.temp}°C</span>
            <span className="text-sm text-slate-400">{weather.city}</span>
          </div>
        )}

        {nextEventTitle && (
          <div className="text-base text-slate-400 pt-2">הבא ביומן: {nextEventTitle}</div>
        )}

        <div className="text-xs text-slate-600 pt-8">לחצו בכל מקום כדי להעיר את המסך</div>
      </div>
    </div>
  );
};

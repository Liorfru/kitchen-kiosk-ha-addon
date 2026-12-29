import React from 'react';
import {
  Calendar,
  ChefHat,
  Flame,
  Instagram,
  Minus,
  Plus,
  ShoppingCart,
  Snowflake,
  StickyNote,
  Thermometer,
  Timer,
  Wind
} from 'lucide-react';
import type {
  FamilyNote,
  HaEntity,
  LocalCalendarEvent,
  NavTab,
  Recipe,
  ShoppingItem,
  WeatherData
} from '../types';
import { WeatherIcon } from './WeatherIcon';
import { YouTubeMusicCard } from './YouTubeMusicCard';

interface HomeOverviewProps {
  haMode: string;
  haEntities: HaEntity[];
  selectedEntities: string[];
  defaultSpeakerId: string;
  onSelectDefaultSpeaker: (entityId: string) => void;
  onStatesUpdated: (states: HaEntity[]) => void;
  onCallHa: (domain: string, service: string, payload: Record<string, any>) => void;
  weather: WeatherData | null;
  recipes: Recipe[];
  onOpenRecipe: (recipe: Recipe) => void;
  shoppingItems: ShoppingItem[];
  shoppingSyncMode: string;
  shoppingGroupCode: string;
  notes: FamilyNote[];
  events: LocalCalendarEvent[];
  onNavigate: (tab: NavTab) => void;
  onStartQuickTimer: (label: string, seconds: number) => void;
}

export const HomeOverview: React.FC<HomeOverviewProps> = ({
  haMode,
  haEntities,
  selectedEntities,
  defaultSpeakerId,
  onSelectDefaultSpeaker,
  onStatesUpdated,
  onCallHa,
  weather,
  recipes,
  onOpenRecipe,
  shoppingItems,
  shoppingSyncMode,
  shoppingGroupCode,
  notes,
  events,
  onNavigate,
  onStartQuickTimer
}) => {
  const entityById = new Map(haEntities.map((e) => [e.entity_id, e]));
  const hasCustomSelection = selectedEntities.length > 0;
  const chosenEntities = hasCustomSelection
    ? selectedEntities.map((id) => entityById.get(id)).filter((e): e is HaEntity => Boolean(e))
    : [];

  const allSpeakers = haEntities.filter((e) => e.entity_id.startsWith('media_player.'));
  const customSpeakers = chosenEntities.filter((e) => e.entity_id.startsWith('media_player.'));
  const speakers = customSpeakers.length > 0 ? customSpeakers : allSpeakers;

  const customClimates = chosenEntities.filter((e) => e.entity_id.startsWith('climate.'));
  const climates =
    customClimates.length > 0
      ? customClimates
      : haEntities.filter((e) => e.entity_id.startsWith('climate.')).slice(0, 1);

  const customSensors = chosenEntities.filter(
    (e) => e.entity_id.startsWith('sensor.') || e.entity_id.startsWith('binary_sensor.')
  );
  const USEFUL_SENSOR_CLASSES = new Set(['temperature', 'humidity', 'door', 'window', 'lock']);
  const sensors = hasCustomSelection
    ? customSensors
    : haEntities
        .filter((e) => {
          if (!e.entity_id.startsWith('sensor.') && !e.entity_id.startsWith('binary_sensor.')) {
            return false;
          }
          if (e.state === 'unknown' || e.state === 'unavailable') return false;
          const dc = String(e.attributes?.device_class || '').toLowerCase();
          return USEFUL_SENSOR_CLASSES.has(dc);
        })
        .slice(0, 3);

  const activeShopping = shoppingItems.filter((i) => i.status === 'ACTIVE');
  const todayStr = new Date().toISOString().slice(0, 10);

  const combinedEvents = events
    .map((e) => ({
      id: e.id,
      title: e.title,
      date: e.date,
      time: e.startTime,
      calendar: e.calendar
    }))
    .filter((e) => e.date >= todayStr)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 4);

  const pinnedRecipes = [
    ...recipes.filter((r) => r.favorite),
    ...recipes.filter((r) => !r.favorite)
  ].slice(0, 4);

  return (
    <div className="h-full overflow-y-auto p-5 space-y-5">
      {/* Row 1: YouTube Music Google Speakers Player + Weather / Climate */}
      <div className="grid grid-cols-12 gap-5">
        <YouTubeMusicCard
          haMode={haMode}
          speakers={speakers}
          defaultSpeakerId={defaultSpeakerId}
          onSelectDefaultSpeaker={onSelectDefaultSpeaker}
          onCallHa={onCallHa}
          onStatesUpdated={onStatesUpdated}
        />

        {/* Weather + Main AC Climate (5 cols) */}
        <section className="col-span-12 lg:col-span-5 flex flex-col gap-5">
          {/* Weather Card */}
          <div className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-400">
                  {weather?.city || 'Tel Aviv'}
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-4xl font-bold tabular-nums">
                    {weather?.current.temp ?? '--'}°C
                  </span>
                  <span className="text-sm text-slate-400">
                    מרגיש {weather?.current.feelsLike ?? '--'}°C
                  </span>
                </div>
                <div className="text-sm text-slate-300 mt-1">{weather?.current.label || '...'}</div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <WeatherIcon icon={weather?.current.icon} className="w-12 h-12" />
                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <span className="flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5" />
                    {weather?.current.windKmh ?? 0} km/h
                  </span>
                  <span>💧 {weather?.current.humidity ?? 0}%</span>
                </div>
              </div>
            </div>

            {weather?.hourly && weather.hourly.length > 0 && (
              <div className="grid grid-cols-5 gap-2 mt-4 pt-3 border-t border-kiosk-border/70">
                {weather.hourly.slice(0, 5).map((h) => (
                  <div
                    key={h.time}
                    className="bg-kiosk-card rounded-xl py-2 px-1 text-center flex flex-col items-center gap-1"
                  >
                    <span className="text-xs text-slate-400 font-mono">{h.time}</span>
                    <WeatherIcon icon={h.icon} className="w-4 h-4" />
                    <span className="text-sm font-semibold">{h.temp}°</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Primary Climate Card */}
          {climates[0] && (
            <div className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <Thermometer className="w-4 h-4 text-teal-400" />
                  <span>{climates[0].attributes?.friendly_name || climates[0].entity_id}</span>
                </div>
                <div className="flex items-baseline gap-3 mt-1.5">
                  <span className="text-3xl font-bold tabular-nums text-teal-300">
                    {climates[0].attributes?.temperature ?? 22}°C
                  </span>
                  <span className="text-sm text-slate-400">
                    כעת {climates[0].attributes?.current_temperature ?? '--'}°C
                  </span>
                </div>
                <div className="flex gap-2 mt-3">
                  {(['off', 'cool', 'heat'] as const).map((mode) => {
                    const active = climates[0].state === mode;
                    return (
                      <button
                        key={mode}
                        onClick={() =>
                          onCallHa('climate', 'set_hvac_mode', {
                            entity_id: climates[0].entity_id,
                            hvac_mode: mode
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border ${
                          active
                            ? mode === 'heat'
                              ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                              : mode === 'cool'
                                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                                : 'bg-slate-600/40 border-slate-400 text-slate-100'
                            : 'bg-kiosk-card border-kiosk-border text-slate-400'
                        }`}
                      >
                        {mode === 'cool' && <Snowflake className="w-3.5 h-3.5" />}
                        {mode === 'heat' && <Flame className="w-3.5 h-3.5" />}
                        <span className="uppercase">{mode}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  onClick={() =>
                    onCallHa('climate', 'set_temperature', {
                      entity_id: climates[0].entity_id,
                      temperature: Math.min(30, (climates[0].attributes?.temperature ?? 22) + 1)
                    })
                  }
                  className="w-12 h-12 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center active:scale-95"
                  aria-label="Increase temperature"
                >
                  <Plus className="w-5 h-5" />
                </button>
                <button
                  onClick={() =>
                    onCallHa('climate', 'set_temperature', {
                      entity_id: climates[0].entity_id,
                      temperature: Math.max(16, (climates[0].attributes?.temperature ?? 22) - 1)
                    })
                  }
                  className="w-12 h-12 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center active:scale-95"
                  aria-label="Decrease temperature"
                >
                  <Minus className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Recipes Strip + Shopping List Preview + Calendar/Notes */}
      <div className="grid grid-cols-12 gap-5">
        {/* Wife's Recipes Quick Access (5 cols) */}
        <section className="col-span-12 lg:col-span-5 bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ChefHat className="w-5 h-5 text-amber-400" />
              <h2 className="text-lg font-semibold">מתכונים · Recipes</h2>
            </div>
            <button
              onClick={() => onNavigate('recipes')}
              className="text-sm text-amber-400 hover:text-amber-300 font-medium px-3 py-1.5 rounded-lg bg-amber-500/10"
            >
              כל המתכונים ({recipes.length}) ←
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {pinnedRecipes.map((r) => (
              <button
                key={r.id}
                onClick={() => onOpenRecipe(r)}
                dir="rtl"
                className="bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border rounded-xl p-3.5 text-right flex flex-col justify-between min-h-[104px] transition-colors"
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  {r.sourceType === 'instagram' ? (
                    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-pink-500/15 text-pink-300 border border-pink-500/30">
                      <Instagram className="w-3 h-3" /> Reel
                    </span>
                  ) : (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300">
                      {r.tags[0] || 'מתכון'}
                    </span>
                  )}
                  {r.cookMinutes > 0 && (
                    <span className="text-xs text-slate-400">{r.cookMinutes} דק׳</span>
                  )}
                </div>
                <div className="font-semibold text-sm text-slate-100 line-clamp-2 mt-2">
                  {r.title}
                </div>
              </button>
            ))}
          </div>

          {/* 1-Tap Quick Kitchen Timers */}
          <div className="pt-2 border-t border-kiosk-border/70 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs text-slate-400 flex items-center gap-1.5">
              <Timer className="w-4 h-4 text-amber-400" /> טיימר מהיר:
            </span>
            <div className="flex gap-2">
              {[5, 10, 15, 25].map((min) => (
                <button
                  key={min}
                  onClick={() => onStartQuickTimer(`טיימר ${min} דק׳`, min * 60)}
                  className="px-3 py-1.5 rounded-lg bg-kiosk-card hover:bg-amber-500/20 border border-kiosk-border text-xs font-semibold text-amber-200"
                >
                  {min}m
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Shopping List Synced Widget (4 cols) */}
        <section
          dir="rtl"
          className="col-span-12 lg:col-span-4 bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-emerald-400" />
              <h2 className="text-lg font-semibold">רשימת קניות</h2>
            </div>
            <button
              onClick={() => onNavigate('shopping')}
              className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium"
            >
              {shoppingSyncMode === 'synced'
                ? `מסונכרן · ${shoppingGroupCode}`
                : `${activeShopping.length} פריטים`}
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto max-h-[210px]">
            {activeShopping.length === 0 ? (
              <div className="text-sm text-slate-400 py-6 text-center">
                רשימת הקניות ריקה — הכל בבית! 🎉
              </div>
            ) : (
              activeShopping.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  onClick={() => onNavigate('shopping')}
                  className="flex items-center justify-between bg-kiosk-card rounded-xl px-3.5 py-2.5 border border-kiosk-border cursor-pointer hover:bg-kiosk-cardHover"
                >
                  <span className="text-sm font-medium text-slate-100 truncate">{item.name}</span>
                  {item.quantity && (
                    <span className="text-xs text-slate-400 mr-2 shrink-0">{item.quantity}</span>
                  )}
                </div>
              ))
            )}
          </div>

          <button
            onClick={() => onNavigate('shopping')}
            className="w-full py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-sm font-semibold"
          >
            פתח רשימת קניות מלאה ({activeShopping.length})
          </button>
        </section>

        {/* Calendar & Fridge Notes (3 cols) */}
        <section
          dir="rtl"
          className="col-span-12 lg:col-span-3 bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-indigo-400" />
              <h2 className="text-lg font-semibold">יומן ופתקים</h2>
            </div>
            <button
              onClick={() => onNavigate('calendar')}
              className="text-xs text-indigo-300 hover:text-indigo-200"
            >
              עוד ←
            </button>
          </div>

          <div className="space-y-2">
            {combinedEvents.length === 0 ? (
              <div className="text-xs text-slate-400 py-2">אין אירועים קרובים</div>
            ) : (
              combinedEvents.slice(0, 3).map((ev) => (
                <div
                  key={ev.id}
                  className="bg-kiosk-card rounded-xl px-3 py-2 border border-kiosk-border"
                >
                  <div className="flex items-center justify-between text-xs text-indigo-300 font-mono">
                    <span>{ev.date === todayStr ? 'היום' : ev.date.slice(5)}</span>
                    <span>{ev.time}</span>
                  </div>
                  <div className="text-sm font-medium text-slate-100 mt-0.5 truncate">
                    {ev.title}
                  </div>
                </div>
              ))
            )}
          </div>

          {notes.length > 0 && (
            <div className="pt-2 border-t border-kiosk-border/70 space-y-2">
              {notes.slice(0, 4).map((n) => {
                const styleMap: Record<
                  FamilyNote['color'],
                  { card: string; icon: string }
                > = {
                  amber: {
                    card: 'bg-amber-500/15 border-amber-500/40 text-amber-100',
                    icon: 'text-amber-400'
                  },
                  teal: {
                    card: 'bg-teal-500/15 border-teal-500/40 text-teal-100',
                    icon: 'text-teal-400'
                  },
                  rose: {
                    card: 'bg-rose-500/15 border-rose-500/40 text-rose-100',
                    icon: 'text-rose-400'
                  },
                  indigo: {
                    card: 'bg-indigo-500/15 border-indigo-500/40 text-indigo-100',
                    icon: 'text-indigo-400'
                  }
                };
                const palette = styleMap[n.color] || styleMap.amber;
                return (
                  <div
                    key={n.id}
                    onClick={() => onNavigate('calendar')}
                    className={`flex items-start gap-2 border rounded-xl px-3 py-2 text-xs cursor-pointer ${palette.card}`}
                  >
                    <StickyNote className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${palette.icon}`} />
                    <span className="line-clamp-2">{n.text}</span>
                  </div>
                );
              })}
            </div>
          )}

          {sensors.length > 0 && (
            <div className="pt-2 border-t border-kiosk-border/70 flex flex-wrap gap-1.5">
              {sensors.map((s) => (
                <span
                  key={s.entity_id}
                  className="text-xs px-2 py-1 rounded-lg bg-kiosk-card text-slate-300 border border-kiosk-border"
                >
                  {s.attributes?.friendly_name?.split('·')[0]?.trim() || s.entity_id}:{' '}
                  <strong>
                    {s.state}
                    {s.attributes?.unit_of_measurement || ''}
                  </strong>
                </span>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

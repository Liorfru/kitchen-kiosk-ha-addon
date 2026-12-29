import React, { useState } from 'react';
import {
  Calendar,
  ChefHat,
  Flame,
  Instagram,
  Lightbulb,
  Minus,
  Plus,
  ShoppingCart,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  StickyNote,
  Thermometer,
  Timer,
  Wind,
  X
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
import { EntityPicker } from './EntityPicker';

interface HomeOverviewProps {
  haMode: string;
  haEntities: HaEntity[];
  selectedEntities: string[];
  onSaveSelectedEntities: (nextIds: string[]) => void;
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

const TILE_DOMAINS = new Set(['light', 'switch', 'fan', 'cover', 'input_boolean', 'lock', 'media_player']);

export const HomeOverview: React.FC<HomeOverviewProps> = ({
  haMode,
  haEntities,
  selectedEntities,
  onSaveSelectedEntities,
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
  const [showCustomize, setShowCustomize] = useState(false);

  const entityById = new Map(haEntities.map((e) => [e.entity_id, e]));
  const hasCustomSelection = selectedEntities.length > 0;
  const chosenEntities = hasCustomSelection
    ? selectedEntities.map((id) => entityById.get(id)).filter((e): e is HaEntity => Boolean(e))
    : [];

  const quickTiles = hasCustomSelection
    ? chosenEntities.filter((e) => TILE_DOMAINS.has(e.entity_id.split('.')[0]))
    : [
        ...haEntities.filter((e) => e.entity_id.startsWith('light.')).slice(0, 4),
        ...haEntities.filter((e) => e.entity_id.startsWith('switch.')).slice(0, 2)
      ].slice(0, 6);

  const customClimates = chosenEntities.filter((e) => e.entity_id.startsWith('climate.'));
  const climates =
    customClimates.length > 0
      ? customClimates
      : haEntities.filter((e) => e.entity_id.startsWith('climate.')).slice(0, 1);

  const customScenes = chosenEntities.filter(
    (e) => e.entity_id.startsWith('scene.') || e.entity_id.startsWith('script.')
  );
  const scenes = hasCustomSelection
    ? customScenes
    : haEntities.filter((e) => e.entity_id.startsWith('scene.')).slice(0, 3);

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

  const handleTilePress = (entity: HaEntity) => {
    const domain = entity.entity_id.split('.')[0];
    if (domain === 'cover') {
      const svc = entity.state === 'open' ? 'close_cover' : 'open_cover';
      onCallHa('cover', svc, { entity_id: entity.entity_id });
    } else if (domain === 'lock') {
      const svc = entity.state === 'locked' ? 'unlock' : 'lock';
      onCallHa('lock', svc, { entity_id: entity.entity_id });
    } else if (domain === 'media_player') {
      onCallHa('media_player', 'media_play_pause', { entity_id: entity.entity_id });
    } else {
      onCallHa(domain, 'toggle', { entity_id: entity.entity_id });
    }
  };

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
      {/* Row 1: Smart Home Quick Grid + Weather / Climate */}
      <div className="grid grid-cols-12 gap-5">
        {/* Lights & Quick Controls (7 cols) */}
        <section className="col-span-12 lg:col-span-7 bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Lightbulb className="w-5 h-5 text-amber-400" />
              <h2 className="text-lg font-semibold">תאורה ושליטה מהירה · Quick Controls</h2>
              {haMode === 'demo' && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Demo Mode
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowCustomize(true)}
                className="text-sm text-amber-300 hover:text-amber-200 font-medium px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>בחר אביזרים</span>
              </button>
              <button
                onClick={() => onNavigate('smarthome')}
                className="text-sm text-teal-400 hover:text-teal-300 font-medium px-3 py-1.5 rounded-lg bg-teal-500/10"
              >
                כל הבית ←
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {quickTiles.map((entity) => {
              const domain = entity.entity_id.split('.')[0];
              const isOn =
                entity.state === 'on' ||
                entity.state === 'open' ||
                entity.state === 'playing' ||
                entity.state === 'unlocked';
              const name = entity.attributes?.friendly_name || entity.entity_id;
              const pct =
                domain === 'light' && typeof entity.attributes?.brightness === 'number'
                  ? Math.round((entity.attributes.brightness / 255) * 100)
                  : domain === 'cover' && typeof entity.attributes?.current_position === 'number'
                    ? entity.attributes.current_position
                    : null;
              return (
                <button
                  key={entity.entity_id}
                  onClick={() => handleTilePress(entity)}
                  className={`min-h-[82px] rounded-xl p-3.5 text-left border transition-colors flex flex-col justify-between ${
                    isOn
                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-50'
                      : 'bg-kiosk-card border-kiosk-border text-slate-300 hover:bg-kiosk-cardHover'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        isOn ? 'bg-amber-400' : 'bg-slate-600'
                      }`}
                    />
                    <span className="text-xs font-mono opacity-80 uppercase">
                      {pct !== null && isOn ? `${pct}%` : entity.state}
                    </span>
                  </div>
                  <div className="text-sm font-semibold leading-snug line-clamp-2 mt-2">
                    {name}
                  </div>
                </button>
              );
            })}
            {quickTiles.length === 0 && (
              <button
                onClick={() => setShowCustomize(true)}
                className="col-span-full py-6 rounded-xl border border-dashed border-kiosk-border text-sm text-slate-400 hover:text-amber-300"
              >
                לחץ על &ldquo;בחר אביזרים&rdquo; כדי לבחור תאורה, מתגים או תריסים לדף הראשי
              </button>
            )}
          </div>

          {/* Scenes / Scripts Strip */}
          {scenes.length > 0 && (
            <div className="flex flex-wrap gap-2.5 pt-1 border-t border-kiosk-border/70">
              {scenes.map((scene) => {
                const domain = scene.entity_id.split('.')[0];
                return (
                  <button
                    key={scene.entity_id}
                    onClick={() =>
                      onCallHa(domain, 'turn_on', { entity_id: scene.entity_id })
                    }
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border text-sm font-medium text-slate-200 active:scale-[0.98]"
                  >
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>{scene.attributes?.friendly_name || scene.entity_id}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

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
              {notes.slice(0, 2).map((n) => (
                <div
                  key={n.id}
                  className="flex items-start gap-2 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2 text-xs text-amber-100"
                >
                  <StickyNote className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{n.text}</span>
                </div>
              ))}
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

      {/* Main Page Entity Picker Modal */}
      {showCustomize && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-kiosk-surface border border-kiosk-border rounded-3xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div
              dir="rtl"
              className="px-6 py-4 border-b border-kiosk-border flex items-center justify-between shrink-0"
            >
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <SlidersHorizontal className="w-5 h-5 text-amber-400" />
                  <span>בחירת אביזרים לדף הראשי</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  כל שינוי נשמר אוטומטית ומופיע מיד בדף הראשי
                </p>
              </div>
              <button
                onClick={() => setShowCustomize(false)}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm flex items-center gap-1.5"
              >
                <X className="w-4 h-4" />
                <span>סיום</span>
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <EntityPicker
                entities={haEntities}
                selectedIds={selectedEntities}
                onChange={onSaveSelectedEntities}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

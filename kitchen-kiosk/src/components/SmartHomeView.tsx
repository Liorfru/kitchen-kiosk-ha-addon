import React, { useState } from 'react';
import {
  Blinds,
  ChevronDown,
  ChevronUp,
  DoorClosed,
  DoorOpen,
  Flame,
  Gauge,
  Lightbulb,
  Minus,
  Plus,
  Power,
  RefreshCw,
  Snowflake,
  Sparkles,
  Square,
  Thermometer
} from 'lucide-react';
import type { HaEntity } from '../types';

interface SmartHomeViewProps {
  mode: string;
  entities: HaEntity[];
  onCallHa: (domain: string, service: string, payload: Record<string, any>) => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
}

export const SmartHomeView: React.FC<SmartHomeViewProps> = ({
  mode,
  entities,
  onCallHa,
  onRefresh,
  onOpenSettings
}) => {
  const [filter, setFilter] = useState<'all' | 'light' | 'climate' | 'switch' | 'sensor'>('all');

  const lights = entities.filter((e) => e.entity_id.startsWith('light.'));
  const climates = entities.filter((e) => e.entity_id.startsWith('climate.'));
  const switches = entities.filter((e) => e.entity_id.startsWith('switch.'));
  const covers = entities.filter((e) => e.entity_id.startsWith('cover.'));
  const scenes = entities.filter((e) => e.entity_id.startsWith('scene.'));
  const sensors = entities.filter(
    (e) => e.entity_id.startsWith('sensor.') || e.entity_id.startsWith('binary_sensor.')
  );

  return (
    <div className="h-full overflow-y-auto p-5 space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">בית חכם · Home Assistant</h1>
          <span
            className={`text-xs px-3 py-1 rounded-full font-semibold border ${
              mode === 'live' || mode === 'supervisor'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
            }`}
          >
            {mode === 'supervisor'
              ? 'HA Add-on Auto-Connected'
              : mode === 'live'
                ? 'Live Connected'
                : 'Demo Mode'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {(['all', 'light', 'climate', 'switch', 'sensor'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3.5 py-2 rounded-xl text-sm font-medium border ${
                filter === f
                  ? 'bg-teal-500/20 border-teal-400 text-teal-200'
                  : 'bg-kiosk-surface border-kiosk-border text-slate-300'
              }`}
            >
              {f === 'all'
                ? 'הכל'
                : f === 'light'
                  ? 'תאורה'
                  : f === 'climate'
                    ? 'מיזוג'
                    : f === 'switch'
                      ? 'מתגים ותריסים'
                      : 'חיישנים'}
            </button>
          ))}
          <button
            onClick={onRefresh}
            className="p-2.5 rounded-xl bg-kiosk-surface border border-kiosk-border hover:bg-kiosk-card"
            title="Refresh states"
          >
            <RefreshCw className="w-4 h-4 text-slate-300" />
          </button>
          {mode !== 'live' && mode !== 'supervisor' && (
            <button
              onClick={onOpenSettings}
              className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm"
            >
              Connect HA
            </button>
          )}
        </div>
      </div>

      {/* Scenes */}
      {filter === 'all' && scenes.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            תרחישים · Scenes
          </h2>
          <div className="flex flex-wrap gap-3">
            {scenes.map((scene) => (
              <button
                key={scene.entity_id}
                onClick={() => onCallHa('scene', 'turn_on', { entity_id: scene.entity_id })}
                className="px-5 py-3.5 rounded-2xl bg-kiosk-surface hover:bg-kiosk-card border border-kiosk-border flex items-center gap-2.5 font-semibold active:scale-95"
              >
                <Sparkles className="w-5 h-5 text-amber-400" />
                <span>{scene.attributes?.friendly_name || scene.entity_id}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Lights */}
      {(filter === 'all' || filter === 'light') && lights.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-amber-400" /> תאורה · Lights ({lights.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {lights.map((light) => {
              const isOn = light.state === 'on';
              const brightnessPct =
                typeof light.attributes?.brightness === 'number'
                  ? Math.round((light.attributes.brightness / 255) * 100)
                  : isOn
                    ? 100
                    : 0;
              const supportsDim =
                Array.isArray(light.attributes?.supported_color_modes) &&
                !light.attributes.supported_color_modes.every((m: string) => m === 'onoff');
              return (
                <div
                  key={light.entity_id}
                  className={`rounded-2xl p-4 border flex flex-col gap-3 ${
                    isOn
                      ? 'bg-amber-500/12 border-amber-400/50'
                      : 'bg-kiosk-surface border-kiosk-border'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => onCallHa('light', 'toggle', { entity_id: light.entity_id })}
                      className="flex items-center gap-3 text-left flex-1 min-h-[44px]"
                    >
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                          isOn ? 'bg-amber-400 text-slate-950' : 'bg-kiosk-card text-slate-400'
                        }`}
                      >
                        <Lightbulb className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">
                          {light.attributes?.friendly_name || light.entity_id}
                        </div>
                        <div className="text-xs text-slate-400">
                          {isOn ? `דולק · ${brightnessPct}%` : 'כבוי'}
                        </div>
                      </div>
                    </button>
                  </div>

                  {supportsDim && (
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={brightnessPct}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        if (pct === 0) {
                          onCallHa('light', 'turn_off', { entity_id: light.entity_id });
                        } else {
                          onCallHa('light', 'turn_on', {
                            entity_id: light.entity_id,
                            brightness_pct: pct
                          });
                        }
                      }}
                      className="kiosk-slider w-full"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Climate / AC */}
      {(filter === 'all' || filter === 'climate') && climates.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <Thermometer className="w-4 h-4 text-teal-400" /> מיזוג אוויר · Climate (°C)
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {climates.map((cl) => {
              const targetTemp = cl.attributes?.temperature ?? 22;
              const currTemp = cl.attributes?.current_temperature ?? '--';
              const modes: string[] = cl.attributes?.hvac_modes || ['off', 'cool', 'heat', 'dry'];
              return (
                <div
                  key={cl.entity_id}
                  className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 flex items-center justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div>
                      <div className="font-semibold text-base">
                        {cl.attributes?.friendly_name || cl.entity_id}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        טמפרטורה בחדר: {currTemp}°C · מצב: {cl.state}
                      </div>
                    </div>
                    <div className="text-4xl font-bold tabular-nums text-teal-300">
                      {targetTemp}°C
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {modes.map((m) => (
                        <button
                          key={m}
                          onClick={() =>
                            onCallHa('climate', 'set_hvac_mode', {
                              entity_id: cl.entity_id,
                              hvac_mode: m
                            })
                          }
                          className={`px-3 py-2 rounded-xl text-xs font-semibold uppercase border flex items-center gap-1 ${
                            cl.state === m
                              ? 'bg-teal-500/20 border-teal-400 text-teal-200'
                              : 'bg-kiosk-card border-kiosk-border text-slate-400'
                          }`}
                        >
                          {m === 'cool' && <Snowflake className="w-3.5 h-3.5" />}
                          {m === 'heat' && <Flame className="w-3.5 h-3.5" />}
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    <button
                      onClick={() =>
                        onCallHa('climate', 'set_temperature', {
                          entity_id: cl.entity_id,
                          temperature: Math.min(cl.attributes?.max_temp || 30, targetTemp + 1)
                        })
                      }
                      className="w-14 h-14 rounded-2xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center active:scale-95"
                    >
                      <Plus className="w-6 h-6" />
                    </button>
                    <button
                      onClick={() =>
                        onCallHa('climate', 'set_temperature', {
                          entity_id: cl.entity_id,
                          temperature: Math.max(cl.attributes?.min_temp || 16, targetTemp - 1)
                        })
                      }
                      className="w-14 h-14 rounded-2xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center active:scale-95"
                    >
                      <Minus className="w-6 h-6" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Switches & Covers */}
      {(filter === 'all' || filter === 'switch') && (switches.length > 0 || covers.length > 0) && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            מתגים ותריסים · Switches & Covers
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {switches.map((sw) => {
              const isOn = sw.state === 'on';
              return (
                <button
                  key={sw.entity_id}
                  onClick={() => onCallHa('switch', 'toggle', { entity_id: sw.entity_id })}
                  className={`p-4 rounded-2xl border flex items-center justify-between min-h-[76px] ${
                    isOn
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                      : 'bg-kiosk-surface border-kiosk-border text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Power className={`w-5 h-5 ${isOn ? 'text-emerald-400' : 'text-slate-500'}`} />
                    <span className="font-semibold text-sm">
                      {sw.attributes?.friendly_name || sw.entity_id}
                    </span>
                  </div>
                  <span className="text-xs font-mono uppercase">{sw.state}</span>
                </button>
              );
            })}

            {covers.map((cov) => (
              <div
                key={cov.entity_id}
                className="p-4 rounded-2xl bg-kiosk-surface border border-kiosk-border flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Blinds className="w-5 h-5 text-indigo-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate">
                      {cov.attributes?.friendly_name || cov.entity_id}
                    </div>
                    <div className="text-xs text-slate-400">
                      {cov.state}
                      {typeof cov.attributes?.current_position === 'number'
                        ? ` · ${cov.attributes.current_position}%`
                        : ''}
                    </div>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => onCallHa('cover', 'open_cover', { entity_id: cov.entity_id })}
                    className="p-2.5 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border"
                    title="Open"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onCallHa('cover', 'stop_cover', { entity_id: cov.entity_id })}
                    className="p-2.5 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border"
                    title="Stop"
                  >
                    <Square className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onCallHa('cover', 'close_cover', { entity_id: cov.entity_id })}
                    className="p-2.5 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border"
                    title="Close"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sensors */}
      {(filter === 'all' || filter === 'sensor') && sensors.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-sky-400" /> חיישנים · Sensors
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {sensors.map((s) => {
              const isDoor = s.attributes?.device_class === 'door';
              const isOpen = s.state === 'on';
              return (
                <div
                  key={s.entity_id}
                  className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-4 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-slate-400 truncate">
                      {s.attributes?.friendly_name || s.entity_id}
                    </div>
                    <div className="text-lg font-bold mt-1">
                      {isDoor ? (isOpen ? 'פתוח' : 'סגור') : `${s.state}${s.attributes?.unit_of_measurement || ''}`}
                    </div>
                  </div>
                  {isDoor ? (
                    isOpen ? (
                      <DoorOpen className="w-6 h-6 text-rose-400 shrink-0" />
                    ) : (
                      <DoorClosed className="w-6 h-6 text-emerald-400 shrink-0" />
                    )
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

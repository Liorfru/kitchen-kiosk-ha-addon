import React, { useState } from 'react';
import {
  BellRing,
  Flame,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scale,
  Timer,
  Trash2
} from 'lucide-react';
import type { KitchenTimer } from '../types';
import { formatCountdown } from '../lib/kitchenUtils';

interface KitchenToolsViewProps {
  timers: KitchenTimer[];
  onAddTimer: (label: string, seconds: number) => void;
  onToggleTimer: (id: string) => void;
  onAddMinute: (id: string) => void;
  onResetTimer: (id: string) => void;
  onDeleteTimer: (id: string) => void;
}

const BAKING_INGREDIENTS = [
  { id: 'flour', name: 'קמח לבן · All-Purpose Flour', gramsPerCup: 140 },
  { id: 'sugar', name: 'סוכר לבן · White Sugar', gramsPerCup: 200 },
  { id: 'brown_sugar', name: 'סוכר חום · Brown Sugar', gramsPerCup: 210 },
  { id: 'butter', name: 'חמאה · Butter', gramsPerCup: 227 },
  { id: 'oil', name: 'שמן · Oil', gramsPerCup: 218 },
  { id: 'milk', name: 'חלב / מים · Milk / Water', gramsPerCup: 240 },
  { id: 'cocoa', name: 'אבקת קקאו · Cocoa Powder', gramsPerCup: 100 },
  { id: 'oats', name: 'שיבולת שועל · Rolled Oats', gramsPerCup: 90 },
  { id: 'honey', name: 'דבש / סילאן · Honey', gramsPerCup: 340 },
  { id: 'rice', name: 'אורז לא מבושל · Uncooked Rice', gramsPerCup: 185 }
];

const VOLUME_TO_ML: Record<string, { label: string; toMl: number }> = {
  ml: { label: 'מ״ל (ml)', toMl: 1 },
  l: { label: 'ליטר (L)', toMl: 1000 },
  cup: { label: 'כוס מדידה (240ml)', toMl: 240 },
  tbsp: { label: 'כף (15ml)', toMl: 15 },
  tsp: { label: 'כפית (5ml)', toMl: 5 },
  floz: { label: 'fl oz (US)', toMl: 29.5735 }
};

const WEIGHT_TO_G: Record<string, { label: string; toG: number }> = {
  g: { label: 'גרם (g)', toG: 1 },
  kg: { label: 'ק״ג (kg)', toG: 1000 },
  oz: { label: 'אונקיה (oz)', toG: 28.3495 },
  lb: { label: 'פאונד (lb)', toG: 453.592 }
};

export const KitchenToolsView: React.FC<KitchenToolsViewProps> = ({
  timers,
  onAddTimer,
  onToggleTimer,
  onAddMinute,
  onResetTimer,
  onDeleteTimer
}) => {
  const [customLabel, setCustomLabel] = useState('');
  const [customMin, setCustomMin] = useState('15');
  const [customSec, setCustomSec] = useState('00');
  const [prevMin, setPrevMin] = useState('15');
  const [prevSec, setPrevSec] = useState('00');

  // Converter state
  const [ovenC, setOvenC] = useState('180');
  const [convType, setConvType] = useState<'volume' | 'weight' | 'baking'>('baking');
  const [volVal, setVolVal] = useState('1');
  const [volFrom, setVolFrom] = useState('cup');
  const [volTo, setVolTo] = useState('ml');

  const [wtVal, setWtVal] = useState('250');
  const [wtFrom, setWtFrom] = useState('g');
  const [wtTo, setWtTo] = useState('oz');

  const [bakingIngId, setBakingIngId] = useState('flour');
  const [bakingCups, setBakingCups] = useState('1');

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(0, Math.min(300, parseInt(customMin || '0', 10) || 0));
    const secs = Math.max(0, Math.min(59, parseInt(customSec || '0', 10) || 0));
    const total = mins * 60 + secs;
    if (total <= 0) return;
    const autoLabel =
      mins > 0 && secs > 0
        ? `טיימר ${mins}:${String(secs).padStart(2, '0')}`
        : mins > 0
          ? `טיימר ${mins} דק׳`
          : `טיימר ${secs} שנ׳`;
    onAddTimer(customLabel.trim() || autoLabel, total);
    setCustomLabel('');
  };

  const cNum = parseFloat(ovenC);
  const fResult = isFinite(cNum) ? Math.round((cNum * 9) / 5 + 32) : '--';

  const volResult = (() => {
    const v = parseFloat(volVal);
    if (!isFinite(v)) return '--';
    const ml = v * VOLUME_TO_ML[volFrom].toMl;
    const out = ml / VOLUME_TO_ML[volTo].toMl;
    return Math.round(out * 100) / 100;
  })();

  const wtResult = (() => {
    const v = parseFloat(wtVal);
    if (!isFinite(v)) return '--';
    const g = v * WEIGHT_TO_G[wtFrom].toG;
    const out = g / WEIGHT_TO_G[wtTo].toG;
    return Math.round(out * 100) / 100;
  })();

  const bakingIng =
    BAKING_INGREDIENTS.find((b) => b.id === bakingIngId) || BAKING_INGREDIENTS[0];
  const bakingGrams = (() => {
    const c = parseFloat(bakingCups);
    if (!isFinite(c)) return '--';
    return Math.round(c * bakingIng.gramsPerCup);
  })();

  return (
    <div dir="rtl" className="h-full overflow-y-auto p-5">
      <div className="grid grid-cols-12 gap-5">
        {/* Left: Multi-Timer Board (7 cols) */}
        <section className="col-span-12 lg:col-span-7 bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold flex items-center gap-2">
              <Timer className="w-6 h-6 text-amber-400" />
              <span>טיימרים למטבח · Kitchen Timers</span>
            </h1>
            <span className="text-xs text-slate-400">פעילים גם במעבר בין מסכים</span>
          </div>

          {/* 1-Tap Preset Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
            {[1, 3, 5, 10, 15, 20, 25, 30, 45, 60].map((min) => (
              <button
                key={min}
                onClick={() => onAddTimer(`טיימר ${min} דק׳`, min * 60)}
                className="py-3 rounded-xl bg-kiosk-card hover:bg-amber-500/20 border border-kiosk-border text-amber-200 font-bold text-base active:scale-95"
              >
                {min} דק׳
              </button>
            ))}
          </div>

          {/* Custom Timer Form (Minutes on Left : Seconds on Right, full unclipped labels) */}
          <form onSubmit={handleCreateCustom} className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[160px]">
              <label className="block text-xs text-slate-400 mb-1">שם הטיימר</label>
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="פסטה, תנור, בצק..."
                className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <div dir="ltr" className="flex items-end gap-2 shrink-0">
              <div className="flex flex-col items-center">
                <label className="text-xs text-slate-400 mb-1 whitespace-nowrap">דקות</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={customMin}
                  placeholder={prevMin}
                  onFocus={() => {
                    setPrevMin(customMin || prevMin || '0');
                    setCustomMin('');
                  }}
                  onBlur={() => {
                    if (customMin.trim() === '') {
                      setCustomMin(prevMin || '0');
                    } else {
                      const n = Math.max(0, Math.min(300, parseInt(customMin, 10) || 0));
                      setCustomMin(String(n));
                      setPrevMin(String(n));
                    }
                  }}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
                    setCustomMin(digits);
                  }}
                  className="w-20 bg-kiosk-bg border border-kiosk-border rounded-xl px-2.5 py-2.5 text-base text-center font-mono font-bold focus:outline-none focus:border-amber-400"
                />
              </div>
              <span className="pb-2.5 text-xl font-mono font-bold text-slate-400">:</span>
              <div className="flex flex-col items-center">
                <label className="text-xs text-slate-400 mb-1 whitespace-nowrap">שניות</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={customSec}
                  placeholder={prevSec}
                  onFocus={() => {
                    setPrevSec(customSec || prevSec || '00');
                    setCustomSec('');
                  }}
                  onBlur={() => {
                    if (customSec.trim() === '') {
                      setCustomSec(prevSec || '00');
                    } else {
                      const n = Math.max(0, Math.min(59, parseInt(customSec, 10) || 0));
                      const fmt = String(n).padStart(2, '0');
                      setCustomSec(fmt);
                      setPrevSec(fmt);
                    }
                  }}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                    setCustomSec(digits);
                  }}
                  className="w-20 bg-kiosk-bg border border-kiosk-border rounded-xl px-2.5 py-2.5 text-base text-center font-mono font-bold focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
            <button
              type="submit"
              className="h-[46px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" /> הפעל
            </button>
          </form>

          {/* Active Timers List */}
          <div className="space-y-3">
            {timers.length === 0 ? (
              <div className="text-center py-10 text-slate-400 bg-kiosk-bg/50 rounded-2xl border border-kiosk-border/60">
                אין טיימרים פעילים. לחצו על זמן מהיר למעלה או הפעילו טיימר ישירות מתוך מתכון!
              </div>
            ) : (
              timers.map((t) => {
                const progress =
                  t.totalSeconds > 0
                    ? Math.max(0, Math.min(100, (t.remainingSeconds / t.totalSeconds) * 100))
                    : 0;
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl p-4 border space-y-3 ${
                      t.finished
                        ? 'bg-amber-500/20 border-amber-400 animate-pulse'
                        : 'bg-kiosk-card border-kiosk-border'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-base flex items-center gap-2">
                          {t.finished && <BellRing className="w-5 h-5 text-amber-300" />}
                          <span>{t.label}</span>
                        </div>
                        <div className="text-3xl font-mono font-bold tabular-nums text-amber-300 mt-1">
                          {t.finished ? '00:00 — הסתיים!' : formatCountdown(t.remainingSeconds)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {!t.finished && (
                          <button
                            onClick={() => onToggleTimer(t.id)}
                            className="h-12 w-12 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center"
                          >
                            {t.running ? (
                              <Pause className="w-5 h-5" />
                            ) : (
                              <Play className="w-5 h-5" />
                            )}
                          </button>
                        )}
                        <button
                          onClick={() => onAddMinute(t.id)}
                          className="h-12 px-3 rounded-xl bg-kiosk-surface border border-kiosk-border text-xs font-bold text-slate-200"
                        >
                          +1 דק׳
                        </button>
                        <button
                          onClick={() => onResetTimer(t.id)}
                          className="h-12 w-12 rounded-xl bg-kiosk-surface border border-kiosk-border text-slate-300 flex items-center justify-center"
                          title="איפוס"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDeleteTimer(t.id)}
                          className="h-12 w-12 rounded-xl bg-kiosk-surface hover:bg-rose-500/20 border border-kiosk-border text-slate-400 hover:text-rose-300 flex items-center justify-center"
                          title="מחק"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="h-2 rounded-full bg-kiosk-bg overflow-hidden">
                      <div
                        className="h-full bg-amber-400 transition-all duration-500"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Metric Unit & Baking Converter (5 cols) */}
        <section className="col-span-12 lg:col-span-5 space-y-5">
          {/* Unit Converter */}
          <div className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Scale className="w-5 h-5 text-teal-400" />
              <span>ממיר מידות מטבח (Metric)</span>
            </h2>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['baking', 'כוסות ↔ גרם'],
                  ['volume', 'נפח (ml/כוס)'],
                  ['weight', 'משקל (g/oz)']
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setConvType(id)}
                  className={`py-2.5 rounded-xl text-xs font-bold border ${
                    convType === id
                      ? 'bg-teal-500/20 border-teal-400 text-teal-200'
                      : 'bg-kiosk-card border-kiosk-border text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {convType === 'baking' && (
              <div className="space-y-3">
                <select
                  value={bakingIngId}
                  onChange={(e) => setBakingIngId(e.target.value)}
                  className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-3 text-sm"
                >
                  {BAKING_INGREDIENTS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.gramsPerCup}g לכוס)
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <label className="text-xs text-slate-400 block mb-1">כוסות (240ml)</label>
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      value={bakingCups}
                      onChange={(e) => setBakingCups(e.target.value)}
                      className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-4 py-3 text-xl font-mono font-bold text-center"
                    />
                  </div>
                  <span className="text-2xl text-slate-500 pt-5">=</span>
                  <div className="flex-1 bg-teal-500/15 border border-teal-500/40 rounded-xl p-3 text-center mt-5">
                    <div className="text-2xl font-mono font-bold text-teal-200">
                      {bakingGrams} גרם
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 justify-center">
                  {['0.25', '0.5', '0.75', '1', '1.5', '2'].map((c) => (
                    <button
                      key={c}
                      onClick={() => setBakingCups(c)}
                      className="px-3 py-1.5 rounded-lg bg-kiosk-card border border-kiosk-border text-xs font-mono"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {convType === 'volume' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    step="any"
                    value={volVal}
                    onChange={(e) => setVolVal(e.target.value)}
                    className="bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-3 text-lg font-mono font-bold text-center"
                  />
                  <select
                    value={volFrom}
                    onChange={(e) => setVolFrom(e.target.value)}
                    className="bg-kiosk-bg border border-kiosk-border rounded-xl px-3 py-3 text-sm"
                  >
                    {Object.entries(VOLUME_TO_ML).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5 items-center">
                  <div className="bg-teal-500/15 border border-teal-500/40 rounded-xl py-3 text-center text-xl font-mono font-bold text-teal-200">
                    {volResult}
                  </div>
                  <select
                    value={volTo}
                    onChange={(e) => setVolTo(e.target.value)}
                    className="bg-kiosk-bg border border-kiosk-border rounded-xl px-3 py-3 text-sm"
                  >
                    {Object.entries(VOLUME_TO_ML).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {convType === 'weight' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    step="any"
                    value={wtVal}
                    onChange={(e) => setWtVal(e.target.value)}
                    className="bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-3 text-lg font-mono font-bold text-center"
                  />
                  <select
                    value={wtFrom}
                    onChange={(e) => setWtFrom(e.target.value)}
                    className="bg-kiosk-bg border border-kiosk-border rounded-xl px-3 py-3 text-sm"
                  >
                    {Object.entries(WEIGHT_TO_G).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5 items-center">
                  <div className="bg-teal-500/15 border border-teal-500/40 rounded-xl py-3 text-center text-xl font-mono font-bold text-teal-200">
                    {wtResult}
                  </div>
                  <select
                    value={wtTo}
                    onChange={(e) => setWtTo(e.target.value)}
                    className="bg-kiosk-bg border border-kiosk-border rounded-xl px-3 py-3 text-sm"
                  >
                    {Object.entries(WEIGHT_TO_G).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Oven Temperature Converter */}
          <div className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-400" />
              <span>טמפרטורת תנור (°C ↔ °F)</span>
            </h2>
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <label className="text-xs text-slate-400 block mb-1">צלזיוס (°C)</label>
                <input
                  type="number"
                  value={ovenC}
                  onChange={(e) => setOvenC(e.target.value)}
                  className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-4 py-3 text-xl font-mono font-bold text-center"
                />
              </div>
              <span className="text-2xl text-slate-500 pt-5">=</span>
              <div className="flex-1 bg-orange-500/15 border border-orange-400/40 rounded-xl p-3 text-center mt-5">
                <div className="text-2xl font-mono font-bold text-orange-200">{fResult}°F</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {[150, 160, 170, 180, 190, 200, 220, 240].map((temp) => (
                <button
                  key={temp}
                  onClick={() => setOvenC(String(temp))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border ${
                    ovenC === String(temp)
                      ? 'bg-orange-500 text-slate-950 border-orange-400'
                      : 'bg-kiosk-card border-kiosk-border text-slate-300'
                  }`}
                >
                  {temp}°C
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

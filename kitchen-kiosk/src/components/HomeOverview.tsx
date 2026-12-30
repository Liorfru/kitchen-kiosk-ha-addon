import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ChefHat,
  Eye,
  EyeOff,
  Flame,
  GripVertical,
  Instagram,
  LayoutGrid,
  Minus,
  Plus,
  RotateCcw,
  ShoppingCart,
  Snowflake,
  StickyNote,
  Thermometer,
  Timer
} from 'lucide-react';
import type {
  FamilyNote,
  GoogleAccountState,
  HaEntity,
  LocalCalendarEvent,
  NavTab,
  Recipe,
  ShoppingItem,
  WidgetId,
  WidgetLayoutItem
} from '../types';
import { MusicMiniWidget } from './MusicMiniWidget';

// Fine-grained 24-column x 48px-row dense grid (~4% width steps, 60px height steps)
export const GRID_COLS = 24;
export const MIN_COL_SPAN = 4;
export const MAX_COL_SPAN = 24;
export const ROW_UNIT_PX = 48;
export const ROW_GAP_PX = 12;
export const MIN_ROW_SPAN = 3;
export const MAX_ROW_SPAN = 16;

export const DEFAULT_WIDGETS: WidgetLayoutItem[] = [
  { id: 'music', colSpan: 10, rowSpan: 4, visible: true },
  { id: 'shopping', colSpan: 14, rowSpan: 6, visible: true },
  { id: 'recipes', colSpan: 10, rowSpan: 6, visible: true },
  { id: 'calendar', colSpan: 8, rowSpan: 6, visible: true },
  { id: 'climate', colSpan: 6, rowSpan: 4, visible: true }
];

/**
 * Seamlessly migrates older 12-col x 175px-row saved layouts to the fine 24-col x 48px-row scale.
 */
function normalizeToFineGrid(raw: WidgetLayoutItem[]): WidgetLayoutItem[] {
  const base = raw && raw.length > 0 ? raw : DEFAULT_WIDGETS;
  const maxCol = Math.max(...base.map((w) => w.colSpan || 0));
  const maxRow = Math.max(...base.map((w) => w.rowSpan || 0));
  const isLegacy12Col = maxCol <= 12 && maxRow <= 4;

  const migrated = base.map((w) => {
    if (!isLegacy12Col) {
      return {
        ...w,
        colSpan: Math.max(MIN_COL_SPAN, Math.min(MAX_COL_SPAN, Math.round(w.colSpan))),
        rowSpan: Math.max(MIN_ROW_SPAN, Math.min(MAX_ROW_SPAN, Math.round(w.rowSpan)))
      };
    }
    return {
      ...w,
      colSpan: Math.max(MIN_COL_SPAN, Math.min(MAX_COL_SPAN, Math.round((w.colSpan || 6) * 2))),
      rowSpan: Math.max(MIN_ROW_SPAN, Math.min(MAX_ROW_SPAN, Math.round((w.rowSpan || 2) * 3)))
    };
  });

  const seen = new Set(migrated.map((w) => w.id));
  const missing = DEFAULT_WIDGETS.filter((d) => !seen.has(d.id));
  return [...migrated, ...missing];
}

const WIDGET_LABELS: Record<WidgetId, string> = {
  music: 'שלט מוזיקה',
  shopping: 'רשימת קניות',
  recipes: 'מתכונים',
  calendar: 'יומן ופתקים',
  climate: 'מיזוג אוויר'
};

interface HomeOverviewProps {
  haMode: string;
  haEntities: HaEntity[];
  selectedEntities: string[];
  defaultSpeakerId: string;
  googleAccount: GoogleAccountState | null;
  layoutWidgets: WidgetLayoutItem[];
  onSaveLayout: (widgets: WidgetLayoutItem[]) => void;
  onSelectDefaultSpeaker: (entityId: string) => void;
  onStatesUpdated: (states: HaEntity[]) => void;
  onCallHa: (domain: string, service: string, payload: Record<string, any>) => void;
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
  googleAccount,
  layoutWidgets,
  onSaveLayout,
  onSelectDefaultSpeaker,
  onStatesUpdated,
  onCallHa,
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
  const [editMode, setEditMode] = useState(false);
  const [draggedId, setDraggedId] = useState<WidgetId | null>(null);
  const [dragOverId, setDragOverId] = useState<WidgetId | null>(null);
  const [resizingPreview, setResizingPreview] = useState<{
    id: WidgetId;
    colSpan: number;
    rowSpan: number;
  } | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  // Merge stored widgets with defaults & auto-migrate legacy 12-col layouts to 24-col fine grid
  const baseWidgets: WidgetLayoutItem[] = normalizeToFineGrid(layoutWidgets);
  const widgets: WidgetLayoutItem[] = resizingPreview
    ? baseWidgets.map((w) =>
        w.id === resizingPreview.id
          ? { ...w, colSpan: resizingPreview.colSpan, rowSpan: resizingPreview.rowSpan }
          : w
      )
    : baseWidgets;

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

  // --- Dynamic Layout Mutators ---
  const updateWidget = (id: WidgetId, patch: Partial<WidgetLayoutItem>) => {
    const next = baseWidgets.map((w) => (w.id === id ? { ...w, ...patch } : w));
    onSaveLayout(next);
  };

  const reorderWidgets = (fromId: WidgetId, toId: WidgetId) => {
    if (fromId === toId) return;
    const next = [...baseWidgets];
    const fromIdx = next.findIndex((w) => w.id === fromId);
    const toIdx = next.findIndex((w) => w.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onSaveLayout(next);
  };

  const stepWidgetOrder = (id: WidgetId, delta: -1 | 1) => {
    const visibleIds = baseWidgets.filter((w) => w.visible).map((w) => w.id);
    const pos = visibleIds.indexOf(id);
    const targetId = visibleIds[pos + delta];
    if (!targetId) return;
    reorderWidgets(id, targetId);
  };

  // Smooth 60fps pointer resize for corner, right-edge (width), or bottom-edge (height)
  const startResize = (
    widget: WidgetLayoutItem,
    axis: 'both' | 'x' | 'y',
    e: React.PointerEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startCol = widget.colSpan;
    const startRow = widget.rowSpan;
    const gridWidth = gridRef.current?.clientWidth || 1200;
    const colWidth = gridWidth / GRID_COLS;
    const rowStepPx = ROW_UNIT_PX + ROW_GAP_PX;

    let lastCol = startCol;
    let lastRow = startRow;

    setResizingPreview({ id: widget.id, colSpan: startCol, rowSpan: startRow });

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const nextCol =
        axis === 'y'
          ? startCol
          : Math.max(MIN_COL_SPAN, Math.min(MAX_COL_SPAN, Math.round(startCol + dx / colWidth)));
      const nextRow =
        axis === 'x'
          ? startRow
          : Math.max(MIN_ROW_SPAN, Math.min(MAX_ROW_SPAN, Math.round(startRow + dy / rowStepPx)));
      if (nextCol !== lastCol || nextRow !== lastRow) {
        lastCol = nextCol;
        lastRow = nextRow;
        setResizingPreview({ id: widget.id, colSpan: nextCol, rowSpan: nextRow });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setResizingPreview(null);
      if (lastCol !== startCol || lastRow !== startRow) {
        updateWidget(widget.id, { colSpan: lastCol, rowSpan: lastRow });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const renderWidgetBody = (id: WidgetId) => {
    if (id === 'music') {
      return (
        <MusicMiniWidget
          speakers={speakers}
          defaultSpeakerId={defaultSpeakerId}
          onSelectDefaultSpeaker={onSelectDefaultSpeaker}
          onCallHa={onCallHa}
          onOpenMusicPage={() => onNavigate('music')}
        />
      );
    }

    if (id === 'climate') {
      const cl = climates[0];
      if (!cl) {
        return (
          <div dir="rtl" className="h-full flex flex-col items-center justify-center text-center gap-2 text-slate-400">
            <Thermometer className="w-8 h-8 text-teal-400/60" />
            <div className="text-sm">לא נמצא מזגן (climate) ב-Home Assistant</div>
            <button
              onClick={() => onNavigate('settings')}
              className="text-xs px-3 py-1.5 rounded-lg bg-kiosk-card border border-kiosk-border text-teal-300"
            >
              בחר אביזר בהגדרות
            </button>
          </div>
        );
      }
      return (
        <div className="h-full flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm text-slate-300 font-semibold min-w-0">
              <Thermometer className="w-4 h-4 text-teal-400 shrink-0" />
              <span className="truncate">{cl.attributes?.friendly_name || cl.entity_id}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-4xl font-bold tabular-nums text-teal-300">
                {cl.attributes?.temperature ?? 22}°C
              </div>
              <div className="text-xs text-slate-400 mt-1">
                כעת {cl.attributes?.current_temperature ?? '--'}°C
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={() =>
                  onCallHa('climate', 'set_temperature', {
                    entity_id: cl.entity_id,
                    temperature: Math.min(30, (cl.attributes?.temperature ?? 22) + 1)
                  })
                }
                className="w-12 h-11 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center active:scale-95"
              >
                <Plus className="w-5 h-5" />
              </button>
              <button
                onClick={() =>
                  onCallHa('climate', 'set_temperature', {
                    entity_id: cl.entity_id,
                    temperature: Math.max(16, (cl.attributes?.temperature ?? 22) - 1)
                  })
                }
                className="w-12 h-11 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center active:scale-95"
              >
                <Minus className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['off', 'cool', 'heat'] as const).map((mode) => {
              const active = cl.state === mode;
              return (
                <button
                  key={mode}
                  onClick={() =>
                    onCallHa('climate', 'set_hvac_mode', {
                      entity_id: cl.entity_id,
                      hvac_mode: mode
                    })
                  }
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 border ${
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
      );
    }

    if (id === 'recipes') {
      return (
        <div className="h-full flex flex-col gap-3 overflow-hidden">
          <div className="flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <ChefHat className="w-5 h-5 text-amber-400" />
              <h2 className="text-base font-bold">מתכונים · Recipes</h2>
            </div>
            <button
              onClick={() => onNavigate('recipes')}
              className="text-xs text-amber-400 hover:text-amber-300 font-medium px-2.5 py-1 rounded-lg bg-amber-500/10"
            >
              הכל ({recipes.length}) ←
            </button>
          </div>

          <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5 content-start">
            {pinnedRecipes.map((r) => (
              <button
                key={r.id}
                onClick={() => onOpenRecipe(r)}
                dir="rtl"
                className="bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border rounded-xl p-3 text-right flex flex-col justify-between min-h-[86px] transition-colors"
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  {r.sourceType === 'instagram' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-pink-500/15 text-pink-300 border border-pink-500/30">
                      <Instagram className="w-3 h-3" /> Reel
                    </span>
                  ) : (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300">
                      {r.tags[0] || 'מתכון'}
                    </span>
                  )}
                  {r.cookMinutes > 0 && (
                    <span className="text-[11px] text-slate-400">{r.cookMinutes} דק׳</span>
                  )}
                </div>
                <div className="font-semibold text-sm text-slate-100 line-clamp-2 mt-1.5">
                  {r.title}
                </div>
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-kiosk-border/70 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Timer className="w-3.5 h-3.5 text-amber-400" /> טיימר מהיר:
            </span>
            <div className="flex gap-1.5">
              {[5, 10, 15, 25].map((min) => (
                <button
                  key={min}
                  onClick={() => onStartQuickTimer(`טיימר ${min} דק׳`, min * 60)}
                  className="px-2.5 py-1 rounded-lg bg-kiosk-card hover:bg-amber-500/20 border border-kiosk-border text-xs font-semibold text-amber-200"
                >
                  {min}m
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (id === 'shopping') {
      return (
        <div dir="rtl" className="h-full flex flex-col gap-3 overflow-hidden">
          <div className="flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-emerald-400" />
              <h2 className="text-base font-bold">רשימת קניות</h2>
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

          <div className="flex-1 space-y-2 overflow-y-auto">
            {activeShopping.length === 0 ? (
              <div className="text-sm text-slate-400 py-6 text-center">
                רשימת הקניות ריקה — הכל בבית! 🎉
              </div>
            ) : (
              activeShopping.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  onClick={() => onNavigate('shopping')}
                  className="flex items-center justify-between bg-kiosk-card rounded-xl px-3.5 py-2 border border-kiosk-border cursor-pointer hover:bg-kiosk-cardHover"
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
            className="w-full py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold shrink-0"
          >
            פתח רשימת קניות מלאה ({activeShopping.length})
          </button>
        </div>
      );
    }

    // calendar & notes
    return (
      <div dir="rtl" className="h-full flex flex-col gap-3 overflow-hidden">
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base font-bold">יומן ופתקים</h2>
          </div>
          <button
            onClick={() => onNavigate('calendar')}
            className="text-xs text-indigo-300 hover:text-indigo-200"
          >
            עוד ←
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5">
          {combinedEvents.length === 0 ? (
            <div className="text-xs text-slate-400 py-1">אין אירועים קרובים</div>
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

          {notes.length > 0 && (
            <div className="pt-2 border-t border-kiosk-border/70 space-y-2">
              {notes.slice(0, 4).map((n) => {
                const styleMap: Record<FamilyNote['color'], { card: string; icon: string }> = {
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
        </div>
      </div>
    );
  };

  const visibleWidgets = widgets.filter((w) => w.visible);

  return (
    <div className="h-full overflow-y-auto p-4 space-y-3">
      {/* Compact Dynamic Layout Toolbar */}
      <div dir="rtl" className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setEditMode((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
              editMode
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-kiosk-surface hover:bg-kiosk-card border-kiosk-border text-slate-300'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{editMode ? 'סיום עריכת פריסה ✓' : 'ערוך פריסה (גרירה ושינוי גודל)'}</span>
          </button>

          {editMode && (
            <>
              <button
                onClick={() => onSaveLayout(DEFAULT_WIDGETS)}
                className="px-3 py-2 rounded-xl bg-kiosk-surface hover:bg-kiosk-card border border-kiosk-border text-xs text-slate-300 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>אפס פריסה</span>
              </button>
              <div className="flex items-center gap-1.5 flex-wrap">
                {widgets.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => updateWidget(w.id, { visible: !w.visible })}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 ${
                      w.visible
                        ? 'bg-teal-500/15 border-teal-500/40 text-teal-200'
                        : 'bg-kiosk-bg border-kiosk-border text-slate-500'
                    }`}
                  >
                    {w.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>{WIDGET_LABELS[w.id]}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {editMode && (
          <span className="text-xs text-amber-300">
            גרור ווידג׳ט כדי להחליף מיקום, או גרור את הפינה לשינוי גודל
          </span>
        )}
      </div>

      {/* Fine-Grained 24-Column x 48px-Row Dense Draggable & Resizable Widget Grid */}
      <div
        ref={gridRef}
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))`,
          gridAutoRows: `${ROW_UNIT_PX}px`,
          gridAutoFlow: 'dense',
          gap: `${ROW_GAP_PX}px`
        }}
      >
        {visibleWidgets.map((w) => {
          const isDragOver = dragOverId === w.id && draggedId && draggedId !== w.id;
          const isResizing = resizingPreview?.id === w.id;
          const cSpan = Math.max(MIN_COL_SPAN, Math.min(MAX_COL_SPAN, w.colSpan));
          const rSpan = Math.max(MIN_ROW_SPAN, Math.min(MAX_ROW_SPAN, w.rowSpan));
          return (
            <div
              key={w.id}
              draggable={editMode && !isResizing}
              onDragStart={() => editMode && !isResizing && setDraggedId(w.id)}
              onDragOver={(e) => {
                if (!editMode) return;
                e.preventDefault();
                if (dragOverId !== w.id) setDragOverId(w.id);
              }}
              onDrop={(e) => {
                if (!editMode) return;
                e.preventDefault();
                if (draggedId && draggedId !== w.id) {
                  reorderWidgets(draggedId, w.id);
                }
                setDraggedId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              style={{
                gridColumn: `span ${cSpan} / span ${cSpan}`,
                gridRow: `span ${rSpan} / span ${rSpan}`
              }}
              className={`relative bg-kiosk-surface rounded-2xl p-4 border flex flex-col overflow-hidden ${
                isResizing ? 'ring-2 ring-amber-400 border-amber-400 z-10' : 'transition-all'
              } ${
                editMode
                  ? isDragOver
                    ? 'border-amber-400 border-2 ring-2 ring-amber-400/30'
                    : 'border-dashed border-amber-500/60'
                  : 'border-kiosk-border'
              }`}
            >
              {/* Edit Mode Floating Controls (Drag, Reorder Arrows, Fine Width/Height Steppers) */}
              {editMode && (
                <div
                  dir="rtl"
                  className="mb-2 pb-2 border-b border-amber-500/30 flex items-center justify-between gap-2 flex-wrap shrink-0"
                >
                  <div className="flex items-center gap-1.5 text-amber-300 font-bold text-xs cursor-grab active:cursor-grabbing">
                    <GripVertical className="w-4 h-4" />
                    <span>{WIDGET_LABELS[w.id]}</span>
                    <span className="font-mono text-[11px] bg-amber-500/20 px-1.5 py-0.5 rounded">
                      {cSpan}/{GRID_COLS} × {rSpan}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => stepWidgetOrder(w.id, -1)}
                      className="p-1.5 rounded-lg bg-kiosk-card border border-kiosk-border text-slate-200"
                      title="הזז קדימה"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepWidgetOrder(w.id, 1)}
                      className="p-1.5 rounded-lg bg-kiosk-card border border-kiosk-border text-slate-200"
                      title="הזז אחורה"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>

                    <span className="text-[10px] text-slate-400 px-1">רוחב</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateWidget(w.id, { colSpan: Math.max(MIN_COL_SPAN, cSpan - 1) })
                      }
                      className="w-7 h-7 rounded-lg bg-kiosk-card border border-kiosk-border text-xs font-bold"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateWidget(w.id, { colSpan: Math.min(MAX_COL_SPAN, cSpan + 1) })
                      }
                      className="w-7 h-7 rounded-lg bg-kiosk-card border border-kiosk-border text-xs font-bold"
                    >
                      +
                    </button>

                    <span className="text-[10px] text-slate-400 px-1">גובה</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateWidget(w.id, { rowSpan: Math.max(MIN_ROW_SPAN, rSpan - 1) })
                      }
                      className="w-7 h-7 rounded-lg bg-kiosk-card border border-kiosk-border text-xs font-bold"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateWidget(w.id, { rowSpan: Math.min(MAX_ROW_SPAN, rSpan + 1) })
                      }
                      className="w-7 h-7 rounded-lg bg-kiosk-card border border-kiosk-border text-xs font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {/* Widget Content */}
              <div className={`flex-1 min-h-0 overflow-hidden ${editMode ? 'opacity-80' : ''}`}>
                {renderWidgetBody(w.id)}
              </div>

              {/* Touch-Friendly Edge & Corner Resize Handles */}
              {editMode && (
                <>
                  {/* Right-edge width handle */}
                  <div
                    onPointerDown={(e) => startResize(w, 'x', e)}
                    title="גרור לשינוי רוחב"
                    className="absolute top-12 bottom-10 right-0 w-3 cursor-ew-resize hover:bg-amber-400/30 touch-none"
                  />
                  {/* Bottom-edge height handle */}
                  <div
                    onPointerDown={(e) => startResize(w, 'y', e)}
                    title="גרור לשינוי גובה"
                    className="absolute left-10 right-10 bottom-0 h-3 cursor-ns-resize hover:bg-amber-400/30 touch-none"
                  />
                  {/* Bottom-right corner handle (width + height) */}
                  <div
                    onPointerDown={(e) => startResize(w, 'both', e)}
                    title="גרור לשינוי רוחב וגובה"
                    className="absolute bottom-1 right-1 w-8 h-8 rounded-tl-xl bg-amber-500/30 hover:bg-amber-500/60 border border-amber-400 cursor-nwse-resize flex items-center justify-center touch-none"
                  >
                    <div className="w-2.5 h-2.5 border-r-2 border-b-2 border-amber-200" />
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

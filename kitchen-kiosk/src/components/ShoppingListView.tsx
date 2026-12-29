import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock,
  Cloud,
  CloudOff,
  FolderPlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X
} from 'lucide-react';
import type { CatalogItem, ItemStatus, ListHeader, ShoppingItem } from '../types';
import {
  formatRemainingHebrew,
  rankCatalogSuggestions,
  remainingDeferredMs,
  remainingPurchasedMs,
  SHOPPING_CATEGORIES,
  sortHeaders,
  sortItems,
  suggestQuickAddItems
} from '../lib/shoppingLogic';
import type { SyncMode, UndoAction } from '../lib/useShoppingList';

interface ShoppingListViewProps {
  items: ShoppingItem[];
  headers: ListHeader[];
  catalog: CatalogItem[];
  syncMode: SyncMode;
  syncError: string;
  groupCode: string;
  undoAction: UndoAction | null;
  onDismissUndo: () => void;
  onUndo: () => void;
  onRefresh: () => void;
  onAddItem: (
    name: string,
    opts?: { quantity?: string; category?: string; note?: string; headerId?: string | null }
  ) => void;
  onSetStatus: (item: ShoppingItem, nextStatus: ItemStatus) => void;
  onDeleteItem: (itemId: string) => void;
  onClearPurchased: () => void;
  onAddHeader: (name: string) => void;
  onDeleteHeader: (headerId: string) => void;
  onOpenSettings: () => void;
}

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({
  items,
  headers,
  catalog,
  syncMode,
  syncError,
  groupCode,
  undoAction,
  onDismissUndo,
  onUndo,
  onRefresh,
  onAddItem,
  onSetStatus,
  onDeleteItem,
  onClearPurchased,
  onAddHeader,
  onDeleteHeader,
  onOpenSettings
}) => {
  // Exact 3 physical tabs matching Liorfru/shopping-list-android:
  // Left: DEFERRED (לא נמצא) | Middle: ACTIVE (קניות) | Right: PURCHASED (נרכשו)
  const [activeTab, setActiveTab] = useState<ItemStatus>('ACTIVE');
  const [itemInput, setItemInput] = useState('');
  const [qtyInput, setQtyInput] = useState('');
  const [selectedHeaderId, setSelectedHeaderId] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>(SHOPPING_CATEGORIES[0]);
  const [collapsedHeaders, setCollapsedHeaders] = useState<Set<string>>(new Set());
  const [showHeaderInput, setShowHeaderInput] = useState(false);
  const [newHeaderName, setNewHeaderName] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick every 30s to keep 6h / 24h Hebrew countdowns live
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Auto-hide Undo toast after 6s
  useEffect(() => {
    if (!undoAction) return;
    const t = setTimeout(onDismissUndo, 6000);
    return () => clearTimeout(t);
  }, [undoAction, onDismissUndo]);

  const activeItems = useMemo(
    () => sortItems(items.filter((i) => i.status === 'ACTIVE')),
    [items]
  );
  const deferredItems = useMemo(
    () => sortItems(items.filter((i) => i.status === 'DEFERRED')),
    [items]
  );
  const purchasedItems = useMemo(
    () => sortItems(items.filter((i) => i.status === 'PURCHASED')),
    [items]
  );

  const sortedHeaders = useMemo(() => sortHeaders(headers), [headers]);
  const validHeaderIds = useMemo(() => new Set(sortedHeaders.map((h) => h.id)), [sortedHeaders]);

  const suggestions = useMemo(
    () => rankCatalogSuggestions(itemInput, catalog, 6),
    [itemInput, catalog]
  );
  const quickAddChips = useMemo(
    () => suggestQuickAddItems(catalog, activeItems, 10),
    [catalog, activeItems]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemInput.trim()) return;
    onAddItem(itemInput, {
      quantity: qtyInput,
      category: selectedCategory,
      headerId: selectedHeaderId || null
    });
    setItemInput('');
    setQtyInput('');
  };

  const toggleCollapse = (headerId: string) => {
    setCollapsedHeaders((prev) => {
      const next = new Set(prev);
      if (next.has(headerId)) next.delete(headerId);
      else next.add(headerId);
      return next;
    });
  };

  const ungroupedActive = activeItems.filter(
    (i) => !i.headerId || !validHeaderIds.has(i.headerId)
  );

  const renderItemCard = (item: ShoppingItem) => {
    const countdown =
      item.status === 'DEFERRED'
        ? `חוזר בעוד ${formatRemainingHebrew(remainingDeferredMs(item.statusChangedAt, nowMs))}`
        : item.status === 'PURCHASED'
          ? `יימחק בעוד ${formatRemainingHebrew(remainingPurchasedMs(item.statusChangedAt, nowMs))}`
          : '';

    return (
      <div
        key={item.id}
        className="bg-kiosk-card border border-kiosk-border rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-base font-semibold ${
                item.status === 'PURCHASED' ? 'line-through text-slate-400' : 'text-slate-100'
              }`}
            >
              {item.name}
            </span>
            {item.quantity && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-700/70 text-slate-200">
                {item.quantity}
              </span>
            )}
            {item.category && item.category !== 'כללי' && (
              <span className="text-xs text-slate-400">· {item.category}</span>
            )}
          </div>
          {(item.note || countdown) && (
            <div className="flex items-center gap-3 mt-1 text-xs text-slate-400 flex-wrap">
              {item.note && <span>{item.note}</span>}
              {countdown && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Clock className="w-3.5 h-3.5" /> {countdown}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Large Touch Action Buttons matching Android Swipe directions */}
        <div className="flex items-center gap-2 shrink-0">
          {item.status === 'ACTIVE' && (
            <>
              <button
                onClick={() => onSetStatus(item, 'PURCHASED')}
                className="h-11 px-3.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 flex items-center gap-1.5 text-sm font-semibold active:scale-95"
                title="נרכש"
              >
                <Check className="w-4 h-4" />
                <span>נרכש</span>
              </button>
              <button
                onClick={() => onSetStatus(item, 'DEFERRED')}
                className="h-11 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 flex items-center gap-1 text-sm font-medium active:scale-95"
                title="לא נמצא (דחה ב-6 שעות)"
              >
                <X className="w-4 h-4" />
                <span>לא נמצא</span>
              </button>
            </>
          )}

          {item.status === 'DEFERRED' && (
            <button
              onClick={() => onSetStatus(item, 'ACTIVE')}
              className="h-11 px-4 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/40 text-teal-200 flex items-center gap-1.5 text-sm font-semibold"
            >
              <RotateCcw className="w-4 h-4" /> החזר לקניות
            </button>
          )}

          {item.status === 'PURCHASED' && (
            <button
              onClick={() => onSetStatus(item, 'ACTIVE')}
              className="h-11 px-3.5 rounded-xl bg-slate-700/70 hover:bg-slate-600 text-slate-200 flex items-center gap-1.5 text-sm font-medium"
            >
              <RotateCcw className="w-4 h-4" /> החזר
            </button>
          )}

          <button
            onClick={() => onDeleteItem(item.id)}
            className="h-11 w-11 rounded-xl bg-kiosk-surface hover:bg-rose-500/20 border border-kiosk-border text-slate-400 hover:text-rose-300 flex items-center justify-center"
            title="מחק"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div dir="rtl" className="h-full flex flex-col p-5 gap-4 overflow-hidden">
      {/* Top Bar: Title + Sync Status with Liorfru/shopping-list-android */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2.5">
            רשימת קניות חכמה
            <span className="text-xs font-normal text-slate-400">(shopping-list-android)</span>
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenSettings}
            className={`px-3.5 py-2 rounded-xl text-sm font-semibold border flex items-center gap-2 ${
              syncMode === 'synced'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : syncMode === 'error'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
            }`}
          >
            {syncMode === 'synced' ? (
              <>
                <Cloud className="w-4 h-4" />
                <span>מסונכרן בזמן אמת · {groupCode}</span>
              </>
            ) : syncMode === 'connecting' ? (
              <>
                <Cloud className="w-4 h-4 animate-pulse" />
                <span>מתחבר ל-{groupCode}...</span>
              </>
            ) : syncMode === 'error' ? (
              <>
                <AlertCircle className="w-4 h-4" />
                <span>שגיאת סנכרון</span>
              </>
            ) : (
              <>
                <CloudOff className="w-4 h-4" />
                <span>מצב מקומי — הזן קוד קבוצה לסנכרון עם הטלפון</span>
              </>
            )}
          </button>

          {(syncMode === 'synced' || syncMode === 'error') && (
            <button
              onClick={onRefresh}
              className="p-2.5 rounded-xl bg-kiosk-surface border border-kiosk-border hover:bg-kiosk-card"
              title="רענן עכשיו"
            >
              <RefreshCw className="w-4 h-4 text-slate-300" />
            </button>
          )}
        </div>
      </div>

      {syncError && (
        <div className="bg-rose-500/15 border border-rose-500/40 text-rose-200 px-4 py-2.5 rounded-xl text-sm">
          {syncError}
        </div>
      )}

      {/* Physical 3-Tab Bar (Left to Right: DEFERRED | ACTIVE | PURCHASED) */}
      <div dir="ltr" className="grid grid-cols-3 gap-3 shrink-0">
        <button
          onClick={() => setActiveTab('DEFERRED')}
          className={`py-3.5 px-4 rounded-2xl border font-bold text-base flex items-center justify-center gap-2 transition-colors ${
            activeTab === 'DEFERRED'
              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
              : 'bg-kiosk-surface border-kiosk-border text-slate-400 hover:text-slate-200'
          }`}
        >
          <span>לא נמצא</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-black/30">
            {deferredItems.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('ACTIVE')}
          className={`py-3.5 px-4 rounded-2xl border font-bold text-base flex items-center justify-center gap-2 transition-colors ${
            activeTab === 'ACTIVE'
              ? 'bg-teal-500/20 border-teal-400 text-teal-200'
              : 'bg-kiosk-surface border-kiosk-border text-slate-400 hover:text-slate-200'
          }`}
        >
          <span>קניות</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-black/30">
            {activeItems.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('PURCHASED')}
          className={`py-3.5 px-4 rounded-2xl border font-bold text-base flex items-center justify-center gap-2 transition-colors ${
            activeTab === 'PURCHASED'
              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
              : 'bg-kiosk-surface border-kiosk-border text-slate-400 hover:text-slate-200'
          }`}
        >
          <span>נרכשו</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-black/30">
            {purchasedItems.length}
          </span>
        </button>
      </div>

      {/* Add Item Bar + Smart Catalog Autocomplete (visible on ACTIVE tab) */}
      {activeTab === 'ACTIVE' && (
        <div className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-4 space-y-3 shrink-0">
          <form onSubmit={handleSubmit} className="flex flex-wrap gap-2.5">
            <input
              type="text"
              value={itemInput}
              onChange={(e) => setItemInput(e.target.value)}
              placeholder="הוסף מוצר לרשימת הקניות..."
              className="flex-1 min-w-[200px] bg-kiosk-bg border border-kiosk-border rounded-xl px-4 py-3 text-base text-slate-100 focus:outline-none focus:border-teal-400"
            />
            <input
              type="text"
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              placeholder="כמות (למשל 2 ק״ג)"
              className="w-40 bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-3 text-sm text-slate-100 focus:outline-none focus:border-teal-400"
            />
            {sortedHeaders.length > 0 && (
              <select
                value={selectedHeaderId}
                onChange={(e) => setSelectedHeaderId(e.target.value)}
                className="bg-kiosk-bg border border-kiosk-border rounded-xl px-3 py-3 text-sm text-slate-200"
              >
                <option value="">ללא כותרת</option>
                {sortedHeaders.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            )}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-kiosk-bg border border-kiosk-border rounded-xl px-3 py-3 text-sm text-slate-200"
            >
              {SHOPPING_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="px-5 py-3 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-base flex items-center gap-1.5"
            >
              <Plus className="w-5 h-5" /> הוסף
            </button>
            <button
              type="button"
              onClick={() => setShowHeaderInput((v) => !v)}
              className="px-3.5 py-3 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border text-slate-200 text-sm flex items-center gap-1.5"
              title="הוסף כותרת מדור"
            >
              <FolderPlus className="w-4 h-4 text-amber-400" /> כותרת
            </button>
          </form>

          {showHeaderInput && (
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={newHeaderName}
                onChange={(e) => setNewHeaderName(e.target.value)}
                placeholder="שם כותרת חדשה (למשל: ירקן, סופר, מאפייה)..."
                className="flex-1 bg-kiosk-bg border border-amber-500/40 rounded-xl px-3.5 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  if (newHeaderName.trim()) {
                    onAddHeader(newHeaderName);
                    setNewHeaderName('');
                    setShowHeaderInput(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm"
              >
                צור כותרת
              </button>
            </div>
          )}

          {/* Autocomplete Dropdown Chips when typing */}
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s.normalizedName}
                  onClick={() => {
                    onAddItem(s.displayName, {
                      quantity: s.defaultQuantity,
                      category: s.category,
                      headerId: s.defaultHeaderId
                    });
                    setItemInput('');
                    setQtyInput('');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/40 text-teal-200 text-sm font-medium flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{s.displayName}</span>
                  {s.defaultQuantity && (
                    <span className="text-xs opacity-70">({s.defaultQuantity})</span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Quick-add Frequent Chips when input is empty */}
          {!itemInput.trim() && quickAddChips.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <span className="text-xs text-slate-400 shrink-0">הוספה מהירה:</span>
              {quickAddChips.map((chip) => (
                <button
                  key={chip.normalizedName}
                  onClick={() =>
                    onAddItem(chip.displayName, {
                      quantity: chip.defaultQuantity,
                      category: chip.category,
                      headerId: chip.defaultHeaderId
                    })
                  }
                  className="shrink-0 px-3 py-1.5 rounded-full bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border text-xs font-medium text-slate-200"
                >
                  + {chip.displayName}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* List Content */}
      <div className="flex-1 overflow-y-auto space-y-3 pb-4">
        {activeTab === 'ACTIVE' && (
          <>
            {ungroupedActive.map(renderItemCard)}

            {sortedHeaders.map((header) => {
              const sectionItems = activeItems.filter((i) => i.headerId === header.id);
              const isCollapsed = collapsedHeaders.has(header.id);
              return (
                <div key={header.id} className="space-y-2 pt-2">
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-kiosk-surface border border-kiosk-border">
                    <button
                      onClick={() => toggleCollapse(header.id)}
                      className="flex items-center gap-2 font-bold text-amber-300 text-sm flex-1 text-right"
                    >
                      {isCollapsed ? (
                        <ChevronLeft className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                      <span>{header.name}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200">
                        {sectionItems.length}
                      </span>
                    </button>
                    <button
                      onClick={() => onDeleteHeader(header.id)}
                      className="p-1.5 text-slate-500 hover:text-rose-400"
                      title="מחק כותרת"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {!isCollapsed && sectionItems.map(renderItemCard)}
                </div>
              );
            })}

            {activeItems.length === 0 && (
              <div className="text-center py-12 text-slate-400">
                אין כרגע מוצרים ברשימת הקניות. הוסיפו מוצר למעלה או שלחו מצרכים ממתכון!
              </div>
            )}
          </>
        )}

        {activeTab === 'DEFERRED' && (
          <>
            <div className="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-xl px-4 py-2.5">
              מוצרים שלא נמצאו בסופר חוזרים אוטומטית לרשימת הקניות אחרי 6 שעות.
            </div>
            {deferredItems.length === 0 ? (
              <div className="text-center py-12 text-slate-400">אין פריטים שנדחו כרגע.</div>
            ) : (
              deferredItems.map(renderItemCard)
            )}
          </>
        )}

        {activeTab === 'PURCHASED' && (
          <>
            <div className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-4 py-2.5">
              <span className="text-xs text-emerald-200">
                מוצרים שנרכשו מתנקים אוטומטית אחרי 24 שעות.
              </span>
              {purchasedItems.length > 0 && (
                <button
                  onClick={onClearPurchased}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-semibold"
                >
                  נקה הכל ({purchasedItems.length})
                </button>
              )}
            </div>
            {purchasedItems.length === 0 ? (
              <div className="text-center py-12 text-slate-400">אין מוצרים שנרכשו לאחרונה.</div>
            ) : (
              purchasedItems.map(renderItemCard)
            )}
          </>
        )}
      </div>

      {/* Undo Snackbar */}
      {undoAction && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-slate-900 border border-teal-400/50 shadow-2xl rounded-2xl px-5 py-3.5 flex items-center gap-4">
          <span className="text-sm font-medium text-slate-100">{undoAction.label}</span>
          <button
            onClick={onUndo}
            className="px-4 py-1.5 rounded-xl bg-teal-500 text-slate-950 font-bold text-sm"
          >
            בטל
          </button>
        </div>
      )}
    </div>
  );
};

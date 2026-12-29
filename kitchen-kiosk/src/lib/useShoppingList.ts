import { useCallback, useEffect, useRef, useState } from 'react';
import type { CatalogItem, DashboardSettings, ItemStatus, ListHeader, ShoppingItem } from '../types';
import { api } from './api';
import {
  catalogDocId,
  DEFAULT_CATEGORY,
  generateUuid,
  HEADER_DOC_PREFIX,
  HEADER_DOC_TYPE,
  headerDocId,
  isDeferredReadyToReturn,
  isPurchasedExpired,
  normalizeGroupCode,
  normalizeItemName,
  SORT_ORDER_STEP
} from './shoppingLogic';

export type SyncMode = 'local' | 'connecting' | 'synced' | 'error';

export interface UndoAction {
  label: string;
  item: ShoppingItem;
  previousStatus: ItemStatus;
  previousChangedAt: number;
}

export interface ShoppingSyncOptions {
  isShoppingTab?: boolean;
  isScreensaver?: boolean;
}

/**
 * Quota-safe Cloud Firestore REST v1 client matching Liorfru/shopping-list-android:
 *   groups/{groupCode}/items/{itemId}
 *   groups/{groupCode}/catalog/{base64url(normalizedName)}
 *   groups/{groupCode}/catalog/__header_{headerId}
 *
 * Designed for 24/7 wall-mounted kiosks on Firebase's free Spark tier (50k reads/day):
 * - Catalog/headers are fetched once on startup + on manual refresh (never polled every few seconds).
 * - Items are refreshed on startup, when opening the Shopping tab (debounced 15s),
 *   every 60s while actively viewing the Shopping tab, and every 15 min in the background.
 * - Zero polling while screensaver is active or tab is hidden.
 * - Automatic 15-minute backoff on HTTP 429 / Quota Exceeded, with localStorage cache fallback.
 */

const ACTIVE_TAB_POLL_MS = 60_000; // 60s while actively on Shopping tab
const BACKGROUND_POLL_MS = 15 * 60_000; // 15m while on other tabs
const TAB_SWITCH_MIN_GAP_MS = 15_000; // Don't re-fetch if fetched < 15s ago
const QUOTA_BACKOFF_MS = 15 * 60_000; // Pause auto-polling for 15m after quota error

interface FsValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
}

interface FsDoc {
  name?: string;
  fields?: Record<string, FsValue>;
}

function getStr(fields: Record<string, FsValue> | undefined, key: string, fallback = ''): string {
  const v = fields?.[key];
  if (!v) return fallback;
  if (typeof v.stringValue === 'string') return v.stringValue;
  return fallback;
}

function getNum(fields: Record<string, FsValue> | undefined, key: string, fallback = 0): number {
  const v = fields?.[key];
  if (!v) return fallback;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (typeof v.doubleValue === 'number') return v.doubleValue;
  return fallback;
}

function strField(val: string): FsValue {
  return { stringValue: String(val ?? '') };
}

function intField(val: number): FsValue {
  return { integerValue: String(Math.round(Number(val) || 0)) };
}

function encodeShoppingItem(item: ShoppingItem): { fields: Record<string, FsValue> } {
  return {
    fields: {
      id: strField(item.id),
      groupCode: strField(item.groupCode),
      name: strField(item.name),
      quantity: strField(item.quantity || ''),
      category: strField(item.category || DEFAULT_CATEGORY),
      note: strField(item.note || ''),
      status: strField(item.status),
      sortOrder: intField(item.sortOrder),
      headerId: strField(item.headerId || ''),
      createdAt: intField(item.createdAt),
      statusChangedAt: intField(item.statusChangedAt),
      updatedAt: intField(item.updatedAt)
    }
  };
}

function encodeListHeader(header: ListHeader): { fields: Record<string, FsValue> } {
  return {
    fields: {
      docType: strField(HEADER_DOC_TYPE),
      id: strField(header.id),
      groupCode: strField(header.groupCode),
      name: strField(header.name),
      sortOrder: intField(header.sortOrder),
      createdAt: intField(header.createdAt),
      updatedAt: intField(header.updatedAt)
    }
  };
}

function encodeCatalogItem(cat: CatalogItem): { fields: Record<string, FsValue> } {
  const fields: Record<string, FsValue> = {
    groupCode: strField(cat.groupCode),
    normalizedName: strField(cat.normalizedName),
    displayName: strField(cat.displayName),
    defaultQuantity: strField(cat.defaultQuantity || ''),
    category: strField(cat.category || DEFAULT_CATEGORY),
    defaultHeaderId: strField(cat.defaultHeaderId || ''),
    usageCount: intField(cat.usageCount),
    lastUsedAt: intField(cat.lastUsedAt)
  };
  if (cat.preferredOrder !== null && cat.preferredOrder !== undefined) {
    fields.preferredOrder = intField(cat.preferredOrder);
  }
  return { fields };
}

function docIdFromName(name = ''): string {
  const parts = name.split('/');
  return parts[parts.length - 1] || '';
}

function decodeShoppingItem(d: FsDoc, groupCode: string): ShoppingItem | null {
  const f = d.fields;
  const name = getStr(f, 'name');
  if (!name) return null;
  const now = Date.now();
  const statusRaw = getStr(f, 'status', 'ACTIVE');
  const status: ItemStatus =
    statusRaw === 'PURCHASED' || statusRaw === 'DEFERRED' ? statusRaw : 'ACTIVE';
  const headerIdRaw = getStr(f, 'headerId');
  return {
    id: getStr(f, 'id') || docIdFromName(d.name),
    groupCode,
    name,
    quantity: getStr(f, 'quantity'),
    category: getStr(f, 'category', DEFAULT_CATEGORY),
    note: getStr(f, 'note'),
    status,
    sortOrder: getNum(f, 'sortOrder', 0),
    headerId: headerIdRaw ? headerIdRaw : null,
    createdAt: getNum(f, 'createdAt', now),
    statusChangedAt: getNum(f, 'statusChangedAt', now),
    updatedAt: getNum(f, 'updatedAt', now)
  };
}

function decodeHeader(d: FsDoc, groupCode: string): ListHeader | null {
  const f = d.fields;
  const name = getStr(f, 'name');
  if (!name) return null;
  const now = Date.now();
  const rawDocId = docIdFromName(d.name);
  const resolvedId = getStr(f, 'id') || rawDocId.replace(HEADER_DOC_PREFIX, '');
  return {
    id: resolvedId,
    groupCode,
    name,
    sortOrder: getNum(f, 'sortOrder', 0),
    createdAt: getNum(f, 'createdAt', now),
    updatedAt: getNum(f, 'updatedAt', now)
  };
}

function decodeCatalog(d: FsDoc, groupCode: string): CatalogItem | null {
  const f = d.fields;
  const normalizedName = getStr(f, 'normalizedName');
  const displayName = getStr(f, 'displayName');
  if (!normalizedName || !displayName) return null;
  const defaultHeaderRaw = getStr(f, 'defaultHeaderId');
  const hasPref = f?.preferredOrder !== undefined;
  return {
    groupCode,
    normalizedName,
    displayName,
    defaultQuantity: getStr(f, 'defaultQuantity'),
    category: getStr(f, 'category', DEFAULT_CATEGORY),
    defaultHeaderId: defaultHeaderRaw ? defaultHeaderRaw : null,
    preferredOrder: hasPref ? getNum(f, 'preferredOrder', 0) : null,
    usageCount: getNum(f, 'usageCount', 1),
    lastUsedAt: getNum(f, 'lastUsedAt', Date.now())
  };
}

function fsBaseUrl(projectId: string): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId.trim()
  )}/databases/(default)/documents`;
}

function isQuotaError(status: number, message: string): boolean {
  return (
    status === 429 ||
    /quota|resource_exhausted|too many requests/i.test(message || '')
  );
}

async function fsListCollection(
  projectId: string,
  apiKey: string,
  collectionPath: string
): Promise<FsDoc[]> {
  const url = `${fsBaseUrl(projectId)}/${collectionPath}?pageSize=300&key=${encodeURIComponent(
    apiKey.trim()
  )}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    const errBody = await resp.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Firestore HTTP ${resp.status}`;
    const err: any = new Error(msg);
    err.status = resp.status;
    err.isQuota = isQuotaError(resp.status, msg);
    throw err;
  }
  const data = await resp.json();
  return Array.isArray(data.documents) ? data.documents : [];
}

async function fsUpsertDoc(
  projectId: string,
  apiKey: string,
  docPath: string,
  body: { fields: Record<string, FsValue> }
): Promise<void> {
  const url = `${fsBaseUrl(projectId)}/${docPath}?key=${encodeURIComponent(apiKey.trim())}`;
  const resp = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    const errBody = await resp.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Firestore write HTTP ${resp.status}`;
    const err: any = new Error(msg);
    err.status = resp.status;
    err.isQuota = isQuotaError(resp.status, msg);
    throw err;
  }
}

async function fsDeleteDoc(projectId: string, apiKey: string, docPath: string): Promise<void> {
  const url = `${fsBaseUrl(projectId)}/${docPath}?key=${encodeURIComponent(apiKey.trim())}`;
  const resp = await fetch(url, { method: 'DELETE' });
  if (!resp.ok && resp.status !== 404) {
    const errBody = await resp.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Firestore delete HTTP ${resp.status}`;
    const err: any = new Error(msg);
    err.status = resp.status;
    err.isQuota = isQuotaError(resp.status, msg);
    throw err;
  }
}

function cacheKeyForGroup(groupCode: string): string {
  return `kiosk_shopping_cache_${groupCode}`;
}

function saveBrowserCache(
  groupCode: string,
  items: ShoppingItem[],
  headers: ListHeader[],
  catalog: CatalogItem[]
) {
  try {
    localStorage.setItem(
      cacheKeyForGroup(groupCode),
      JSON.stringify({ items, headers, catalog, savedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function loadBrowserCache(groupCode: string): {
  items: ShoppingItem[];
  headers: ListHeader[];
  catalog: CatalogItem[];
} | null {
  try {
    const raw = localStorage.getItem(cacheKeyForGroup(groupCode));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.items)) {
      return {
        items: parsed.items,
        headers: Array.isArray(parsed.headers) ? parsed.headers : [],
        catalog: Array.isArray(parsed.catalog) ? parsed.catalog : []
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export function useShoppingList(
  firebaseSettings: DashboardSettings['firebase'] | undefined,
  options: ShoppingSyncOptions = {}
) {
  const isShoppingTab = Boolean(options.isShoppingTab);
  const isScreensaver = Boolean(options.isScreensaver);

  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [headers, setHeaders] = useState<ListHeader[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [syncMode, setSyncMode] = useState<SyncMode>('local');
  const [syncError, setSyncError] = useState<string>('');
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);

  const itemsRef = useRef<ShoppingItem[]>([]);
  const headersRef = useRef<ListHeader[]>([]);
  const catalogRef = useRef<CatalogItem[]>([]);
  const pendingWritesRef = useRef<number>(0);
  const lastItemsFetchRef = useRef<number>(0);
  const quotaBackoffUntilRef = useRef<number>(0);

  itemsRef.current = items;
  headersRef.current = headers;
  catalogRef.current = catalog;

  const normalizedGroupCode = normalizeGroupCode(firebaseSettings?.groupCode || '');
  const projectId = firebaseSettings?.projectId?.trim() || '';
  const apiKey = firebaseSettings?.apiKey?.trim() || '';
  const hasCloudConfig = Boolean(projectId && apiKey && normalizedGroupCode.length >= 4);

  const persistLocal = useCallback(
    (nextItems: ShoppingItem[], nextHeaders: ListHeader[], nextCatalog: CatalogItem[]) => {
      if (hasCloudConfig) {
        saveBrowserCache(normalizedGroupCode, nextItems, nextHeaders, nextCatalog);
        return;
      }
      api
        .saveLocalShopping({
          items: nextItems,
          headers: nextHeaders,
          catalog: nextCatalog
        })
        .catch(() => {});
    },
    [hasCloudConfig, normalizedGroupCode]
  );

  const handleFirestoreError = useCallback((err: any) => {
    setSyncMode('error');
    if (err?.isQuota || isQuotaError(err?.status || 0, err?.message || '')) {
      quotaBackoffUntilRef.current = Date.now() + QUOTA_BACKOFF_MS;
      setSyncError(
        'מכסת הקריאות היומית של Firestore הסתיימה (מתאפסת ב-10:00 בבוקר שעון ישראל). הרענון האוטומטי הושהה אוטומטית — הרשימה השמורה מוצגת מהמטמון.'
      );
    } else {
      setSyncError(err?.message || 'שגיאת סנכרון מול Firestore');
    }
  }, []);

  /**
   * Pulls shopping items (lightweight). Only fetches catalog/headers when `includeCatalog` is true
   * (initial load + manual refresh button) so Firestore reads stay tiny (< 2% of free tier).
   */
  const pullFromFirestore = useCallback(
    async ({ includeCatalog = false, force = false } = {}) => {
      if (!hasCloudConfig || pendingWritesRef.current > 0) return;
      if (!force && Date.now() < quotaBackoffUntilRef.current) return;
      if (!force && document.hidden) return;

      try {
        const itemsPromise = fsListCollection(
          projectId,
          apiKey,
          `groups/${encodeURIComponent(normalizedGroupCode)}/items`
        );
        const catPromise = includeCatalog
          ? fsListCollection(
              projectId,
              apiKey,
              `groups/${encodeURIComponent(normalizedGroupCode)}/catalog`
            )
          : Promise.resolve(null);

        const [itemDocs, catDocs] = await Promise.all([itemsPromise, catPromise]);
        lastItemsFetchRef.current = Date.now();
        quotaBackoffUntilRef.current = 0;

        const nextItems = itemDocs
          .map((d) => decodeShoppingItem(d, normalizedGroupCode))
          .filter((x): x is ShoppingItem => x !== null);

        let nextHeaders = headersRef.current;
        let nextCatalog = catalogRef.current;

        if (catDocs) {
          const parsedHeaders: ListHeader[] = [];
          const parsedCatalog: CatalogItem[] = [];
          for (const d of catDocs) {
            const rawId = docIdFromName(d.name);
            const isHeader =
              rawId.startsWith(HEADER_DOC_PREFIX) ||
              getStr(d.fields, 'docType') === HEADER_DOC_TYPE;
            if (isHeader) {
              const h = decodeHeader(d, normalizedGroupCode);
              if (h) parsedHeaders.push(h);
            } else {
              const c = decodeCatalog(d, normalizedGroupCode);
              if (c) parsedCatalog.push(c);
            }
          }
          nextHeaders = parsedHeaders;
          nextCatalog = parsedCatalog;
        }

        if (pendingWritesRef.current === 0) {
          setItems(nextItems);
          if (catDocs) {
            setHeaders(nextHeaders);
            setCatalog(nextCatalog);
          }
          saveBrowserCache(normalizedGroupCode, nextItems, nextHeaders, nextCatalog);
        }
        setSyncMode('synced');
        setSyncError('');
      } catch (err: any) {
        handleFirestoreError(err);
      }
    },
    [hasCloudConfig, projectId, apiKey, normalizedGroupCode, handleFirestoreError]
  );

  // Initial load on config change (fetches items + catalog once, hydrating from cache first)
  useEffect(() => {
    let cancelled = false;
    quotaBackoffUntilRef.current = 0;

    if (!hasCloudConfig) {
      setSyncMode('local');
      setSyncError('');
      api
        .getLocalShopping()
        .then((data) => {
          if (cancelled) return;
          setItems(data.items || []);
          setHeaders(data.headers || []);
          setCatalog(data.catalog || []);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    // Hydrate immediately from browser cache so items are visible even during quota pause/offline
    const cached = loadBrowserCache(normalizedGroupCode);
    if (cached) {
      setItems(cached.items);
      setHeaders(cached.headers);
      setCatalog(cached.catalog);
    }

    setSyncMode('connecting');
    setSyncError('');
    pullFromFirestore({ includeCatalog: true, force: true });

    return () => {
      cancelled = true;
    };
  }, [hasCloudConfig, normalizedGroupCode, pullFromFirestore]);

  // Refresh items once when user switches onto the Shopping tab (if > 15s since last pull)
  useEffect(() => {
    if (!hasCloudConfig || !isShoppingTab || isScreensaver) return;
    if (Date.now() - lastItemsFetchRef.current >= TAB_SWITCH_MIN_GAP_MS) {
      pullFromFirestore({ includeCatalog: false, force: false });
    }
  }, [hasCloudConfig, isShoppingTab, isScreensaver, pullFromFirestore]);

  // Quota-safe adaptive polling:
  // - 0 polling while screensaver is active
  // - 60s items-only while on Shopping tab
  // - 15m items-only while on other tabs
  useEffect(() => {
    if (!hasCloudConfig || isScreensaver) return;
    const intervalMs = isShoppingTab ? ACTIVE_TAB_POLL_MS : BACKGROUND_POLL_MS;
    const timer = setInterval(() => {
      pullFromFirestore({ includeCatalog: false, force: false });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [hasCloudConfig, isShoppingTab, isScreensaver, pullFromFirestore]);

  const runCloudWrite = useCallback(
    (fn: () => Promise<void>) => {
      if (!hasCloudConfig) return;
      pendingWritesRef.current += 1;
      fn()
        .catch((err) => {
          handleFirestoreError(err);
        })
        .finally(() => {
          pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
        });
    },
    [hasCloudConfig, handleFirestoreError]
  );

  // Automatic 6-hour DEFERRED return & 24-hour PURCHASED clear
  useEffect(() => {
    const checkTimers = () => {
      const now = Date.now();
      const current = itemsRef.current;
      let changed = false;
      const updatedList: ShoppingItem[] = [];

      for (const item of current) {
        if (item.status === 'PURCHASED' && isPurchasedExpired(item.statusChangedAt, now)) {
          changed = true;
          if (hasCloudConfig) {
            runCloudWrite(() =>
              fsDeleteDoc(
                projectId,
                apiKey,
                `groups/${encodeURIComponent(normalizedGroupCode)}/items/${encodeURIComponent(item.id)}`
              )
            );
          }
          continue;
        }
        if (item.status === 'DEFERRED' && isDeferredReadyToReturn(item.statusChangedAt, now)) {
          changed = true;
          const returned: ShoppingItem = {
            ...item,
            status: 'ACTIVE',
            statusChangedAt: now,
            updatedAt: now
          };
          updatedList.push(returned);
          if (hasCloudConfig) {
            runCloudWrite(() =>
              fsUpsertDoc(
                projectId,
                apiKey,
                `groups/${encodeURIComponent(normalizedGroupCode)}/items/${encodeURIComponent(returned.id)}`,
                encodeShoppingItem(returned)
              )
            );
          }
          continue;
        }
        updatedList.push(item);
      }

      if (changed) {
        setItems(updatedList);
        persistLocal(updatedList, headersRef.current, catalogRef.current);
      }
    };

    const interval = setInterval(checkTimers, 60_000);
    return () => clearInterval(interval);
  }, [hasCloudConfig, projectId, apiKey, normalizedGroupCode, persistLocal, runCloudWrite]);

  const upsertCatalogEntry = useCallback(
    (name: string, quantity: string, category: string, headerId: string | null, now: number) => {
      const norm = normalizeItemName(name);
      if (!norm) return;
      const groupCode = hasCloudConfig ? normalizedGroupCode : 'LOCAL';
      const existing = catalogRef.current.find((c) => c.normalizedName === norm);
      const nextCat: CatalogItem = {
        groupCode,
        normalizedName: norm,
        displayName: name.trim(),
        defaultQuantity: quantity.trim() || existing?.defaultQuantity || '',
        category: category || existing?.category || DEFAULT_CATEGORY,
        defaultHeaderId: headerId ?? existing?.defaultHeaderId ?? null,
        preferredOrder: existing?.preferredOrder ?? null,
        usageCount: (existing?.usageCount || 0) + 1,
        lastUsedAt: now
      };

      const nextList = [nextCat, ...catalogRef.current.filter((c) => c.normalizedName !== norm)];
      setCatalog(nextList);
      catalogRef.current = nextList;

      if (hasCloudConfig) {
        const docId = catalogDocId(norm);
        runCloudWrite(() =>
          fsUpsertDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(groupCode)}/catalog/${encodeURIComponent(docId)}`,
            encodeCatalogItem(nextCat)
          )
        );
      }
    },
    [hasCloudConfig, normalizedGroupCode, projectId, apiKey, runCloudWrite]
  );

  const addItem = useCallback(
    (
      rawName: string,
      options?: {
        quantity?: string;
        category?: string;
        note?: string;
        headerId?: string | null;
      }
    ) => {
      const name = rawName.trim();
      if (!name) return;
      const now = Date.now();
      const groupCode = hasCloudConfig ? normalizedGroupCode : 'LOCAL';
      const norm = normalizeItemName(name);
      const remembered = catalogRef.current.find((c) => c.normalizedName === norm);

      const headerId =
        options?.headerId !== undefined ? options.headerId : remembered?.defaultHeaderId ?? null;
      const quantity = options?.quantity?.trim() || remembered?.defaultQuantity || '';
      const category = options?.category || remembered?.category || DEFAULT_CATEGORY;
      const maxOrder = itemsRef.current
        .filter((i) => i.status === 'ACTIVE' && i.headerId === headerId)
        .reduce((acc, i) => Math.max(acc, i.sortOrder), -SORT_ORDER_STEP);

      const newItem: ShoppingItem = {
        id: generateUuid(),
        groupCode,
        name,
        quantity,
        category,
        note: options?.note?.trim() || '',
        status: 'ACTIVE',
        sortOrder:
          remembered?.preferredOrder !== null && remembered?.preferredOrder !== undefined
            ? remembered.preferredOrder
            : maxOrder + SORT_ORDER_STEP,
        headerId,
        createdAt: now,
        statusChangedAt: now,
        updatedAt: now
      };

      upsertCatalogEntry(name, quantity, category, headerId, now);
      const nextItems = [...itemsRef.current, newItem];
      setItems(nextItems);
      itemsRef.current = nextItems;
      persistLocal(nextItems, headersRef.current, catalogRef.current);

      if (hasCloudConfig) {
        runCloudWrite(() =>
          fsUpsertDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(groupCode)}/items/${encodeURIComponent(newItem.id)}`,
            encodeShoppingItem(newItem)
          )
        );
      }
    },
    [hasCloudConfig, normalizedGroupCode, projectId, apiKey, persistLocal, runCloudWrite, upsertCatalogEntry]
  );

  const addRecipeIngredients = useCallback(
    (ingredients: string[], recipeTitle?: string): number => {
      const activeNorms = new Set(
        itemsRef.current
          .filter((i) => i.status === 'ACTIVE')
          .map((i) => normalizeItemName(i.name))
      );
      let addedCount = 0;
      for (const rawLine of ingredients) {
        const cleaned = rawLine.trim();
        if (!cleaned) continue;
        const norm = normalizeItemName(cleaned);
        if (activeNorms.has(norm)) continue;
        activeNorms.add(norm);
        addItem(cleaned, { note: recipeTitle ? `למתכון: ${recipeTitle}` : '' });
        addedCount++;
      }
      return addedCount;
    },
    [addItem]
  );

  const setItemStatus = useCallback(
    (item: ShoppingItem, nextStatus: ItemStatus) => {
      const now = Date.now();
      const updated: ShoppingItem = {
        ...item,
        status: nextStatus,
        statusChangedAt: now,
        updatedAt: now
      };

      const labelMap: Record<ItemStatus, string> = {
        PURCHASED: `"${item.name}" הועבר לנרכשו`,
        DEFERRED: `"${item.name}" הועבר ללא נמצא (יחזור בעוד 6 שע׳)`,
        ACTIVE: `"${item.name}" הוחזר לרשימת הקניות`
      };

      setUndoAction({
        label: labelMap[nextStatus],
        item: updated,
        previousStatus: item.status,
        previousChangedAt: item.statusChangedAt
      });

      const nextItems = itemsRef.current.map((i) => (i.id === updated.id ? updated : i));
      setItems(nextItems);
      itemsRef.current = nextItems;
      persistLocal(nextItems, headersRef.current, catalogRef.current);

      if (hasCloudConfig) {
        runCloudWrite(() =>
          fsUpsertDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(normalizedGroupCode)}/items/${encodeURIComponent(updated.id)}`,
            encodeShoppingItem(updated)
          )
        );
      }
    },
    [hasCloudConfig, normalizedGroupCode, projectId, apiKey, persistLocal, runCloudWrite]
  );

  const undoLastAction = useCallback(() => {
    if (!undoAction) return;
    const restored: ShoppingItem = {
      ...undoAction.item,
      status: undoAction.previousStatus,
      statusChangedAt: undoAction.previousChangedAt,
      updatedAt: Date.now()
    };
    setUndoAction(null);
    const nextItems = itemsRef.current.map((i) => (i.id === restored.id ? restored : i));
    setItems(nextItems);
    itemsRef.current = nextItems;
    persistLocal(nextItems, headersRef.current, catalogRef.current);

    if (hasCloudConfig) {
      runCloudWrite(() =>
        fsUpsertDoc(
          projectId,
          apiKey,
          `groups/${encodeURIComponent(normalizedGroupCode)}/items/${encodeURIComponent(restored.id)}`,
          encodeShoppingItem(restored)
        )
      );
    }
  }, [undoAction, hasCloudConfig, normalizedGroupCode, projectId, apiKey, persistLocal, runCloudWrite]);

  const deleteItem = useCallback(
    (itemId: string) => {
      const nextItems = itemsRef.current.filter((i) => i.id !== itemId);
      setItems(nextItems);
      itemsRef.current = nextItems;
      persistLocal(nextItems, headersRef.current, catalogRef.current);

      if (hasCloudConfig) {
        runCloudWrite(() =>
          fsDeleteDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(normalizedGroupCode)}/items/${encodeURIComponent(itemId)}`
          )
        );
      }
    },
    [hasCloudConfig, normalizedGroupCode, projectId, apiKey, persistLocal, runCloudWrite]
  );

  const clearPurchased = useCallback(() => {
    const purchased = itemsRef.current.filter((i) => i.status === 'PURCHASED');
    if (purchased.length === 0) return;
    const nextItems = itemsRef.current.filter((i) => i.status !== 'PURCHASED');
    setItems(nextItems);
    itemsRef.current = nextItems;
    persistLocal(nextItems, headersRef.current, catalogRef.current);

    if (hasCloudConfig) {
      purchased.forEach((item) => {
        runCloudWrite(() =>
          fsDeleteDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(normalizedGroupCode)}/items/${encodeURIComponent(item.id)}`
          )
        );
      });
    }
  }, [hasCloudConfig, normalizedGroupCode, projectId, apiKey, persistLocal, runCloudWrite]);

  const addHeader = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const now = Date.now();
      const groupCode = hasCloudConfig ? normalizedGroupCode : 'LOCAL';
      const maxOrder = headersRef.current.reduce(
        (acc, h) => Math.max(acc, h.sortOrder),
        -SORT_ORDER_STEP
      );
      const header: ListHeader = {
        id: generateUuid(),
        groupCode,
        name: trimmed,
        sortOrder: maxOrder + SORT_ORDER_STEP,
        createdAt: now,
        updatedAt: now
      };
      const nextHeaders = [...headersRef.current, header];
      setHeaders(nextHeaders);
      headersRef.current = nextHeaders;
      persistLocal(itemsRef.current, nextHeaders, catalogRef.current);

      if (hasCloudConfig) {
        runCloudWrite(() =>
          fsUpsertDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(groupCode)}/catalog/${encodeURIComponent(headerDocId(header.id))}`,
            encodeListHeader(header)
          )
        );
      }
    },
    [hasCloudConfig, normalizedGroupCode, projectId, apiKey, persistLocal, runCloudWrite]
  );

  const deleteHeader = useCallback(
    (headerId: string) => {
      const nextHeaders = headersRef.current.filter((h) => h.id !== headerId);
      const nextItems = itemsRef.current.map((i) =>
        i.headerId === headerId ? { ...i, headerId: null } : i
      );
      setHeaders(nextHeaders);
      headersRef.current = nextHeaders;
      setItems(nextItems);
      itemsRef.current = nextItems;
      persistLocal(nextItems, nextHeaders, catalogRef.current);

      if (hasCloudConfig) {
        runCloudWrite(() =>
          fsDeleteDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(normalizedGroupCode)}/catalog/${encodeURIComponent(
              headerDocId(headerId)
            )}`
          )
        );
      }
    },
    [hasCloudConfig, normalizedGroupCode, projectId, apiKey, persistLocal, runCloudWrite]
  );

  const refreshNow = useCallback(() => {
    quotaBackoffUntilRef.current = 0;
    return pullFromFirestore({ includeCatalog: true, force: true });
  }, [pullFromFirestore]);

  return {
    items,
    headers,
    catalog,
    syncMode,
    syncError,
    groupCode: normalizedGroupCode,
    refreshNow,
    undoAction,
    dismissUndo: () => setUndoAction(null),
    undoLastAction,
    addItem,
    addRecipeIngredients,
    setItemStatus,
    deleteItem,
    clearPurchased,
    addHeader,
    deleteHeader
  };
}

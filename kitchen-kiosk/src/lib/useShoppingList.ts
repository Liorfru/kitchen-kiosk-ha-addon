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

/**
 * Feather-light Cloud Firestore REST v1 client (zero heavy Firebase SDK bundle — ideal for Tab A7!)
 * 100% schema-compatible with Liorfru/shopping-list-android FirestoreSyncManager.kt:
 *   groups/{groupCode}/items/{itemId}
 *   groups/{groupCode}/catalog/{base64url(normalizedName)}
 *   groups/{groupCode}/catalog/__header_{headerId}
 */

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
    throw new Error(errBody?.error?.message || `Firestore HTTP ${resp.status}`);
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
    throw new Error(errBody?.error?.message || `Firestore write HTTP ${resp.status}`);
  }
}

async function fsDeleteDoc(projectId: string, apiKey: string, docPath: string): Promise<void> {
  const url = `${fsBaseUrl(projectId)}/${docPath}?key=${encodeURIComponent(apiKey.trim())}`;
  const resp = await fetch(url, { method: 'DELETE' });
  if (!resp.ok && resp.status !== 404) {
    const errBody = await resp.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `Firestore delete HTTP ${resp.status}`);
  }
}

export function useShoppingList(firebaseSettings: DashboardSettings['firebase'] | undefined) {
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

  itemsRef.current = items;
  headersRef.current = headers;
  catalogRef.current = catalog;

  const normalizedGroupCode = normalizeGroupCode(firebaseSettings?.groupCode || '');
  const projectId = firebaseSettings?.projectId?.trim() || '';
  const apiKey = firebaseSettings?.apiKey?.trim() || '';
  const hasCloudConfig = Boolean(projectId && apiKey && normalizedGroupCode.length >= 4);

  const persistLocal = useCallback(
    (nextItems: ShoppingItem[], nextHeaders: ListHeader[], nextCatalog: CatalogItem[]) => {
      if (hasCloudConfig) return;
      api
        .saveLocalShopping({
          items: nextItems,
          headers: nextHeaders,
          catalog: nextCatalog
        })
        .catch(() => {});
    },
    [hasCloudConfig]
  );

  const pullFromFirestore = useCallback(async () => {
    if (!hasCloudConfig || pendingWritesRef.current > 0) return;
    try {
      const [itemDocs, catDocs] = await Promise.all([
        fsListCollection(projectId, apiKey, `groups/${encodeURIComponent(normalizedGroupCode)}/items`),
        fsListCollection(projectId, apiKey, `groups/${encodeURIComponent(normalizedGroupCode)}/catalog`)
      ]);

      const nextItems = itemDocs
        .map((d) => decodeShoppingItem(d, normalizedGroupCode))
        .filter((x): x is ShoppingItem => x !== null);

      const nextHeaders: ListHeader[] = [];
      const nextCatalog: CatalogItem[] = [];
      for (const d of catDocs) {
        const rawId = docIdFromName(d.name);
        const isHeader =
          rawId.startsWith(HEADER_DOC_PREFIX) || getStr(d.fields, 'docType') === HEADER_DOC_TYPE;
        if (isHeader) {
          const h = decodeHeader(d, normalizedGroupCode);
          if (h) nextHeaders.push(h);
        } else {
          const c = decodeCatalog(d, normalizedGroupCode);
          if (c) nextCatalog.push(c);
        }
      }

      if (pendingWritesRef.current === 0) {
        setItems(nextItems);
        setHeaders(nextHeaders);
        setCatalog(nextCatalog);
      }
      setSyncMode('synced');
      setSyncError('');
    } catch (err: any) {
      setSyncMode('error');
      setSyncError(err?.message || 'שגיאת סנכרון מול Firestore');
    }
  }, [hasCloudConfig, projectId, apiKey, normalizedGroupCode]);

  // Initial load + 4s live polling when synced with Firestore
  useEffect(() => {
    let cancelled = false;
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

    setSyncMode('connecting');
    setSyncError('');
    pullFromFirestore();
    const timer = setInterval(pullFromFirestore, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [hasCloudConfig, pullFromFirestore]);

  const runCloudWrite = useCallback(
    (fn: () => Promise<void>) => {
      if (!hasCloudConfig) return;
      pendingWritesRef.current += 1;
      fn()
        .catch((err) => {
          setSyncMode('error');
          setSyncError(err?.message || 'שגיאת שמירה ב-Firestore');
        })
        .finally(() => {
          pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
        });
    },
    [hasCloudConfig]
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
        if (!hasCloudConfig) {
          persistLocal(updatedList, headersRef.current, catalogRef.current);
        }
      }
    };

    const interval = setInterval(checkTimers, 30_000);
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

      if (hasCloudConfig) {
        runCloudWrite(() =>
          fsUpsertDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(groupCode)}/items/${encodeURIComponent(newItem.id)}`,
            encodeShoppingItem(newItem)
          )
        );
      } else {
        persistLocal(nextItems, headersRef.current, catalogRef.current);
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

      if (hasCloudConfig) {
        runCloudWrite(() =>
          fsUpsertDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(normalizedGroupCode)}/items/${encodeURIComponent(updated.id)}`,
            encodeShoppingItem(updated)
          )
        );
      } else {
        persistLocal(nextItems, headersRef.current, catalogRef.current);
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

    if (hasCloudConfig) {
      runCloudWrite(() =>
        fsUpsertDoc(
          projectId,
          apiKey,
          `groups/${encodeURIComponent(normalizedGroupCode)}/items/${encodeURIComponent(restored.id)}`,
          encodeShoppingItem(restored)
        )
      );
    } else {
      persistLocal(nextItems, headersRef.current, catalogRef.current);
    }
  }, [undoAction, hasCloudConfig, normalizedGroupCode, projectId, apiKey, persistLocal, runCloudWrite]);

  const deleteItem = useCallback(
    (itemId: string) => {
      const nextItems = itemsRef.current.filter((i) => i.id !== itemId);
      setItems(nextItems);
      itemsRef.current = nextItems;

      if (hasCloudConfig) {
        runCloudWrite(() =>
          fsDeleteDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(normalizedGroupCode)}/items/${encodeURIComponent(itemId)}`
          )
        );
      } else {
        persistLocal(nextItems, headersRef.current, catalogRef.current);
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
    } else {
      persistLocal(nextItems, headersRef.current, catalogRef.current);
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

      if (hasCloudConfig) {
        runCloudWrite(() =>
          fsUpsertDoc(
            projectId,
            apiKey,
            `groups/${encodeURIComponent(groupCode)}/catalog/${encodeURIComponent(headerDocId(header.id))}`,
            encodeListHeader(header)
          )
        );
      } else {
        persistLocal(itemsRef.current, nextHeaders, catalogRef.current);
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
      } else {
        persistLocal(nextItems, nextHeaders, catalogRef.current);
      }
    },
    [hasCloudConfig, normalizedGroupCode, projectId, apiKey, persistLocal, runCloudWrite]
  );

  return {
    items,
    headers,
    catalog,
    syncMode,
    syncError,
    groupCode: normalizedGroupCode,
    refreshNow: pullFromFirestore,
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

import type { CatalogItem, ListHeader, ShoppingItem } from '../types';

/**
 * Exact domain compatibility layer matching Liorfru/shopping-list-android:
 * - ItemTimerLogic.kt (6h DEFERRED auto-return, 24h PURCHASED auto-clear, ranking)
 * - FirestoreSyncManager.kt (UTF-8 Base64URL catalog doc IDs, __header_ doc prefix)
 * - SectionListLogic.kt (ungrouped first, then sorted headers + items)
 */

export const PURCHASED_AUTO_CLEAR_MS = 24 * 60 * 60 * 1000;
export const DEFERRED_AUTO_RETURN_MS = 6 * 60 * 60 * 1000;
export const SORT_ORDER_STEP = 1000;
export const HEADER_DOC_PREFIX = '__header_';
export const HEADER_DOC_TYPE = 'header';
export const DEFAULT_CATEGORY = 'כללי';

export const SHOPPING_CATEGORIES = [
  'כללי',
  'ירקות ופירות',
  'מוצרי חלב וביצים',
  'מאפים ולחם',
  'בשר ודגים',
  'מזווה ויבשים',
  'משקאות',
  'קפואים',
  'ניקיון וטואלטיקה'
];

export function normalizeItemName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeGroupCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, '');
}

/**
 * Matches Kotlin:
 * Base64.encodeToString(normalizedName.toByteArray(Charsets.UTF_8), URL_SAFE | NO_WRAP | NO_PADDING)
 */
export function catalogDocId(normalizedName: string): string {
  const bytes = new TextEncoder().encode(normalizedName);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function headerDocId(headerId: string): string {
  return `${HEADER_DOC_PREFIX}${headerId}`;
}

export function isPurchasedExpired(statusChangedAt: number, nowMs: number): boolean {
  return nowMs - statusChangedAt >= PURCHASED_AUTO_CLEAR_MS;
}

export function isDeferredReadyToReturn(statusChangedAt: number, nowMs: number): boolean {
  return nowMs - statusChangedAt >= DEFERRED_AUTO_RETURN_MS;
}

export function remainingPurchasedMs(statusChangedAt: number, nowMs: number): number {
  return Math.max(0, PURCHASED_AUTO_CLEAR_MS - (nowMs - statusChangedAt));
}

export function remainingDeferredMs(statusChangedAt: number, nowMs: number): number {
  return Math.max(0, DEFERRED_AUTO_RETURN_MS - (nowMs - statusChangedAt));
}

export function formatRemainingHebrew(remainingMs: number): string {
  if (remainingMs <= 0) return 'כעת';
  const totalMinutes = Math.floor(remainingMs / 60_000);
  if (totalMinutes < 1) return 'פחות מדקה';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours} שע׳ ו-${minutes} דק׳`;
  if (hours > 0) return `${hours} שע׳`;
  return `${minutes} דק׳`;
}

export function rankCatalogSuggestions(
  query: string,
  catalog: CatalogItem[],
  limit = 6
): CatalogItem[] {
  const normQuery = normalizeItemName(query);
  if (!normQuery) return [];

  const scored: Array<{ tier: number; item: CatalogItem }> = [];
  for (const item of catalog) {
    const normName = item.normalizedName;
    let tier: number | null = null;
    if (normName === normQuery) tier = 0;
    else if (normName.startsWith(normQuery)) tier = 1;
    else if (normName.split(' ').some((w) => w.startsWith(normQuery))) tier = 2;
    else if (normName.includes(normQuery)) tier = 3;
    if (tier !== null) scored.push({ tier, item });
  }

  scored.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (b.item.usageCount !== a.item.usageCount) return b.item.usageCount - a.item.usageCount;
    return b.item.lastUsedAt - a.item.lastUsedAt;
  });

  return scored.slice(0, limit).map((s) => s.item);
}

export function suggestQuickAddItems(
  catalog: CatalogItem[],
  activeItems: ShoppingItem[],
  limit = 10
): CatalogItem[] {
  const activeNames = new Set(activeItems.map((i) => normalizeItemName(i.name)));
  return [...catalog]
    .filter((c) => !activeNames.has(c.normalizedName))
    .sort((a, b) => {
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      return b.lastUsedAt - a.lastUsedAt;
    })
    .slice(0, limit);
}

export function sortHeaders(headers: ListHeader[]): ListHeader[] {
  return [...headers].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.createdAt - b.createdAt;
  });
}

export function sortItems(items: ShoppingItem[]): ShoppingItem[] {
  return [...items].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return b.updatedAt - a.updatedAt;
  });
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

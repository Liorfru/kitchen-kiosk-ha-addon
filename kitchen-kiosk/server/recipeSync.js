// Quota-safe Cloud Firestore REST v1 sync for Recipes
// Stored in completely isolated subcollection: groups/{groupCode}/recipes/{recipeId}
// Never touches shopping-list-android's `items`, `catalog`, or `headers` collections!

let syncStatus = {
  mode: 'local', // 'local' | 'synced' | 'permission_denied' | 'error'
  lastSyncAt: 0,
  error: ''
};

export function getRecipeSyncStatus() {
  return { ...syncStatus };
}

function normalizeGroupCode(raw = '') {
  return String(raw)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, '');
}

function getValidFirebaseConfig(fb) {
  const projectId = String(fb?.projectId || '').trim();
  const apiKey = String(fb?.apiKey || '').trim();
  const groupCode = normalizeGroupCode(fb?.groupCode || '');
  if (!projectId || !apiKey || groupCode.length < 4) return null;
  return { projectId, apiKey, groupCode };
}

function fsBaseUrl(projectId) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents`;
}

function strVal(v) {
  return { stringValue: String(v ?? '') };
}

function intVal(v) {
  return { integerValue: String(Math.round(Number(v) || 0)) };
}

function boolVal(v) {
  return { booleanValue: Boolean(v) };
}

function strArrayVal(arr) {
  const values = Array.isArray(arr)
    ? arr.map((s) => ({ stringValue: String(s ?? '') }))
    : [];
  return { arrayValue: { values } };
}

function readStr(fields, key, fallback = '') {
  const v = fields?.[key];
  return typeof v?.stringValue === 'string' ? v.stringValue : fallback;
}

function readNum(fields, key, fallback = 0) {
  const v = fields?.[key];
  if (!v) return fallback;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (typeof v.doubleValue === 'number') return v.doubleValue;
  return fallback;
}

function readBool(fields, key, fallback = false) {
  const v = fields?.[key];
  return typeof v?.booleanValue === 'boolean' ? v.booleanValue : fallback;
}

function readStrArray(fields, key) {
  const vals = fields?.[key]?.arrayValue?.values;
  if (!Array.isArray(vals)) return [];
  return vals
    .map((x) => (typeof x?.stringValue === 'string' ? x.stringValue : ''))
    .filter(Boolean);
}

export function encodeRecipeToFirestore(recipe) {
  return {
    fields: {
      id: strVal(recipe.id),
      title: strVal(recipe.title || 'מתכון'),
      sourceType: strVal(recipe.sourceType || 'manual'),
      sourceUrl: strVal(recipe.sourceUrl || ''),
      embedUrl: strVal(recipe.embedUrl || ''),
      instagramShortcode: strVal(recipe.instagramShortcode || ''),
      author: strVal(recipe.author || ''),
      imageUrl: strVal(recipe.imageUrl || ''),
      tags: strArrayVal(recipe.tags),
      favorite: boolVal(recipe.favorite),
      servings: intVal(recipe.servings || 4),
      prepMinutes: intVal(recipe.prepMinutes || 0),
      cookMinutes: intVal(recipe.cookMinutes || 0),
      ingredients: strArrayVal(recipe.ingredients),
      steps: strArrayVal(recipe.steps),
      notes: strVal(recipe.notes || ''),
      createdAt: intVal(recipe.createdAt || Date.now()),
      updatedAt: intVal(recipe.updatedAt || Date.now())
    }
  };
}

export function decodeRecipeFromFirestore(doc) {
  const f = doc?.fields;
  if (!f) return null;
  const docId = String(doc.name || '').split('/').pop() || '';
  const title = readStr(f, 'title');
  if (!title && !docId) return null;
  const now = Date.now();
  const sourceTypeRaw = readStr(f, 'sourceType', 'manual');
  const sourceType = ['instagram', 'pinterest', 'web', 'manual'].includes(sourceTypeRaw)
    ? sourceTypeRaw
    : 'manual';

  return {
    id: readStr(f, 'id') || docId,
    title: title || 'מתכון',
    sourceType,
    sourceUrl: readStr(f, 'sourceUrl'),
    embedUrl: readStr(f, 'embedUrl'),
    instagramShortcode: readStr(f, 'instagramShortcode'),
    author: readStr(f, 'author'),
    imageUrl: readStr(f, 'imageUrl'),
    tags: readStrArray(f, 'tags'),
    favorite: readBool(f, 'favorite', false),
    servings: readNum(f, 'servings', 4),
    prepMinutes: readNum(f, 'prepMinutes', 0),
    cookMinutes: readNum(f, 'cookMinutes', 0),
    ingredients: readStrArray(f, 'ingredients'),
    steps: readStrArray(f, 'steps'),
    notes: readStr(f, 'notes'),
    createdAt: readNum(f, 'createdAt', now),
    updatedAt: readNum(f, 'updatedAt', now)
  };
}

function classifyError(status, message) {
  if (status === 403 || /permission|missing or insufficient/i.test(message || '')) {
    return {
      mode: 'permission_denied',
      error:
        'נדרשת הרשאת recipes ב-Firebase Firestore Rules (match /recipes/{recipeId}) — המתכונים שמורים בינתיים מקומית.'
    };
  }
  return {
    mode: 'error',
    error: message || `Firestore HTTP ${status}`
  };
}

async function fsUpsertRecipe(cfg, recipe) {
  const url = `${fsBaseUrl(cfg.projectId)}/groups/${encodeURIComponent(
    cfg.groupCode
  )}/recipes/${encodeURIComponent(recipe.id)}?key=${encodeURIComponent(cfg.apiKey)}`;
  const resp = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(encodeRecipeToFirestore(recipe))
  });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    const msg = body?.error?.message || `Firestore HTTP ${resp.status}`;
    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }
}

async function fsDeleteRecipe(cfg, recipeId) {
  const url = `${fsBaseUrl(cfg.projectId)}/groups/${encodeURIComponent(
    cfg.groupCode
  )}/recipes/${encodeURIComponent(recipeId)}?key=${encodeURIComponent(cfg.apiKey)}`;
  const resp = await fetch(url, { method: 'DELETE' });
  if (!resp.ok && resp.status !== 404) {
    const body = await resp.json().catch(() => ({}));
    const msg = body?.error?.message || `Firestore HTTP ${resp.status}`;
    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }
}

/**
 * Push a single added/edited recipe to Firestore (1 write, 0 reads).
 */
export async function pushRecipeToFirestore(firebaseSettings, recipe) {
  const cfg = getValidFirebaseConfig(firebaseSettings);
  if (!cfg) {
    syncStatus = { mode: 'local', lastSyncAt: syncStatus.lastSyncAt, error: '' };
    return syncStatus;
  }
  try {
    await fsUpsertRecipe(cfg, recipe);
    syncStatus = { mode: 'synced', lastSyncAt: Date.now(), error: '' };
  } catch (err) {
    const c = classifyError(err.status || 0, err.message);
    syncStatus = { mode: c.mode, lastSyncAt: syncStatus.lastSyncAt, error: c.error };
  }
  return syncStatus;
}

/**
 * Delete a single recipe from Firestore (1 delete, 0 reads).
 */
export async function deleteRecipeFromFirestore(firebaseSettings, recipeId) {
  const cfg = getValidFirebaseConfig(firebaseSettings);
  if (!cfg) return syncStatus;
  try {
    await fsDeleteRecipe(cfg, recipeId);
    syncStatus = { mode: 'synced', lastSyncAt: Date.now(), error: '' };
  } catch (err) {
    const c = classifyError(err.status || 0, err.message);
    syncStatus = { mode: c.mode, lastSyncAt: syncStatus.lastSyncAt, error: c.error };
  }
  return syncStatus;
}

/**
 * On-demand / startup two-way merge between local store.recipes and Firestore
 * `groups/{groupCode}/recipes`. Never polls on a timer!
 */
export async function syncRecipesWithFirestore(store, saveStoreFn) {
  const cfg = getValidFirebaseConfig(store?.settings?.firebase);
  if (!cfg) {
    syncStatus = { mode: 'local', lastSyncAt: 0, error: '' };
    return { recipes: store.recipes || [], syncStatus: getRecipeSyncStatus() };
  }

  try {
    const listUrl = `${fsBaseUrl(cfg.projectId)}/groups/${encodeURIComponent(
      cfg.groupCode
    )}/recipes?pageSize=300&key=${encodeURIComponent(cfg.apiKey)}`;
    const resp = await fetch(listUrl);
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}));
      const msg = body?.error?.message || `Firestore HTTP ${resp.status}`;
      const err = new Error(msg);
      err.status = resp.status;
      throw err;
    }

    const data = await resp.json();
    const docs = Array.isArray(data.documents) ? data.documents : [];
    const remoteMap = new Map();
    for (const d of docs) {
      const r = decodeRecipeFromFirestore(d);
      if (r && r.id) remoteMap.set(r.id, r);
    }

    const localList = Array.isArray(store.recipes) ? store.recipes : [];
    const localMap = new Map(localList.map((r) => [r.id, r]));

    const mergedMap = new Map();
    const toUpload = [];

    // 1. Keep newer version between local & remote; queue local-only recipes to upload
    for (const [id, localRec] of localMap.entries()) {
      const remoteRec = remoteMap.get(id);
      if (!remoteRec) {
        mergedMap.set(id, localRec);
        toUpload.push(localRec);
      } else if ((localRec.updatedAt || 0) > (remoteRec.updatedAt || 0)) {
        mergedMap.set(id, localRec);
        toUpload.push(localRec);
      } else {
        mergedMap.set(id, remoteRec);
      }
    }

    // 2. Pull any remote-only recipes into local store
    for (const [id, remoteRec] of remoteMap.entries()) {
      if (!mergedMap.has(id)) {
        mergedMap.set(id, remoteRec);
      }
    }

    // Upload missing/newer local recipes (sequentially to stay gentle on Firestore)
    for (const rec of toUpload) {
      await fsUpsertRecipe(cfg, rec);
    }

    const mergedList = Array.from(mergedMap.values()).sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    );

    store.recipes = mergedList;
    saveStoreFn(store);
    syncStatus = { mode: 'synced', lastSyncAt: Date.now(), error: '' };
    return { recipes: mergedList, syncStatus: getRecipeSyncStatus() };
  } catch (err) {
    const c = classifyError(err.status || 0, err.message);
    syncStatus = { mode: c.mode, lastSyncAt: syncStatus.lastSyncAt, error: c.error };
    return { recipes: store.recipes || [], syncStatus: getRecipeSyncStatus() };
  }
}

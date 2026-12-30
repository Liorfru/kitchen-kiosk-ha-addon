import type {
  CatalogItem,
  DashboardSettings,
  FamilyNote,
  GoogleAccountState,
  HaEntity,
  ListHeader,
  LocalCalendarEvent,
  MusicPreset,
  MusicSearchResult,
  MusicStatus,
  Recipe,
  ShoppingItem,
  WeatherData
} from '../types';

async function jsonFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {})
    }
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error || `HTTP ${resp.status}`);
  }
  return data as T;
}

// Relative `./api/...` paths work seamlessly both under Home Assistant Ingress
// (/api/hassio_ingress/<token>/) and direct port 3080 (for Tab A7 Fully Kiosk).
export const api = {
  getHealth: () =>
    jsonFetch<{
      ok: boolean;
      isAddon: boolean;
      lanIp: string;
      port: number;
      directUrl: string;
      quickAddUrl: string;
    }>('./api/health'),

  getSettings: () => jsonFetch<DashboardSettings>('./api/settings'),
  saveSettings: (patch: Partial<DashboardSettings>) =>
    jsonFetch<DashboardSettings>('./api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch)
    }),

  getHaStates: () => jsonFetch<{ mode: string; states: HaEntity[] }>('./api/ha/states'),
  callHaService: (domain: string, service: string, payload: Record<string, any>) =>
    jsonFetch<{ mode: string; states: HaEntity[] }>(
      `./api/ha/services/${encodeURIComponent(domain)}/${encodeURIComponent(service)}`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  testHa: (url: string, token: string) =>
    jsonFetch<{ ok: boolean; message?: string; locationName?: string; version?: string }>(
      './api/ha/test',
      { method: 'POST', body: JSON.stringify({ url, token }) }
    ),
  getHaCalendars: (startIso: string, endIso: string) =>
    jsonFetch<{ mode: string; events: any[] }>(
      `./api/ha/calendars?start=${encodeURIComponent(startIso)}&end=${encodeURIComponent(endIso)}`
    ),

  getGoogleStatus: () => jsonFetch<GoogleAccountState>('./api/google/status'),
  saveGoogleCredentials: (clientId: string, clientSecret: string) =>
    jsonFetch<GoogleAccountState>('./api/google/credentials', {
      method: 'PUT',
      body: JSON.stringify({ clientId, clientSecret })
    }),
  startGoogleOAuth: () =>
    jsonFetch<{ authUrl: string; redirectUri: string }>('./api/google/oauth/start', {
      method: 'POST'
    }),
  startGoogleDeviceFlow: () =>
    jsonFetch<{
      deviceCode: string;
      userCode: string;
      verificationUrl: string;
      expiresIn: number;
      interval: number;
    }>('./api/google/device/start', { method: 'POST' }),
  pollGoogleDeviceFlow: (deviceCode: string) =>
    jsonFetch<{ status: 'pending' | 'connected'; account?: GoogleAccountState }>(
      './api/google/device/poll',
      { method: 'POST', body: JSON.stringify({ deviceCode }) }
    ),
  logoutGoogle: () =>
    jsonFetch<GoogleAccountState>('./api/google/logout', { method: 'POST' }),

  getMusicStatus: () => jsonFetch<MusicStatus>('./api/music/status'),
  getMusicPlaylists: () => jsonFetch<{ playlists: MusicPreset[] }>('./api/music/playlists'),
  searchMusic: (query: string) =>
    jsonFetch<{ engine: string; error?: string; results: MusicSearchResult[] }>(
      './api/music/search',
      { method: 'POST', body: JSON.stringify({ query }) }
    ),
  playMusic: (payload: {
    entityId: string;
    query: string;
    mediaType?: string;
    videoId?: string;
    radioMode?: boolean;
  }) =>
    jsonFetch<{ mode: string; engine: string; states: HaEntity[] }>('./api/music/play', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  getMusicPresets: () => jsonFetch<{ presets: MusicPreset[] }>('./api/music/presets'),
  addMusicPreset: (preset: { label: string; query: string; mediaType?: string; radio?: boolean }) =>
    jsonFetch<{ preset: MusicPreset; presets: MusicPreset[] }>('./api/music/presets', {
      method: 'POST',
      body: JSON.stringify(preset)
    }),
  deleteMusicPreset: (id: string) =>
    jsonFetch<{ ok: boolean; presets: MusicPreset[] }>(
      `./api/music/presets/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  getWeather: () => jsonFetch<WeatherData>('./api/weather'),
  searchCity: (q: string) =>
    jsonFetch<{
      results: Array<{ name: string; country: string; admin1: string; lat: number; lon: number }>;
    }>(`./api/weather/search?q=${encodeURIComponent(q)}`),

  getRecipes: () =>
    jsonFetch<{
      recipes: Recipe[];
      syncStatus?: { mode: string; lastSyncAt: number; error: string };
    }>('./api/recipes'),
  syncRecipes: () =>
    jsonFetch<{
      recipes: Recipe[];
      syncStatus: { mode: string; lastSyncAt: number; error: string };
    }>('./api/recipes/sync', { method: 'POST' }),
  extractRecipe: (url: string, captionText?: string) =>
    jsonFetch<{ extracted: Partial<Recipe> & { needsCaptionPaste?: boolean } }>(
      './api/recipes/extract',
      {
        method: 'POST',
        body: JSON.stringify({ url, captionText })
      }
    ),
  createRecipe: (recipe: Partial<Recipe>) =>
    jsonFetch<{ recipe: Recipe }>('./api/recipes', {
      method: 'POST',
      body: JSON.stringify(recipe)
    }),
  updateRecipe: (id: string, patch: Partial<Recipe>) =>
    jsonFetch<{ recipe: Recipe }>(`./api/recipes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch)
    }),
  deleteRecipe: (id: string) =>
    jsonFetch<{ ok: boolean }>(`./api/recipes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getQuickAddQr: () => jsonFetch<{ url: string; qrDataUrl: string }>('./api/quick-add-qr'),

  getFamily: () => jsonFetch<{ notes: FamilyNote[]; events: LocalCalendarEvent[] }>('./api/family'),
  addFamilyNote: (text: string, color: string) =>
    jsonFetch<{ note: FamilyNote }>('./api/family/notes', {
      method: 'POST',
      body: JSON.stringify({ text, color })
    }),
  deleteFamilyNote: (id: string) =>
    jsonFetch<{ ok: boolean }>(`./api/family/notes/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),
  addFamilyEvent: (ev: Omit<LocalCalendarEvent, 'id'>) =>
    jsonFetch<{ event: LocalCalendarEvent }>('./api/family/events', {
      method: 'POST',
      body: JSON.stringify(ev)
    }),
  deleteFamilyEvent: (id: string) =>
    jsonFetch<{ ok: boolean }>(`./api/family/events/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  getLocalShopping: () =>
    jsonFetch<{ items: ShoppingItem[]; headers: ListHeader[]; catalog: CatalogItem[] }>(
      './api/shopping/local'
    ),
  saveLocalShopping: (payload: {
    items: ShoppingItem[];
    headers: ListHeader[];
    catalog: CatalogItem[];
  }) =>
    jsonFetch<{ ok: boolean }>('./api/shopping/local', {
      method: 'PUT',
      body: JSON.stringify(payload)
    })
};

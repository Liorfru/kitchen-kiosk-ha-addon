import express from 'express';
import cors from 'cors';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';
import { isSupervisorAddon, loadStore, saveStore } from './store.js';
import { extractRecipeFromUrl, parseInstagramUrl, parseRecipeText } from './recipeParser.js';
import {
  callHaService,
  getHaCalendarEvents,
  getHaStates,
  getMusicAssistantPlaylists,
  getMusicStatus,
  playYouTubeMusic,
  proxyHaMediaImage,
  searchYouTubeMusic,
  testHaConnection
} from './haClient.js';
import {
  buildGoogleOAuthUrl,
  exchangeGoogleAuthCode,
  fetchUserYouTubePlaylists,
  pollGoogleDeviceFlow,
  sanitizeGooglePublicState,
  searchYouTubeWithGoogleAuth,
  startGoogleDeviceFlow
} from './googleAuth.js';
import { getWeather, searchCity } from './weather.js';
import { renderQuickAddPage } from './quickAddHtml.js';
import {
  deleteRecipeFromFirestore,
  getRecipeSyncStatus,
  pushRecipeToFirestore,
  syncRecipesWithFirestore
} from './recipeSync.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3080);

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// SSE subscribers so phone quick-add immediately refreshes the kitchen tablet
const sseClients = new Set();

function broadcast(event, payload) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

function getLocalLanIp() {
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    for (const addr of list || []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        return addr.address;
      }
    }
  }
  return 'localhost';
}

// --- Server-Sent Events ---
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

// --- Health & Network Info ---
app.get('/api/health', (req, res) => {
  const lanIp = getLocalLanIp();
  res.json({
    ok: true,
    isAddon: isSupervisorAddon(),
    lanIp,
    port: PORT,
    directUrl: `http://${lanIp}:${PORT}`,
    quickAddUrl: `http://${lanIp}:${PORT}/quick-add`,
    now: Date.now()
  });
});

app.get('/api/quick-add-qr', async (req, res) => {
  try {
    const isIngress = Boolean(req.headers['x-ingress-path']);
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const hostHeader = String(req.headers.host || '').trim();
    const lanIp = getLocalLanIp();

    let baseUrl;
    if (isIngress) {
      // Direct port 3080 lets the wife's phone open /quick-add without HA auth cookies
      const hostname = forwardedHost
        ? forwardedHost.replace(/:\d+$/, '')
        : lanIp;
      baseUrl = `http://${hostname}:${PORT}`;
    } else if (
      hostHeader &&
      !hostHeader.startsWith('localhost') &&
      !hostHeader.startsWith('127.0.0.1')
    ) {
      baseUrl = `${req.protocol}://${hostHeader}`;
    } else {
      baseUrl = `http://${lanIp}:${PORT}`;
    }

    const url = `${baseUrl}/quick-add`;
    const qrDataUrl = await QRCode.toDataURL(url, {
      margin: 2,
      width: 260,
      color: { dark: '#0c1017', light: '#f8fafc' }
    });
    res.json({ url, qrDataUrl });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mobile quick-add web page
app.get('/quick-add', (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(renderQuickAddPage());
});

// --- Settings ---
app.get('/api/settings', (_req, res) => {
  const store = loadStore();
  res.json(store.settings);
});

app.put('/api/settings', (req, res) => {
  const store = loadStore();
  const patch = req.body || {};
  const prevFb = JSON.stringify(store.settings.firebase || {});
  store.settings = {
    ...store.settings,
    ...patch,
    kiosk: { ...store.settings.kiosk, ...(patch.kiosk || {}) },
    ha: { ...store.settings.ha, ...(patch.ha || {}) },
    firebase: { ...store.settings.firebase, ...(patch.firebase || {}) },
    weather: { ...store.settings.weather, ...(patch.weather || {}) },
    screensaver: { ...store.settings.screensaver, ...(patch.screensaver || {}) },
    music: { ...store.settings.music, ...(patch.music || {}) },
    layout: patch.layout
      ? { ...store.settings.layout, ...patch.layout }
      : store.settings.layout
  };
  saveStore(store);
  broadcast('settings_updated', store.settings);
  if (JSON.stringify(store.settings.firebase || {}) !== prevFb) {
    syncRecipesWithFirestore(store, saveStore)
      .then(() => broadcast('recipes_updated', { action: 'synced' }))
      .catch(() => {});
  }
  res.json(store.settings);
});

// --- Home Assistant Proxy ---
app.post('/api/ha/test', async (req, res) => {
  try {
    const { url, token } = req.body || {};
    const result = await testHaConnection(url, token);
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/ha/states', async (_req, res) => {
  try {
    const store = loadStore();
    const data = await getHaStates(store.settings.ha);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message, mode: 'error', states: [] });
  }
});

app.post('/api/ha/services/:domain/:service', async (req, res) => {
  try {
    const store = loadStore();
    const data = await callHaService(
      store.settings.ha,
      req.params.domain,
      req.params.service,
      req.body || {}
    );
    broadcast('ha_updated', { domain: req.params.domain, service: req.params.service });
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/ha/calendars', async (req, res) => {
  try {
    const store = loadStore();
    const start = String(req.query.start || new Date().toISOString());
    const end = String(
      req.query.end || new Date(Date.now() + 7 * 86400_000).toISOString()
    );
    const data = await getHaCalendarEvents(store.settings.ha, start, end);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message, events: [] });
  }
});

app.get('/api/ha/media-proxy', async (req, res) => {
  try {
    const store = loadStore();
    const img = await proxyHaMediaImage(store.settings.ha, req.query.path || '');
    res.setHeader('Content-Type', img.contentType);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(img.buffer);
  } catch {
    res.status(404).end();
  }
});

// --- Google Account OAuth Login for YouTube Music ---
const pendingOAuthStates = new Map();

function resolveExternalOrigin(req) {
  const isIngress = Boolean(req.headers['x-ingress-path']);
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const hostHeader = String(req.headers.host || '').trim();
  const lanIp = getLocalLanIp();
  if (isIngress) {
    const hostname = forwardedHost ? forwardedHost.replace(/:\d+$/, '') : lanIp;
    return `http://${hostname}:${PORT}`;
  }
  if (hostHeader && !hostHeader.startsWith('localhost') && !hostHeader.startsWith('127.0.0.1')) {
    return `${req.protocol}://${hostHeader}`;
  }
  return `http://${lanIp}:${PORT}`;
}

app.get('/api/google/status', (req, res) => {
  const store = loadStore();
  const origin = resolveExternalOrigin(req);
  res.json({
    ...sanitizeGooglePublicState(store.googleAuth),
    redirectUri: `${origin}/api/google/oauth/callback`
  });
});

app.put('/api/google/credentials', (req, res) => {
  const store = loadStore();
  const clientId = String(req.body?.clientId || '').trim();
  const clientSecret = String(req.body?.clientSecret || '').trim();
  store.googleAuth = {
    ...(store.googleAuth || {}),
    clientId,
    ...(clientSecret ? { clientSecret } : {})
  };
  saveStore(store);
  const origin = resolveExternalOrigin(req);
  res.json({
    ...sanitizeGooglePublicState(store.googleAuth),
    redirectUri: `${origin}/api/google/oauth/callback`
  });
});

app.post('/api/google/oauth/start', (req, res) => {
  try {
    const store = loadStore();
    const origin = resolveExternalOrigin(req);
    const redirectUri = `${origin}/api/google/oauth/callback`;
    const state = crypto.randomBytes(16).toString('hex');
    pendingOAuthStates.set(state, { createdAt: Date.now(), redirectUri });
    const authUrl = buildGoogleOAuthUrl(store.googleAuth, redirectUri, state);
    res.json({ authUrl, redirectUri });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/google/oauth/callback', async (req, res) => {
  const code = String(req.query.code || '');
  const state = String(req.query.state || '');
  const errParam = String(req.query.error || '');

  if (errParam) {
    return res
      .status(400)
      .send(`<html><body style="background:#0c1017;color:#fecaca;font-family:sans-serif;padding:40px;text-align:center"><h2>Google Sign-In Cancelled</h2><p>${errParam}</p><p><a href="/" style="color:#f59e0b">Return to Kiosk</a></p></body></html>`);
  }

  const pending = pendingOAuthStates.get(state);
  pendingOAuthStates.delete(state);
  if (!code || !pending) {
    return res
      .status(400)
      .send('<html><body style="background:#0c1017;color:#fecaca;font-family:sans-serif;padding:40px;text-align:center"><h2>Invalid or expired OAuth session</h2><p><a href="/" style="color:#f59e0b">Return to Kiosk</a></p></body></html>');
  }

  try {
    const store = loadStore();
    store.googleAuth = await exchangeGoogleAuthCode(store.googleAuth, code, pending.redirectUri);
    saveStore(store);
    broadcast('google_auth_updated', sanitizeGooglePublicState(store.googleAuth));
    res.send(
      `<html><body style="background:#0c1017;color:#a7f3d0;font-family:sans-serif;padding:40px;text-align:center"><h2>✓ Signed in as ${store.googleAuth.email || 'Google Account'}</h2><p>You can close this window and return to the Kitchen Kiosk.</p><script>setTimeout(() => { try { window.close(); } catch {} location.href = '/'; }, 1400);</script></body></html>`
    );
  } catch (err) {
    res
      .status(500)
      .send(`<html><body style="background:#0c1017;color:#fecaca;font-family:sans-serif;padding:40px;text-align:center"><h2>Google Login Error</h2><p>${err.message}</p><p><a href="/" style="color:#f59e0b">Return to Kiosk</a></p></body></html>`);
  }
});

app.post('/api/google/device/start', async (_req, res) => {
  try {
    const store = loadStore();
    const flow = await startGoogleDeviceFlow(store.googleAuth);
    res.json(flow);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/google/device/poll', async (req, res) => {
  try {
    const store = loadStore();
    const result = await pollGoogleDeviceFlow(store.googleAuth, String(req.body?.deviceCode || ''));
    if (result.status === 'connected' && result.googleAuth) {
      store.googleAuth = result.googleAuth;
      saveStore(store);
      broadcast('google_auth_updated', sanitizeGooglePublicState(store.googleAuth));
      return res.json({ status: 'connected', account: sanitizeGooglePublicState(store.googleAuth) });
    }
    res.json({ status: 'pending' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/google/logout', (_req, res) => {
  const store = loadStore();
  store.googleAuth = {
    ...(store.googleAuth || {}),
    accessToken: '',
    refreshToken: '',
    expiresAt: 0,
    email: '',
    name: '',
    picture: ''
  };
  saveStore(store);
  broadcast('google_auth_updated', sanitizeGooglePublicState(store.googleAuth));
  res.json(sanitizeGooglePublicState(store.googleAuth));
});

// --- YouTube Music -> Google Speakers (Google Account + Music Assistant + Cast) ---
app.get('/api/music/status', async (_req, res) => {
  try {
    const store = loadStore();
    const status = await getMusicStatus(store.settings.ha);
    res.json({
      ...status,
      googleAccount: sanitizeGooglePublicState(store.googleAuth)
    });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/music/playlists', async (_req, res) => {
  try {
    const store = loadStore();
    // 1. Pull real YouTube Music playlists from Music Assistant if available
    const maPlaylists = await getMusicAssistantPlaylists(store.settings.ha).catch(() => []);

    // 2. Also pull from Google OAuth YouTube API if signed in
    let googlePlaylists = [];
    if (store.googleAuth?.refreshToken || store.googleAuth?.accessToken) {
      googlePlaylists = await fetchUserYouTubePlaylists(store.googleAuth, (updated) => {
        store.googleAuth = updated;
        saveStore(store);
      }).catch(() => []);
    }

    const seen = new Set();
    const combined = [];
    for (const p of [...maPlaylists, ...googlePlaylists]) {
      const key = String(p.label || '').toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        combined.push(p);
      }
    }
    res.json({
      playlists: combined,
      source: maPlaylists.length > 0 ? 'music_assistant' : googlePlaylists.length > 0 ? 'google' : 'none'
    });
  } catch (err) {
    res.json({ playlists: [], error: err.message });
  }
});

app.post('/api/music/search', async (req, res) => {
  try {
    const store = loadStore();
    const query = String(req.body?.query || '').trim();
    // 1. Prefer signed-in Google Account YouTube Data API search (gives real videoId & playlists!)
    if (store.googleAuth?.refreshToken || store.googleAuth?.accessToken) {
      try {
        const ytResults = await searchYouTubeWithGoogleAuth(store.googleAuth, query, (updated) => {
          store.googleAuth = updated;
          saveStore(store);
        });
        if (Array.isArray(ytResults) && ytResults.length > 0) {
          return res.json({ engine: 'google_youtube', results: ytResults });
        }
      } catch (err) {
        console.warn('[music] Google YouTube search fallback:', err.message);
      }
    }
    // 2. Fallback to Music Assistant search
    const data = await searchYouTubeMusic(store.settings.ha, query);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message, results: [] });
  }
});

app.post('/api/music/play', async (req, res) => {
  try {
    const store = loadStore();
    let query = String(req.body?.query || '').trim();
    let videoId = String(req.body?.videoId || '').trim();
    let mediaType = String(req.body?.mediaType || '').trim();

    // If user typed a plain search term and has Google Account connected, resolve real YouTube videoId first
    if (
      query &&
      !videoId &&
      !/^https?:\/\//i.test(query) &&
      !query.includes('://') &&
      (store.googleAuth?.refreshToken || store.googleAuth?.accessToken)
    ) {
      try {
        const ytResults = await searchYouTubeWithGoogleAuth(store.googleAuth, query, (updated) => {
          store.googleAuth = updated;
          saveStore(store);
        });
        if (ytResults && ytResults[0]) {
          query = ytResults[0].uri;
          videoId = ytResults[0].videoId || '';
          mediaType = ytResults[0].mediaType || mediaType;
        }
      } catch {
        // Fall through to Music Assistant text play
      }
    }

    const data = await playYouTubeMusic(store.settings.ha, {
      entityId: req.body?.entityId,
      query,
      mediaType,
      videoId,
      radioMode: req.body?.radioMode !== false
    });
    broadcast('ha_updated', { domain: 'media_player', service: 'play_media' });
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/music/presets', (_req, res) => {
  const store = loadStore();
  res.json({ presets: store.musicPresets || [] });
});

app.post('/api/music/presets', (req, res) => {
  const store = loadStore();
  const label = String(req.body?.label || '').trim();
  const query = String(req.body?.query || '').trim();
  if (!label || !query) {
    return res.status(400).json({ error: 'Label and query/URL are required' });
  }
  const preset = {
    id: `ytm-${crypto.randomUUID().slice(0, 8)}`,
    label,
    query,
    mediaType: String(req.body?.mediaType || 'playlist'),
    radio: req.body?.radio !== false
  };
  store.musicPresets = [preset, ...(store.musicPresets || [])];
  saveStore(store);
  res.status(201).json({ preset, presets: store.musicPresets });
});

app.delete('/api/music/presets/:id', (req, res) => {
  const store = loadStore();
  store.musicPresets = (store.musicPresets || []).filter((p) => p.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true, presets: store.musicPresets });
});

// --- Weather ---
app.get('/api/weather', async (_req, res) => {
  const store = loadStore();
  const { lat, lon, city } = store.settings.weather;
  const data = await getWeather(lat, lon, city);
  res.json(data);
});

app.get('/api/weather/search', async (req, res) => {
  try {
    const results = await searchCity(req.query.q || '');
    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message, results: [] });
  }
});

// --- Recipes (local /data/store.json + isolated Firestore groups/{groupCode}/recipes sync) ---
app.get('/api/recipes', (_req, res) => {
  const store = loadStore();
  res.json({ recipes: store.recipes, syncStatus: getRecipeSyncStatus() });
});

app.post('/api/recipes/sync', async (_req, res) => {
  const store = loadStore();
  const result = await syncRecipesWithFirestore(store, saveStore);
  broadcast('recipes_updated', { action: 'synced' });
  res.json(result);
});

app.post('/api/recipes/extract', async (req, res) => {
  try {
    const { url, captionText } = req.body || {};
    let extracted = url ? await extractRecipeFromUrl(url) : null;

    if (captionText && String(captionText).trim()) {
      const parsed = parseRecipeText(captionText);
      if (extracted) {
        extracted = {
          ...extracted,
          title: parsed.title || extracted.title,
          ingredients: parsed.ingredients.length ? parsed.ingredients : extracted.ingredients,
          steps: parsed.steps.length ? parsed.steps : extracted.steps,
          servings: parsed.servings || extracted.servings,
          cookMinutes: parsed.cookMinutes || extracted.cookMinutes,
          notes: extracted.notes || String(captionText).trim(),
          needsCaptionPaste: false
        };
      } else {
        extracted = {
          title: parsed.title || 'מתכון חדש',
          sourceType: 'manual',
          sourceUrl: '',
          embedUrl: '',
          instagramShortcode: '',
          author: 'מטבח הבית',
          imageUrl: '',
          tags: ['ארוחת ערב'],
          servings: parsed.servings,
          prepMinutes: parsed.prepMinutes,
          cookMinutes: parsed.cookMinutes,
          ingredients: parsed.ingredients,
          steps: parsed.steps,
          notes: '',
          needsCaptionPaste: false
        };
      }
    }

    res.json({ extracted });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/recipes/quick-add', async (req, res) => {
  try {
    const { url = '', title = '', caption = '', tags = [] } = req.body || {};
    let extracted = null;
    if (url) {
      extracted = await extractRecipeFromUrl(url).catch(() => null);
    }
    const parsedCaption = caption ? parseRecipeText(caption) : null;
    const ig = parseInstagramUrl(url);
    const now = Date.now();

    const recipe = {
      id: `recipe-${crypto.randomUUID().slice(0, 8)}`,
      title:
        title ||
        parsedCaption?.title ||
        extracted?.title ||
        (ig ? `Instagram Reel (${ig.shortcode})` : 'מתכון חדש'),
      sourceType: extracted?.sourceType || (ig ? 'instagram' : url ? 'web' : 'manual'),
      sourceUrl: url || extracted?.sourceUrl || '',
      embedUrl: ig ? ig.embedUrl : extracted?.embedUrl || '',
      instagramShortcode: ig ? ig.shortcode : extracted?.instagramShortcode || '',
      author: extracted?.author || (ig ? 'Instagram' : 'מטבח הבית'),
      imageUrl: extracted?.imageUrl || '',
      tags: Array.isArray(tags) && tags.length > 0 ? tags : extracted?.tags || ['אינסטגרם'],
      favorite: false,
      servings: parsedCaption?.servings || extracted?.servings || 4,
      prepMinutes: parsedCaption?.prepMinutes || extracted?.prepMinutes || 0,
      cookMinutes: parsedCaption?.cookMinutes || extracted?.cookMinutes || 0,
      ingredients:
        parsedCaption?.ingredients?.length
          ? parsedCaption.ingredients
          : extracted?.ingredients || [],
      steps:
        parsedCaption?.steps?.length ? parsedCaption.steps : extracted?.steps || [],
      notes: caption || extracted?.notes || '',
      createdAt: now,
      updatedAt: now
    };

    const store = loadStore();
    store.recipes.unshift(recipe);
    saveStore(store);
    pushRecipeToFirestore(store.settings.firebase, recipe).catch(() => {});
    broadcast('recipes_updated', { action: 'added', recipe });
    res.status(201).json({ recipe, syncStatus: getRecipeSyncStatus() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/recipes', (req, res) => {
  const body = req.body || {};
  const ig = parseInstagramUrl(body.sourceUrl || '');
  const now = Date.now();
  const recipe = {
    id: `recipe-${crypto.randomUUID().slice(0, 8)}`,
    title: String(body.title || 'מתכון חדש').trim(),
    sourceType: body.sourceType || (ig ? 'instagram' : body.sourceUrl ? 'web' : 'manual'),
    sourceUrl: String(body.sourceUrl || '').trim(),
    embedUrl: body.embedUrl || (ig ? ig.embedUrl : ''),
    instagramShortcode: body.instagramShortcode || (ig ? ig.shortcode : ''),
    author: String(body.author || (ig ? 'Instagram' : 'מטבח הבית')).trim(),
    imageUrl: String(body.imageUrl || '').trim(),
    tags: Array.isArray(body.tags) ? body.tags : [],
    favorite: Boolean(body.favorite),
    servings: Number(body.servings) || 4,
    prepMinutes: Number(body.prepMinutes) || 0,
    cookMinutes: Number(body.cookMinutes) || 0,
    ingredients: Array.isArray(body.ingredients) ? body.ingredients : [],
    steps: Array.isArray(body.steps) ? body.steps : [],
    notes: String(body.notes || ''),
    createdAt: now,
    updatedAt: now
  };

  const store = loadStore();
  store.recipes.unshift(recipe);
  saveStore(store);
  pushRecipeToFirestore(store.settings.firebase, recipe).catch(() => {});
  broadcast('recipes_updated', { action: 'added', recipe });
  res.status(201).json({ recipe, syncStatus: getRecipeSyncStatus() });
});

app.put('/api/recipes/:id', (req, res) => {
  const store = loadStore();
  const idx = store.recipes.findIndex((r) => r.id === req.params.id);
  if (idx < 0) return res.status(404).json({ error: 'Recipe not found' });

  const body = req.body || {};
  const ig = parseInstagramUrl(body.sourceUrl ?? store.recipes[idx].sourceUrl ?? '');
  store.recipes[idx] = {
    ...store.recipes[idx],
    ...body,
    id: req.params.id,
    embedUrl: body.embedUrl ?? (ig ? ig.embedUrl : store.recipes[idx].embedUrl),
    instagramShortcode:
      body.instagramShortcode ?? (ig ? ig.shortcode : store.recipes[idx].instagramShortcode),
    updatedAt: Date.now()
  };
  saveStore(store);
  pushRecipeToFirestore(store.settings.firebase, store.recipes[idx]).catch(() => {});
  broadcast('recipes_updated', { action: 'updated', recipe: store.recipes[idx] });
  res.json({ recipe: store.recipes[idx], syncStatus: getRecipeSyncStatus() });
});

app.delete('/api/recipes/:id', (req, res) => {
  const store = loadStore();
  const before = store.recipes.length;
  store.recipes = store.recipes.filter((r) => r.id !== req.params.id);
  if (store.recipes.length === before) {
    return res.status(404).json({ error: 'Recipe not found' });
  }
  saveStore(store);
  deleteRecipeFromFirestore(store.settings.firebase, req.params.id).catch(() => {});
  broadcast('recipes_updated', { action: 'deleted', id: req.params.id });
  res.json({ ok: true, syncStatus: getRecipeSyncStatus() });
});

// --- Family Notes & Local Calendar Events ---
app.get('/api/family', (_req, res) => {
  const store = loadStore();
  res.json({
    notes: store.familyNotes || [],
    events: store.localEvents || []
  });
});

app.post('/api/family/notes', (req, res) => {
  const store = loadStore();
  const note = {
    id: `note-${crypto.randomUUID().slice(0, 8)}`,
    text: String(req.body?.text || '').trim(),
    color: req.body?.color || 'amber',
    pinned: Boolean(req.body?.pinned),
    createdAt: Date.now()
  };
  if (!note.text) return res.status(400).json({ error: 'Note text required' });
  store.familyNotes.unshift(note);
  saveStore(store);
  res.status(201).json({ note });
});

app.delete('/api/family/notes/:id', (req, res) => {
  const store = loadStore();
  store.familyNotes = store.familyNotes.filter((n) => n.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true });
});

app.post('/api/family/events', (req, res) => {
  const store = loadStore();
  const ev = {
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    title: String(req.body?.title || '').trim(),
    date: String(req.body?.date || new Date().toISOString().slice(0, 10)),
    startTime: String(req.body?.startTime || '18:00'),
    endTime: String(req.body?.endTime || '19:00'),
    calendar: String(req.body?.calendar || 'משפחה')
  };
  if (!ev.title) return res.status(400).json({ error: 'Event title required' });
  store.localEvents.push(ev);
  saveStore(store);
  res.status(201).json({ event: ev });
});

app.delete('/api/family/events/:id', (req, res) => {
  const store = loadStore();
  store.localEvents = store.localEvents.filter((e) => e.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true });
});

// --- Local Shopping List Fallback (when Firebase Group Code isn't connected yet) ---
app.get('/api/shopping/local', (_req, res) => {
  const store = loadStore();
  res.json(store.localShopping || { items: [], headers: [], catalog: [] });
});

app.put('/api/shopping/local', (req, res) => {
  const store = loadStore();
  store.localShopping = {
    items: Array.isArray(req.body?.items) ? req.body.items : [],
    headers: Array.isArray(req.body?.headers) ? req.body.headers : [],
    catalog: Array.isArray(req.body?.catalog) ? req.body.catalog : []
  };
  saveStore(store);
  res.json({ ok: true });
});

// --- Serve built Vite SPA in production ---
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path === '/quick-add') return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[kitchen-kiosk] Server listening on http://0.0.0.0:${PORT}`);
  console.log(`[kitchen-kiosk] LAN URL:       http://${getLocalLanIp()}:${PORT}`);
  console.log(`[kitchen-kiosk] Quick-Add URL: http://${getLocalLanIp()}:${PORT}/quick-add`);
  // One-time startup sync for recipes with Firestore (zero polling!)
  const store = loadStore();
  syncRecipesWithFirestore(store, saveStore)
    .then(({ syncStatus }) => {
      if (syncStatus.mode === 'synced') {
        console.log(`[kitchen-kiosk] Recipes synced with Firebase (${store.recipes.length} recipes)`);
      }
    })
    .catch(() => {});
});

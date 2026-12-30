// Home Assistant REST proxy with native HA Add-on Supervisor auto-auth + interactive Demo Mode

function createDemoEntities() {
  const now = new Date().toISOString();
  return [
    {
      entity_id: 'light.kitchen_main',
      state: 'on',
      attributes: {
        friendly_name: 'מטבח ראשי · Kitchen Main',
        brightness: 215,
        supported_color_modes: ['brightness'],
        area: 'Kitchen'
      },
      last_changed: now
    },
    {
      entity_id: 'light.kitchen_island',
      state: 'on',
      attributes: {
        friendly_name: 'אי מטבח · Kitchen Island',
        brightness: 170,
        supported_color_modes: ['brightness'],
        area: 'Kitchen'
      },
      last_changed: now
    },
    {
      entity_id: 'light.living_room',
      state: 'on',
      attributes: {
        friendly_name: 'סלון · Living Room',
        brightness: 185,
        supported_color_modes: ['brightness'],
        area: 'Living Room'
      },
      last_changed: now
    },
    {
      entity_id: 'light.dining_table',
      state: 'off',
      attributes: {
        friendly_name: 'פינת אוכל · Dining Table',
        brightness: 0,
        supported_color_modes: ['brightness'],
        area: 'Living Room'
      },
      last_changed: now
    },
    {
      entity_id: 'light.master_bedroom',
      state: 'off',
      attributes: {
        friendly_name: 'חדר שינה · Bedroom',
        brightness: 0,
        supported_color_modes: ['brightness'],
        area: 'Bedroom'
      },
      last_changed: now
    },
    {
      entity_id: 'light.balcony',
      state: 'off',
      attributes: {
        friendly_name: 'מרפסת · Balcony',
        brightness: 0,
        supported_color_modes: ['onoff'],
        area: 'Outdoor'
      },
      last_changed: now
    },
    {
      entity_id: 'climate.living_room_ac',
      state: 'cool',
      attributes: {
        friendly_name: 'מזגן סלון ומטבח · Living AC',
        current_temperature: 23.5,
        temperature: 22,
        min_temp: 16,
        max_temp: 30,
        hvac_modes: ['off', 'cool', 'heat', 'dry', 'fan_only', 'auto'],
        fan_mode: 'auto'
      },
      last_changed: now
    },
    {
      entity_id: 'climate.bedroom_ac',
      state: 'off',
      attributes: {
        friendly_name: 'מזגן חדר שינה · Bedroom AC',
        current_temperature: 22.0,
        temperature: 23,
        min_temp: 16,
        max_temp: 30,
        hvac_modes: ['off', 'cool', 'heat', 'dry', 'auto']
      },
      last_changed: now
    },
    {
      entity_id: 'switch.boiler',
      state: 'off',
      attributes: {
        friendly_name: 'דוד חשמל · Water Heater',
        icon: 'mdi:water-boiler'
      },
      last_changed: now
    },
    {
      entity_id: 'switch.espresso_machine',
      state: 'on',
      attributes: {
        friendly_name: 'מכונת אספרסו · Espresso',
        icon: 'mdi:coffee-maker'
      },
      last_changed: now
    },
    {
      entity_id: 'cover.living_room_shutter',
      state: 'open',
      attributes: {
        friendly_name: 'תריס סלון · Living Blinds',
        current_position: 85
      },
      last_changed: now
    },
    {
      entity_id: 'binary_sensor.front_door',
      state: 'off',
      attributes: {
        friendly_name: 'דלת כניסה · Front Door',
        device_class: 'door'
      },
      last_changed: now
    },
    {
      entity_id: 'sensor.kitchen_temperature',
      state: '23.4',
      attributes: {
        friendly_name: 'טמפ׳ מטבח · Kitchen Temp',
        unit_of_measurement: '°C',
        device_class: 'temperature'
      },
      last_changed: now
    },
    {
      entity_id: 'sensor.kitchen_humidity',
      state: '52',
      attributes: {
        friendly_name: 'לחות מטבח · Humidity',
        unit_of_measurement: '%',
        device_class: 'humidity'
      },
      last_changed: now
    },
    {
      entity_id: 'scene.cooking_mode',
      state: 'scening',
      attributes: {
        friendly_name: 'מצב בישול · Cooking Bright'
      },
      last_changed: now
    },
    {
      entity_id: 'scene.movie_night',
      state: 'scening',
      attributes: {
        friendly_name: 'ערב סרט · Movie Night'
      },
      last_changed: now
    },
    {
      entity_id: 'scene.good_night',
      state: 'scening',
      attributes: {
        friendly_name: 'לילה טוב · Good Night'
      },
      last_changed: now
    },
    {
      entity_id: 'media_player.kitchen_speaker',
      state: 'playing',
      attributes: {
        friendly_name: 'רמקול מטבח · Kitchen Nest',
        media_title: 'שיר של יום חולין',
        media_artist: 'אילנית · YouTube Music',
        media_album_name: 'קלאסיקות ישראליות',
        volume_level: 0.45,
        is_volume_muted: false,
        app_name: 'YouTube Music'
      },
      last_changed: now
    },
    {
      entity_id: 'media_player.living_room_speaker',
      state: 'idle',
      attributes: {
        friendly_name: 'רמקול סלון · Living Google Home',
        media_title: '',
        media_artist: '',
        volume_level: 0.4,
        is_volume_muted: false
      },
      last_changed: now
    },
    {
      entity_id: 'calendar.family',
      state: 'off',
      attributes: {
        friendly_name: 'יומן משפחתי · Family Calendar'
      },
      last_changed: now
    }
  ];
}

let demoStates = createDemoEntities();

function normalizeHaUrl(rawUrl) {
  return String(rawUrl || '').trim().replace(/\/+$/, '');
}

/**
 * Resolves Home Assistant connection:
 * 1. Explicit Demo Mode -> demo
 * 2. Manual URL + Long-Lived Access Token -> live
 * 3. Native HA Add-on Supervisor auto-auth (SUPERVISOR_TOKEN) -> supervisor
 * 4. Fallback -> demo
 */
export function resolveHaConnection(haConfig) {
  if (haConfig?.useDemo) {
    return { mode: 'demo', url: '', token: '' };
  }
  const manualUrl = normalizeHaUrl(haConfig?.url);
  const manualToken = String(haConfig?.token || '').trim();
  if (manualUrl && manualToken) {
    return { mode: 'live', url: manualUrl, token: manualToken };
  }
  if (process.env.SUPERVISOR_TOKEN) {
    return {
      mode: 'supervisor',
      url: process.env.SUPERVISOR_URL || 'http://supervisor/core',
      token: process.env.SUPERVISOR_TOKEN
    };
  }
  return { mode: 'demo', url: '', token: '' };
}

async function haFetch(conn, endpoint, options = {}) {
  const baseUrl = normalizeHaUrl(conn?.url);
  const token = String(conn?.token || '').trim();
  if (!baseUrl || !token) {
    throw new Error('Home Assistant URL and token are not configured');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(`${baseUrl}${endpoint}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`HA HTTP ${resp.status}: ${text.slice(0, 140)}`);
    }
    const contentType = resp.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return await resp.json();
    }
    return await resp.text();
  } finally {
    clearTimeout(timeout);
  }
}

export async function testHaConnection(url, token) {
  const conn =
    !url && !token && process.env.SUPERVISOR_TOKEN
      ? {
          url: process.env.SUPERVISOR_URL || 'http://supervisor/core',
          token: process.env.SUPERVISOR_TOKEN
        }
      : { url, token };
  const info = await haFetch(conn, '/api/');
  const config = await haFetch(conn, '/api/config').catch(() => null);
  return {
    ok: true,
    message: info?.message || 'API running.',
    locationName: config?.location_name || '',
    version: config?.version || ''
  };
}

const MONETARY_UNITS = new Set([
  '₪',
  'ils',
  'nis',
  'usd',
  '$',
  'eur',
  '€',
  'gbp',
  '£',
  'btc',
  'eth',
  'usdt',
  'usdc'
]);

const FINANCIAL_PATTERN =
  /wallet|balance|ilbank|bank|credit.?card|debit|checking|savings|net.?worth|salary|paybox|crypto|portfolio|יתרה|יתרת|בנק|ארנק|אשראי|עו"ש|עו״ש|חשבון בנק|משכורת/i;

/**
 * Excludes sensitive financial / bank / wallet balance entities from ever appearing on the kitchen kiosk.
 */
export function isSensitiveFinancialEntity(entity) {
  if (!entity || !entity.entity_id) return false;
  const attrs = entity.attributes || {};
  if (String(attrs.device_class || '').toLowerCase() === 'monetary') return true;
  const unit = String(attrs.unit_of_measurement || '').trim().toLowerCase();
  if (unit && MONETARY_UNITS.has(unit)) return true;
  if (FINANCIAL_PATTERN.test(String(entity.entity_id))) return true;
  if (FINANCIAL_PATTERN.test(String(attrs.friendly_name || ''))) return true;
  return false;
}

function sanitizeHaStates(states) {
  if (!Array.isArray(states)) return [];
  return states.filter(
    (e) => !isSensitiveFinancialEntity(e) && !String(e?.entity_id || '').startsWith('calendar.')
  );
}

export async function getHaStates(haConfig) {
  const conn = resolveHaConnection(haConfig);
  if (conn.mode === 'demo') {
    return { mode: 'demo', states: sanitizeHaStates(demoStates) };
  }
  const states = await haFetch(conn, '/api/states');
  return { mode: conn.mode, states: sanitizeHaStates(states) };
}

export async function callHaService(haConfig, domain, service, payload = {}) {
  const conn = resolveHaConnection(haConfig);
  if (conn.mode === 'demo') {
    applyDemoService(domain, service, payload);
    return { mode: 'demo', states: sanitizeHaStates(demoStates) };
  }
  await haFetch(conn, `/api/services/${encodeURIComponent(domain)}/${encodeURIComponent(service)}`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  const states = await haFetch(conn, '/api/states');
  return { mode: conn.mode, states: sanitizeHaStates(states) };
}

let cachedMaInfo = {
  checkedAt: 0,
  domain: null,
  configEntryId: null,
  maEntityIds: []
};

export async function detectMusicAssistant(conn, forceRefresh = false) {
  const ttl = cachedMaInfo.domain && cachedMaInfo.configEntryId ? 5 * 60_000 : 10_000;
  if (!forceRefresh && cachedMaInfo.checkedAt > 0 && Date.now() - cachedMaInfo.checkedAt < ttl) {
    return cachedMaInfo;
  }
  try {
    const services = await haFetch(conn, '/api/services');
    let domain = null;
    if (Array.isArray(services)) {
      if (services.some((s) => s.domain === 'music_assistant')) domain = 'music_assistant';
      else if (services.some((s) => s.domain === 'mass')) domain = 'mass';
    }

    let configEntryId = null;
    let maEntityIds = [];

    if (domain) {
      const tpl =
        "{% set ents = integration_entities('music_assistant') %}" +
        "{% if ents | length == 0 %}{% set ents = integration_entities('mass') %}{% endif %}" +
        "{{ {'entities': ents, 'config_entry_id': (config_entry_id(ents[0]) if ents | length > 0 else '')} | to_json }}";
      try {
        const rendered = await haFetch(conn, '/api/template', {
          method: 'POST',
          body: JSON.stringify({ template: tpl })
        });
        const parsed = typeof rendered === 'string' ? JSON.parse(rendered) : rendered;
        if (Array.isArray(parsed?.entities)) {
          maEntityIds = parsed.entities.filter((id) => String(id).startsWith('media_player.'));
        }
        if (parsed?.config_entry_id) {
          configEntryId = String(parsed.config_entry_id);
        }
      } catch {
        // Fallback: identify MA players by mass_player_type / active_queue attributes
      }
    }

    cachedMaInfo = { checkedAt: Date.now(), domain, configEntryId, maEntityIds };
  } catch {
    cachedMaInfo = { checkedAt: Date.now(), domain: null, configEntryId: null, maEntityIds: [] };
  }
  return cachedMaInfo;
}

export async function getMusicStatus(haConfig) {
  const conn = resolveHaConnection(haConfig);
  if (conn.mode === 'demo') {
    return {
      mode: 'demo',
      musicAssistantDomain: 'demo',
      configEntryId: 'demo',
      maEntityIds: ['media_player.kitchen_speaker', 'media_player.living_room_speaker'],
      speakers: sanitizeHaStates(demoStates)
        .filter((e) => e.entity_id.startsWith('media_player.'))
        .map((e) => ({
          entity_id: e.entity_id,
          name: e.attributes?.friendly_name || e.entity_id,
          isMusicAssistant: true,
          state: e.state
        }))
    };
  }
  const [ma, states] = await Promise.all([
    detectMusicAssistant(conn, true),
    haFetch(conn, '/api/states').catch(() => [])
  ]);
  const maSet = new Set(ma.maEntityIds || []);
  const speakers = sanitizeHaStates(states)
    .filter((e) => e.entity_id.startsWith('media_player.'))
    .map((e) => ({
      entity_id: e.entity_id,
      name: e.attributes?.friendly_name || e.entity_id,
      isMusicAssistant: Boolean(
        maSet.has(e.entity_id) ||
          e.attributes?.mass_player_type ||
          e.attributes?.active_queue !== undefined
      ),
      state: e.state
    }));
  return {
    mode: conn.mode,
    musicAssistantDomain: ma.domain,
    configEntryId: ma.configEntryId,
    maEntityIds: ma.maEntityIds || [],
    speakers
  };
}

export async function getMusicAssistantPlaylists(haConfig) {
  const conn = resolveHaConnection(haConfig);
  if (conn.mode === 'demo') return [];
  const ma = await detectMusicAssistant(conn);
  if (!ma.domain) return [];
  const payload = {
    media_type: 'playlist',
    limit: 15
  };
  if (ma.configEntryId) {
    payload.config_entry_id = ma.configEntryId;
  }
  try {
    const resp = await haFetch(conn, `/api/services/${ma.domain}/get_library?return_response=true`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const sr = resp?.service_response || resp || {};
    const list = Array.isArray(sr.items) ? sr.items : Array.isArray(sr) ? sr : [];
    return list
      .filter((item) => item && (item.uri || item.name))
      .map((item) => ({
        id: `ma-${String(item.item_id || item.uri || item.name)}`,
        label: String(item.name || 'Playlist'),
        query: String(item.uri || item.name),
        mediaType: 'playlist',
        radio: false
      }));
  } catch {
    return [];
  }
}

function extractYouTubeVideoId(input = '') {
  const m = String(input).match(
    /(?:youtube\.com\/watch\?v=|music\.youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/i
  );
  return m ? m[1] : '';
}

function findMatchingMusicAssistantPlayer(states, selectedEntityId) {
  const selected = states.find((s) => s.entity_id === selectedEntityId);
  if (!selected) return selectedEntityId;
  if (selected.attributes?.mass_player_type || selected.attributes?.active_queue !== undefined) {
    return selectedEntityId;
  }
  const targetName = String(selected.attributes?.friendly_name || '').trim().toLowerCase();
  const maMatch = states.find(
    (s) =>
      s.entity_id.startsWith('media_player.') &&
      (s.attributes?.mass_player_type || s.attributes?.active_queue !== undefined) &&
      (String(s.attributes?.friendly_name || '').trim().toLowerCase() === targetName ||
        s.entity_id.startsWith(`${selectedEntityId}_`))
  );
  return maMatch ? maMatch.entity_id : selectedEntityId;
}

export async function searchYouTubeMusic(haConfig, query) {
  const q = String(query || '').trim();
  if (!q) return { engine: 'none', results: [] };
  const conn = resolveHaConnection(haConfig);

  if (conn.mode === 'demo') {
    return {
      engine: 'demo',
      results: [
        {
          id: q,
          title: `${q} — Top Match`,
          subtitle: 'YouTube Music · Track',
          mediaType: 'track',
          uri: q,
          image: ''
        },
        {
          id: `${q}-playlist`,
          title: `${q} Mix`,
          subtitle: 'YouTube Music · Playlist',
          mediaType: 'playlist',
          uri: `${q} mix`,
          image: ''
        },
        {
          id: `${q}-artist`,
          title: q,
          subtitle: 'YouTube Music · Artist Radio',
          mediaType: 'artist',
          uri: q,
          image: ''
        }
      ]
    };
  }

  const ma = await detectMusicAssistant(conn);
  if (!ma.domain) {
    return {
      engine: 'direct',
      error:
        'אינטגרציית Music Assistant לא נמצאה ב-Home Assistant. הוסף ב-HA: Settings → Devices & Services → Add Integration → Music Assistant.',
      results: []
    };
  }

  const searchPayload = { name: q, limit: 8 };
  if (ma.configEntryId) {
    searchPayload.config_entry_id = ma.configEntryId;
  }

  try {
    const resp = await haFetch(conn, `/api/services/${ma.domain}/search?return_response=true`, {
      method: 'POST',
      body: JSON.stringify(searchPayload)
    });
    const sr = resp?.service_response || resp || {};
    const out = [];
    const pushItems = (list, mediaType, label) => {
      if (!Array.isArray(list)) return;
      for (const item of list.slice(0, 5)) {
        const uri = item.uri || item.item_id || item.name;
        if (!uri) continue;
        const artistName = Array.isArray(item.artists)
          ? item.artists.map((a) => a?.name || a).filter(Boolean).join(', ')
          : item.artist || '';
        out.push({
          id: String(uri),
          title: String(item.name || q),
          subtitle: [artistName, label].filter(Boolean).join(' · '),
          mediaType,
          uri: String(uri),
          image: String(item.image || item.metadata?.images?.[0]?.path || '')
        });
      }
    };
    pushItems(sr.tracks, 'track', 'שיר');
    pushItems(sr.playlists, 'playlist', 'פלייליסט');
    pushItems(sr.artists, 'artist', 'אמן');
    pushItems(sr.albums, 'album', 'אלבום');

    return { engine: ma.domain, results: out.slice(0, 12) };
  } catch (err) {
    return { engine: ma.domain, error: err.message, results: [] };
  }
}

export async function playYouTubeMusic(
  haConfig,
  { entityId, query, mediaType = '', radioMode = true, videoId = '' }
) {
  if (!entityId) throw new Error('יש לבחור רמקול Google לניגון');
  const mediaId = String(query || '').trim();
  if (!mediaId) throw new Error('יש להזין שם שיר, אמן, פלייליסט או קישור YouTube Music');

  const conn = resolveHaConnection(haConfig);
  if (conn.mode === 'demo') {
    const target = demoStates.find((e) => e.entity_id === entityId);
    if (target) {
      target.state = 'playing';
      target.attributes = {
        ...target.attributes,
        media_title: mediaId,
        media_artist: 'YouTube Music · Google Cast',
        app_name: 'YouTube Music'
      };
      target.last_changed = new Date().toISOString();
    }
    return { mode: 'demo', engine: 'demo', states: sanitizeHaStates(demoStates) };
  }

  const allStates = await haFetch(conn, '/api/states').catch(() => []);
  const ma = await detectMusicAssistant(conn);
  const resolvedVideoId = videoId || extractYouTubeVideoId(mediaId);
  const errors = [];
  let played = false;
  let engineUsed = '';

  // 1. Prefer Music Assistant (supports audio-only Google Home/Nest speakers + YTM search/URLs)
  if (ma.domain) {
    const maEntityId = findMatchingMusicAssistantPlayer(allStates, entityId);
    const maPayload = {
      entity_id: maEntityId,
      media_id: mediaId,
      enqueue: 'replace'
    };
    if (mediaType && ['track', 'playlist', 'artist', 'album', 'radio'].includes(mediaType)) {
      maPayload.media_type = mediaType;
    }
    if (radioMode && !mediaId.startsWith('http')) {
      maPayload.radio_mode = true;
    }

    try {
      await haFetch(conn, `/api/services/${ma.domain}/play_media`, {
        method: 'POST',
        body: JSON.stringify(maPayload)
      });
      played = true;
      engineUsed = ma.domain;
    } catch (err) {
      errors.push(`Music Assistant (${maEntityId}): ${err.message}`);
    }
  }

  // 2. If we have a YouTube videoId (from Google Account search or pasted URL), try HA Google Cast YouTube app
  if (!played && resolvedVideoId) {
    try {
      await haFetch(conn, '/api/services/media_player/play_media', {
        method: 'POST',
        body: JSON.stringify({
          entity_id: entityId,
          media_content_type: 'cast',
          media_content_id: JSON.stringify({
            app_name: 'youtube',
            media_id: resolvedVideoId
          })
        })
      });
      played = true;
      engineUsed = 'google_cast_youtube';
    } catch (err) {
      errors.push(`Google Cast YouTube: ${err.message}`);
    }
  }

  // 3. Direct URL fallback for audio streams
  if (!played && /^https?:\/\//i.test(mediaId)) {
    try {
      await haFetch(conn, '/api/services/media_player/play_media', {
        method: 'POST',
        body: JSON.stringify({
          entity_id: entityId,
          media_content_id: mediaId,
          media_content_type: 'music'
        })
      });
      played = true;
      engineUsed = 'media_player';
    } catch (err) {
      errors.push(`media_player: ${err.message}`);
    }
  }

  if (!played) {
    const hint = !ma.domain
      ? 'חבר חשבון Google בהגדרות (לחיפוש YouTube) או חבר את אינטגרציית Music Assistant ב-Home Assistant.'
      : 'ודא שבחרת רמקול של Music Assistant ושה-YouTube Music provider מחובר בתוך Music Assistant.';
    throw new Error(`${errors.join(' | ') || 'לא ניתן לנגן ברמקול'}. ${hint}`);
  }

  const states = await haFetch(conn, '/api/states');
  return { mode: conn.mode, engine: engineUsed, states: sanitizeHaStates(states) };
}

export async function proxyHaMediaImage(haConfig, rawPath) {
  const pathStr = String(rawPath || '').trim();
  if (!pathStr) throw new Error('Missing image path');
  // Allow only HA proxy paths or safe https image URLs (e.g. lh3.googleusercontent.com / i.ytimg.com)
  if (/^https?:\/\//i.test(pathStr)) {
    const resp = await fetch(pathStr);
    if (!resp.ok) throw new Error(`Image HTTP ${resp.status}`);
    return {
      contentType: resp.headers.get('content-type') || 'image/jpeg',
      buffer: Buffer.from(await resp.arrayBuffer())
    };
  }
  if (!pathStr.startsWith('/api/')) {
    throw new Error('Unsupported proxy path');
  }
  const conn = resolveHaConnection(haConfig);
  if (conn.mode === 'demo' || !conn.url || !conn.token) {
    throw new Error('No live HA connection');
  }
  const resp = await fetch(`${normalizeHaUrl(conn.url)}${pathStr}`, {
    headers: { Authorization: `Bearer ${conn.token}` }
  });
  if (!resp.ok) throw new Error(`HA Image HTTP ${resp.status}`);
  return {
    contentType: resp.headers.get('content-type') || 'image/jpeg',
    buffer: Buffer.from(await resp.arrayBuffer())
  };
}

export async function getHaCalendarEvents(haConfig, startIso, endIso) {
  const conn = resolveHaConnection(haConfig);
  if (conn.mode === 'demo') {
    return { mode: 'demo', events: [] };
  }
  let entities =
    Array.isArray(haConfig?.calendarEntities) && haConfig.calendarEntities.length > 0
      ? haConfig.calendarEntities
      : [];

  if (entities.length === 0) {
    const list = await haFetch(conn, '/api/calendars').catch(() => []);
    entities = Array.isArray(list) ? list.map((c) => c.entity_id).filter(Boolean) : [];
  }

  const allEvents = [];
  for (const entityId of entities.slice(0, 6)) {
    try {
      const url = `/api/calendars/${encodeURIComponent(entityId)}?start=${encodeURIComponent(
        startIso
      )}&end=${encodeURIComponent(endIso)}`;
      const events = await haFetch(conn, url);
      if (Array.isArray(events)) {
        for (const ev of events) {
          allEvents.push({
            id: `${entityId}-${ev.start?.dateTime || ev.start?.date || ''}-${ev.summary || ''}`,
            title: ev.summary || 'Event',
            start: ev.start?.dateTime || ev.start?.date || '',
            end: ev.end?.dateTime || ev.end?.date || '',
            description: ev.description || '',
            location: ev.location || '',
            calendar: entityId.replace(/^calendar\./, '')
          });
        }
      }
    } catch {
      // Skip inaccessible calendars
    }
  }
  return { mode: conn.mode, events: allEvents };
}

function applyDemoService(domain, service, payload) {
  const now = new Date().toISOString();
  const entityId = payload?.entity_id;

  if (domain === 'scene' && service === 'turn_on') {
    if (entityId === 'scene.cooking_mode') {
      setDemoEntity('light.kitchen_main', 'on', { brightness: 255 });
      setDemoEntity('light.kitchen_island', 'on', { brightness: 255 });
    } else if (entityId === 'scene.movie_night') {
      setDemoEntity('light.kitchen_main', 'off', { brightness: 0 });
      setDemoEntity('light.kitchen_island', 'off', { brightness: 0 });
      setDemoEntity('light.living_room', 'on', { brightness: 50 });
      setDemoEntity('cover.living_room_shutter', 'closed', { current_position: 0 });
    } else if (entityId === 'scene.good_night') {
      demoStates.forEach((e) => {
        if (e.entity_id.startsWith('light.')) {
          e.state = 'off';
          e.attributes.brightness = 0;
          e.last_changed = now;
        }
      });
      setDemoEntity('climate.living_room_ac', 'off', {});
      setDemoEntity('switch.espresso_machine', 'off', {});
    }
    return;
  }

  const target = demoStates.find((e) => e.entity_id === entityId);
  if (!target) return;

  if (domain === 'light') {
    if (service === 'toggle') {
      target.state = target.state === 'on' ? 'off' : 'on';
      if (target.state === 'on' && (!target.attributes.brightness || target.attributes.brightness === 0)) {
        target.attributes.brightness = 200;
      }
    } else if (service === 'turn_on') {
      target.state = 'on';
      if (typeof payload.brightness === 'number') {
        target.attributes.brightness = payload.brightness;
      } else if (typeof payload.brightness_pct === 'number') {
        target.attributes.brightness = Math.round((payload.brightness_pct / 100) * 255);
      } else if (!target.attributes.brightness) {
        target.attributes.brightness = 200;
      }
    } else if (service === 'turn_off') {
      target.state = 'off';
    }
  } else if (domain === 'switch') {
    if (service === 'toggle') {
      target.state = target.state === 'on' ? 'off' : 'on';
    } else if (service === 'turn_on') {
      target.state = 'on';
    } else if (service === 'turn_off') {
      target.state = 'off';
    }
  } else if (domain === 'climate') {
    if (service === 'set_temperature' && typeof payload.temperature === 'number') {
      target.attributes.temperature = payload.temperature;
      if (target.state === 'off') target.state = 'cool';
    } else if (service === 'set_hvac_mode' && payload.hvac_mode) {
      target.state = payload.hvac_mode;
    } else if (service === 'turn_off') {
      target.state = 'off';
    }
  } else if (domain === 'media_player') {
    if (service === 'media_play_pause') {
      target.state = target.state === 'playing' ? 'paused' : 'playing';
    } else if (service === 'media_play') {
      target.state = 'playing';
    } else if (service === 'media_pause') {
      target.state = 'paused';
    } else if (service === 'media_stop' || service === 'turn_off') {
      target.state = 'idle';
    } else if (service === 'media_next_track') {
      target.state = 'playing';
      target.attributes.media_title = 'עטור מצחך';
      target.attributes.media_artist = 'אריק איינשטיין · YouTube Music';
    } else if (service === 'media_previous_track') {
      target.state = 'playing';
      target.attributes.media_title = 'שיר של יום חולין';
      target.attributes.media_artist = 'אילנית · YouTube Music';
    } else if (service === 'volume_set' && typeof payload.volume_level === 'number') {
      target.attributes.volume_level = Math.max(0, Math.min(1, payload.volume_level));
      target.attributes.is_volume_muted = false;
    } else if (service === 'volume_mute' && typeof payload.is_volume_muted === 'boolean') {
      target.attributes.is_volume_muted = payload.is_volume_muted;
    }
  } else if (domain === 'cover') {
    if (service === 'open_cover') {
      target.state = 'open';
      target.attributes.current_position = 100;
    } else if (service === 'close_cover') {
      target.state = 'closed';
      target.attributes.current_position = 0;
    } else if (service === 'stop_cover') {
      target.state = target.attributes.current_position > 0 ? 'open' : 'closed';
    }
  }

  target.last_changed = now;
}

function setDemoEntity(entityId, state, attrPatch) {
  const target = demoStates.find((e) => e.entity_id === entityId);
  if (!target) return;
  target.state = state;
  target.attributes = { ...target.attributes, ...attrPatch };
  target.last_changed = new Date().toISOString();
}

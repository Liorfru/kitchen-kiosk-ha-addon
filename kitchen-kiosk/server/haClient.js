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

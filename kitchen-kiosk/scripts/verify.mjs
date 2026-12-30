import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { parseInstagramUrl, parseRecipeText } from '../server/recipeParser.js';
import { isSensitiveFinancialEntity } from '../server/haClient.js';
import { decodeRecipeFromFirestore, encodeRecipeToFirestore } from '../server/recipeSync.js';

// Test Firestore recipe encoder/decoder round-trip (isolated groups/{groupCode}/recipes)
const sampleRecipe = {
  id: 'rec-test-1',
  title: 'מרק עדשים ירוקות ובורגול',
  sourceType: 'instagram',
  sourceUrl: 'https://www.instagram.com/reel/DhSyjWFo3aS/',
  embedUrl: 'https://www.instagram.com/reel/DhSyjWFo3aS/embed/captioned/',
  instagramShortcode: 'DhSyjWFo3aS',
  author: '@elitaofek11',
  imageUrl: '',
  tags: ['אינסטגרם', 'ארוחת ערב'],
  favorite: true,
  servings: 6,
  prepMinutes: 10,
  cookMinutes: 50,
  ingredients: ['כוס וחצי עדשים ירוקות', '70 גרם רסק עגבניות'],
  steps: ['משרים שעה', 'מבשלים 30 דקות'],
  notes: 'טעים מאוד',
  createdAt: 1700000000000,
  updatedAt: 1700000005000
};
const encodedRec = encodeRecipeToFirestore(sampleRecipe);
const decodedRec = decodeRecipeFromFirestore({ name: 'projects/p/databases/(default)/documents/groups/SHOP-1/recipes/rec-test-1', fields: encodedRec.fields });
assert.deepEqual(decodedRec, sampleRecipe, 'Firestore recipe encode/decode must round-trip cleanly');

// 0. Verify wallet / bank / monetary balance sensors are strictly blocked from kiosk
assert.equal(
  isSensitiveFinancialEntity({
    entity_id: 'sensor.ilbank_balance',
    state: '12345',
    attributes: { friendly_name: 'יתרת חשבון', unit_of_measurement: '₪' }
  }),
  true
);
assert.equal(
  isSensitiveFinancialEntity({
    entity_id: 'sensor.my_wallet',
    state: '500',
    attributes: { device_class: 'monetary' }
  }),
  true
);
assert.equal(
  isSensitiveFinancialEntity({
    entity_id: 'sensor.kitchen_temperature',
    state: '23.4',
    attributes: { friendly_name: 'טמפ׳ מטבח', unit_of_measurement: '°C' }
  }),
  false
);

// 1. Test Instagram Reel URL parser on user's actual example link
const ig = parseInstagramUrl(
  'https://www.instagram.com/reel/DhSyjWFo3aS/?bqrl=MXZxMzA2c2k2ODg1Yw%3D%3D'
);
assert.ok(ig, 'Should recognize Instagram Reel URL');
assert.equal(ig.shortcode, 'DhSyjWFo3aS');
assert.equal(ig.embedUrl, 'https://www.instagram.com/reel/DhSyjWFo3aS/embed/captioned/');

// 2. Test Hebrew Instagram caption parsing
const sampleCaption = `פסטה לימון ושום מושלמת 🍋
מצרכים:
• 400 גרם פסטה
• 3 כפות שמן זית
• 4 שיני שום
אופן ההכנה:
1. מבשלים את הפסטה 10 דקות במים רותחים.
2. מטגנים שום בשמן זית 2 דקות ומערבבים עם מיץ לימון.
#מתכון #פסטה #אינסטגרם`;

const parsed = parseRecipeText(sampleCaption);
assert.equal(parsed.title, 'פסטה לימון ושום מושלמת 🍋');
assert.equal(parsed.ingredients.length, 3);
assert.equal(parsed.steps.length, 2);
assert.equal(parsed.cookMinutes, 12);

// 3. Test built index.html uses relative `./assets/` paths for Home Assistant Ingress
const builtIndex = fs.readFileSync(path.resolve('dist/index.html'), 'utf8');
assert.ok(
  builtIndex.includes('./assets/'),
  'Built index.html must use relative ./assets/ paths for HA Ingress compatibility'
);

// 4. Test HA Add-on options.json loading + Supervisor detection
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kiosk-verify-'));
const optionsPath = path.join(tmpDir, 'options.json');
fs.writeFileSync(
  optionsPath,
  JSON.stringify({
    shopping_group_code: 'SHOP-9999',
    firebase_project_id: 'shopping-list-app-352d0',
    weather_city: 'Haifa',
    weather_lat: 32.794,
    weather_lon: 34.9896,
    screensaver_idle_minutes: 8
  })
);

const PORT = 3099;
const proc = spawn('node', ['server/index.js'], {
  env: {
    ...process.env,
    PORT: String(PORT),
    DATA_DIR: tmpDir,
    HA_OPTIONS_PATH: optionsPath,
    SUPERVISOR_TOKEN: 'test-supervisor-token'
  },
  stdio: ['ignore', 'pipe', 'pipe']
});

async function waitForServer() {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Server did not start in time');
}

try {
  await waitForServer();

  // Check HA Add-on detection
  const health = await (await fetch(`http://127.0.0.1:${PORT}/api/health`)).json();
  assert.equal(health.isAddon, true, 'Should detect SUPERVISOR_TOKEN add-on mode');
  assert.ok(health.directUrl.includes(`:${PORT}`));

  // Check HA options.json merged cleanly into settings
  const settings = await (await fetch(`http://127.0.0.1:${PORT}/api/settings`)).json();
  assert.equal(settings.firebase.groupCode, 'SHOP-9999');
  assert.equal(settings.firebase.projectId, 'shopping-list-app-352d0');
  assert.equal(settings.weather.city, 'Haifa');
  assert.equal(settings.screensaver.idleMinutes, 8);
  assert.equal(settings.ha.useDemo, false, 'Addon mode should default to live Supervisor HA');

  // Check SPA & phone /quick-add
  const homeResp = await fetch(`http://127.0.0.1:${PORT}/`);
  assert.equal(homeResp.status, 200);
  const qaResp = await fetch(`http://127.0.0.1:${PORT}/quick-add`);
  assert.equal(qaResp.status, 200);

  // Check QR endpoint under Ingress headers points to direct port 3080/3099
  const qr = await (
    await fetch(`http://127.0.0.1:${PORT}/api/quick-add-qr`, {
      headers: { 'x-ingress-path': '/api/hassio_ingress/abc123', 'x-forwarded-host': 'homeassistant.local:8123' }
    })
  ).json();
  assert.equal(qr.url, `http://homeassistant.local:${PORT}/quick-add`);
  assert.ok(qr.qrDataUrl.startsWith('data:image/png;base64,'));

  // Check Hebrew & English weather city search
  const heCity = await (
    await fetch(`http://127.0.0.1:${PORT}/api/weather/search?q=${encodeURIComponent('חיפה')}`)
  ).json();
  assert.ok(heCity.results.length > 0, 'Should find Hebrew city חיפה');
  const enCity = await (
    await fetch(`http://127.0.0.1:${PORT}/api/weather/search?q=${encodeURIComponent('Ra\'anana')}`)
  ).json();
  assert.ok(enCity.results.length > 0, 'Should find English city Ra\'anana');

  // Check automatic Instagram Reel caption extraction via /api/recipes/extract
  const igExtract = await (
    await fetch(`http://127.0.0.1:${PORT}/api/recipes/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://www.instagram.com/reel/DhSyjWFo3aS/?bqrl=MXZxMzA2c2k2ODg1Yw%3D%3D'
      })
    })
  ).json();
  assert.equal(igExtract.extracted.title, 'מרק עדשים ירוקות ובורגול');
  assert.equal(igExtract.extracted.author, '@elitaofek11');
  assert.equal(igExtract.extracted.ingredients.length, 12);
  assert.equal(igExtract.extracted.steps.length, 8);
  assert.equal(igExtract.extracted.cookMinutes, 50);

  // Check YouTube Music presets & Google Auth status endpoints
  const presetsRes = await (await fetch(`http://127.0.0.1:${PORT}/api/music/presets`)).json();
  assert.ok(Array.isArray(presetsRes.presets) && presetsRes.presets.length >= 4);

  const googleStatus = await (await fetch(`http://127.0.0.1:${PORT}/api/google/status`)).json();
  assert.equal(googleStatus.connected, false);
  assert.ok(googleStatus.redirectUri.endsWith('/api/google/oauth/callback'));

  // Check dynamic layout widget persistence
  assert.ok(Array.isArray(settings.layout?.widgets) && settings.layout.widgets.length === 5);

  console.log('ALL HOME ASSISTANT ADD-ON VERIFICATION CHECKS PASSED!');
} finally {
  proc.kill('SIGTERM');
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

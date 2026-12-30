import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const HA_OPTIONS_PATH = process.env.HA_OPTIONS_PATH || '/data/options.json';

export function isSupervisorAddon() {
  return Boolean(process.env.SUPERVISOR_TOKEN);
}

function loadHaAddonOptions() {
  try {
    if (fs.existsSync(HA_OPTIONS_PATH)) {
      return JSON.parse(fs.readFileSync(HA_OPTIONS_PATH, 'utf8'));
    }
  } catch (err) {
    console.warn('[store] Could not parse HA options.json:', err.message);
  }
  return null;
}

function createDefaultStore() {
  const now = Date.now();
  const inAddon = isSupervisorAddon();
  return {
    settings: {
      kiosk: {
        homeName: 'הבית שלנו · Our Home',
        clock24h: true,
        metricUnits: true,
        language: 'mixed'
      },
      ha: {
        url: '',
        token: '',
        // Auto-connect via Supervisor when running as a Home Assistant Add-on
        useDemo: !inAddon,
        selectedEntities: [],
        calendarEntities: []
      },
      firebase: {
        // Compatible with Liorfru/shopping-list-android Firestore schema
        // Configure in Home Assistant Add-on Configuration or in-app Settings
        projectId: '',
        appId: '',
        apiKey: '',
        groupCode: ''
      },
      weather: {
        city: 'Tel Aviv',
        lat: 32.0853,
        lon: 34.7818
      },
      screensaver: {
        enabled: true,
        idleMinutes: 5,
        dimLevel: 0.92
      },
      music: {
        defaultSpeaker: ''
      },
      layout: {
        widgets: [
          { id: 'music', colSpan: 10, rowSpan: 4, visible: true },
          { id: 'shopping', colSpan: 14, rowSpan: 6, visible: true },
          { id: 'recipes', colSpan: 10, rowSpan: 6, visible: true },
          { id: 'calendar', colSpan: 8, rowSpan: 6, visible: true },
          { id: 'climate', colSpan: 6, rowSpan: 4, visible: true }
        ]
      }
    },
    googleAuth: {
      clientId: '',
      clientSecret: '',
      accessToken: '',
      refreshToken: '',
      expiresAt: 0,
      email: '',
      name: '',
      picture: ''
    },
    musicPresets: [
      {
        id: 'ytm-1',
        label: 'פופ ישראלי 🇮🇱',
        query: 'Israeli Pop',
        mediaType: 'playlist',
        radio: true
      },
      {
        id: 'ytm-2',
        label: 'בישול בכיף 🍳',
        query: 'Chill Cooking Jazz',
        mediaType: 'playlist',
        radio: true
      },
      {
        id: 'ytm-3',
        label: 'עברי שקט ☕',
        query: 'מוזיקה ישראלית שקטה',
        mediaType: 'playlist',
        radio: true
      },
      {
        id: 'ytm-4',
        label: 'להיטים 🔥',
        query: 'Today Top Hits',
        mediaType: 'playlist',
        radio: true
      }
    ],
    recipes: [
      {
        id: 'recipe-ig-sample-1',
        title: 'Instagram Reel Recipe',
        sourceType: 'instagram',
        sourceUrl: 'https://www.instagram.com/reel/DhSyjWFo3aS/?bqrl=MXZxMzA2c2k2ODg1Yw%3D%3D',
        embedUrl: 'https://www.instagram.com/reel/DhSyjWFo3aS/embed/captioned/',
        instagramShortcode: 'DhSyjWFo3aS',
        author: 'Instagram Reel',
        imageUrl: '',
        tags: ['אינסטגרם', 'ארוחת ערב'],
        favorite: true,
        servings: 4,
        prepMinutes: 15,
        cookMinutes: 25,
        ingredients: [
          'הדביקו כאן את המצרכים מהכיתוב של ה-Reel (לחצו על "עריכה / הדבקת כיתוב")'
        ],
        steps: [
          'צפו ב-Reel ישירות כאן בצד שמאל תוך כדי בישול.',
          'אפשר להדביק את טקסט הכיתוב מהאינסטגרם בלחיצה על "עריכה" — המערכת תפרק אוטומטית מצרכים, שלבים וטיימרים.'
        ],
        notes: 'נשמר מדוגמת ה-Reel שלך. אפשר לצפות בו ישירות או להדביק את הכיתוב כדי לשלוח מצרכים ישר לרשימת הקניות!',
        createdAt: now - 3600_000,
        updatedAt: now - 3600_000
      },
      {
        id: 'recipe-pasta-creamy',
        title: 'פסטה שמנת פטריות מוקרמת',
        sourceType: 'manual',
        sourceUrl: '',
        embedUrl: '',
        instagramShortcode: '',
        author: 'מטבח הבית',
        imageUrl: '',
        tags: ['ארוחת ערב', 'מהיר'],
        favorite: true,
        servings: 4,
        prepMinutes: 10,
        cookMinutes: 20,
        ingredients: [
          '500 גרם פסטה פנה או פטוצ׳יני',
          '250 גרם פטריות שמפיניון פרוסות',
          '250 מ"ל שמנת מתוקה לבישול',
          '30 גרם חמאה',
          '2 כפות שמן זית',
          '3 שיני שום כתושות',
          '1 כפית מלח',
          '0.5 כפית פלפל שחור גרוס',
          '60 גרם פרמזן מגורד'
        ],
        steps: [
          'מרתיחים סיר גדול עם מים ומלח ומבשלים את הפסטה 10 דקות עד למצב אל-דנטה. שומרים חצי כוס ממי הבישול.',
          'במחבת רחבה ממיסים חמאה עם שמן זית ומקפיצים את הפטריות 6 דקות עד להשחמה יפה.',
          'מוסיפים את השום הכתוש ומטגנים 1 דקה עד שעולה ריח.',
          'יוצקים את השמנת המתוקה, מוסיפים מלח, פלפל ופרמזן ומבשלים על אש נמוכה 5 דקות להסמכה.',
          'מעבירים את הפסטה לרוטב עם מעט ממי הבישול, מערבבים היטב 2 דקות ומגישים חם.'
        ],
        notes: 'אפשר להוסיף קמצוץ אגוז מוסקט מגורד לרוטב.',
        createdAt: now - 7200_000,
        updatedAt: now - 7200_000
      },
      {
        id: 'recipe-choco-cake',
        title: 'עוגת שוקולד בחושה עסיסית',
        sourceType: 'manual',
        sourceUrl: '',
        embedUrl: '',
        instagramShortcode: '',
        author: 'מטבח הבית',
        imageUrl: '',
        tags: ['קינוחים', 'מאפים'],
        favorite: false,
        servings: 10,
        prepMinutes: 10,
        cookMinutes: 35,
        ingredients: [
          '200 גרם קמח תופח',
          '200 גרם סוכר',
          '60 גרם אבקת קקאו איכותית',
          '3 ביצים L',
          '180 מ"ל שמן קנולה',
          '240 מ"ל מים רותחים',
          '1 כפית תמצית וניל',
          '100 גרם שוקולד מריר לציפוי',
          '120 מ"ל שמנת מתוקה לציפוי'
        ],
        steps: [
          'מחממים תנור ל-180 מעלות ומשמנים תבנית עגולה בקוטר 24 ס"מ.',
          'מערבבים בקערה קמח, סוכר וקקאו. מוסיפים ביצים, שמן ווניל וטורפים לאיחוד.',
          'מוסיפים את המים הרותחים בהדרגה ומערבבים לבלילה חלקה ודלילה יחסית.',
          'אופים 35 דקות עד שקיסם יוצא עם פירורים לחים.',
          'ממיסים שוקולד מריר עם שמנת מתוקה 2 דקות, מערבבים לגנאש מבריק ויוצקים על העוגה החמה.'
        ],
        notes: 'טעימה במיוחד גם יום אחרי.',
        createdAt: now - 10800_000,
        updatedAt: now - 10800_000
      }
    ],
    familyNotes: [
      {
        id: 'note-1',
        text: 'להוציא עוף להפשרה בבוקר לפני העבודה',
        color: 'amber',
        pinned: true,
        createdAt: now - 5000_000
      },
      {
        id: 'note-2',
        text: 'חוג שחייה ביום רביעי בשעה 17:00',
        color: 'teal',
        pinned: false,
        createdAt: now - 2000_000
      }
    ],
    localEvents: [
      {
        id: 'evt-1',
        title: 'ארוחת ערב משפחתית',
        date: new Date().toISOString().slice(0, 10),
        startTime: '19:30',
        endTime: '21:00',
        calendar: 'משפחה'
      },
      {
        id: 'evt-2',
        title: 'קניות שבועיות לסופר',
        date: new Date(Date.now() + 86400_000).toISOString().slice(0, 10),
        startTime: '18:00',
        endTime: '19:15',
        calendar: 'בית'
      }
    ],
    localShopping: {
      items: [
        {
          id: crypto.randomUUID(),
          groupCode: 'LOCAL',
          name: 'חלב 3%',
          quantity: '2 קרטונים',
          category: 'מוצרי חלב וביצים',
          note: '',
          status: 'ACTIVE',
          sortOrder: 0,
          headerId: 'hdr-super',
          createdAt: now - 3600_000,
          statusChangedAt: now - 3600_000,
          updatedAt: now - 3600_000
        },
        {
          id: crypto.randomUUID(),
          groupCode: 'LOCAL',
          name: 'עגבניות שרי',
          quantity: '1 ק"ג',
          category: 'ירקות ופירות',
          note: '',
          status: 'ACTIVE',
          sortOrder: 0,
          headerId: 'hdr-veggies',
          createdAt: now - 3500_000,
          statusChangedAt: now - 3500_000,
          updatedAt: now - 3500_000
        }
      ],
      headers: [
        {
          id: 'hdr-veggies',
          groupCode: 'LOCAL',
          name: 'ירקן',
          sortOrder: 0,
          createdAt: now - 4000_000,
          updatedAt: now - 4000_000
        },
        {
          id: 'hdr-super',
          groupCode: 'LOCAL',
          name: 'סופר',
          sortOrder: 1000,
          createdAt: now - 4000_000,
          updatedAt: now - 4000_000
        }
      ],
      catalog: [
        {
          groupCode: 'LOCAL',
          normalizedName: 'חלב 3%',
          displayName: 'חלב 3%',
          defaultQuantity: '2 קרטונים',
          category: 'מוצרי חלב וביצים',
          defaultHeaderId: 'hdr-super',
          preferredOrder: 0,
          usageCount: 12,
          lastUsedAt: now
        },
        {
          groupCode: 'LOCAL',
          normalizedName: 'ביצים l',
          displayName: 'ביצים L',
          defaultQuantity: 'תבנית 12',
          category: 'מוצרי חלב וביצים',
          defaultHeaderId: 'hdr-super',
          preferredOrder: 1000,
          usageCount: 9,
          lastUsedAt: now - 86400_000
        }
      ]
    }
  };
}

function applyHaAddonOptions(store) {
  const opts = loadHaAddonOptions();
  if (!opts) return store;

  // Only re-apply HA Add-on options.json when it actually changed since last boot,
  // so in-app Settings edits (e.g. changing weather city or group code) are never overwritten on restart.
  const optsHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(opts))
    .digest('hex');

  if (store._lastAddonOptionsHash === optsHash) {
    return store;
  }

  if (typeof opts.shopping_group_code === 'string' && opts.shopping_group_code.trim()) {
    store.settings.firebase.groupCode = opts.shopping_group_code.trim().toUpperCase();
  }
  if (typeof opts.firebase_project_id === 'string' && opts.firebase_project_id.trim()) {
    store.settings.firebase.projectId = opts.firebase_project_id.trim();
  }
  if (typeof opts.firebase_api_key === 'string' && opts.firebase_api_key.trim()) {
    store.settings.firebase.apiKey = opts.firebase_api_key.trim();
  }
  if (typeof opts.weather_city === 'string' && opts.weather_city.trim()) {
    store.settings.weather.city = opts.weather_city.trim();
  }
  if (typeof opts.weather_lat === 'number' && isFinite(opts.weather_lat)) {
    store.settings.weather.lat = opts.weather_lat;
  }
  if (typeof opts.weather_lon === 'number' && isFinite(opts.weather_lon)) {
    store.settings.weather.lon = opts.weather_lon;
  }
  if (typeof opts.screensaver_idle_minutes === 'number' && opts.screensaver_idle_minutes >= 1) {
    store.settings.screensaver.idleMinutes = opts.screensaver_idle_minutes;
  }
  store._lastAddonOptionsHash = optsHash;
  return store;
}

let cache = null;

export function loadStore() {
  if (cache) return cache;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      const defaults = createDefaultStore();
      cache = applyHaAddonOptions({
        ...defaults,
        ...parsed,
        settings: {
          ...defaults.settings,
          ...(parsed.settings || {}),
          kiosk: { ...defaults.settings.kiosk, ...(parsed.settings?.kiosk || {}) },
          ha: { ...defaults.settings.ha, ...(parsed.settings?.ha || {}) },
          firebase: { ...defaults.settings.firebase, ...(parsed.settings?.firebase || {}) },
          weather: { ...defaults.settings.weather, ...(parsed.settings?.weather || {}) },
          screensaver: { ...defaults.settings.screensaver, ...(parsed.settings?.screensaver || {}) },
          music: { ...defaults.settings.music, ...(parsed.settings?.music || {}) },
          layout: {
            widgets:
              Array.isArray(parsed.settings?.layout?.widgets) &&
              parsed.settings.layout.widgets.length > 0
                ? parsed.settings.layout.widgets
                : defaults.settings.layout.widgets
          }
        },
        googleAuth: { ...defaults.googleAuth, ...(parsed.googleAuth || {}) },
        musicPresets: Array.isArray(parsed.musicPresets)
          ? parsed.musicPresets
          : defaults.musicPresets
      });
      return cache;
    }
  } catch (err) {
    console.error('[store] Failed to load store.json, recreating defaults:', err.message);
  }
  cache = applyHaAddonOptions(createDefaultStore());
  saveStore(cache);
  return cache;
}

export function saveStore(nextStore) {
  cache = nextStore;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cache, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
  return cache;
}

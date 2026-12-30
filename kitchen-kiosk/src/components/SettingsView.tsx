import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  ExternalLink,
  Home,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  Music,
  Save,
  Search,
  Smartphone,
  Speaker,
  Tablet,
  XCircle
} from 'lucide-react';
import type { DashboardSettings, GoogleAccountState, HaEntity, MusicStatus } from '../types';
import { api } from '../lib/api';
import { normalizeGroupCode } from '../lib/shoppingLogic';
import type { SyncMode } from '../lib/useShoppingList';
import { EntityPicker } from './EntityPicker';

interface SettingsViewProps {
  settings: DashboardSettings;
  haEntities: HaEntity[];
  googleAccount: GoogleAccountState | null;
  onGoogleAccountChanged: (next: GoogleAccountState) => void;
  shoppingSyncMode: SyncMode;
  shoppingSyncError: string;
  shoppingActiveCount: number;
  onSaved: (next: DashboardSettings) => void;
}

const QUICK_CITIES = [
  { name: 'תל אביב', lat: 32.0853, lon: 34.7818 },
  { name: 'ירושלים', lat: 31.7683, lon: 35.2137 },
  { name: 'חיפה', lat: 32.794, lon: 34.9896 },
  { name: 'ראשון לציון', lat: 31.973, lon: 34.7925 },
  { name: 'באר שבע', lat: 31.253, lon: 34.7915 },
  { name: 'אילת', lat: 29.5577, lon: 34.9519 }
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  haEntities,
  googleAccount,
  onGoogleAccountChanged,
  shoppingSyncMode,
  shoppingSyncError,
  shoppingActiveCount,
  onSaved
}) => {
  const [form, setForm] = useState<DashboardSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveErr, setSaveErr] = useState('');

  // HA test state & runtime add-on detection
  const [isAddon, setIsAddon] = useState(false);
  const [directUrl, setDirectUrl] = useState('');
  const [haTesting, setHaTesting] = useState(false);
  const [haTestResult, setHaTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Shopping Firestore live test state
  const [fbTesting, setFbTesting] = useState(false);
  const [fbTestResult, setFbTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Google Account / YouTube Music Auth state
  const [gClientId, setGClientId] = useState(googleAccount?.clientId || '');
  const [gClientSecret, setGClientSecret] = useState('');
  const [gRedirectUri, setGRedirectUri] = useState(googleAccount?.redirectUri || '');
  const [gBusy, setGBusy] = useState(false);
  const [gMsg, setGMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [deviceFlow, setDeviceFlow] = useState<{
    deviceCode: string;
    userCode: string;
    verificationUrl: string;
  } | null>(null);
  const [musicStatus, setMusicStatus] = useState<MusicStatus | null>(null);

  useEffect(() => {
    api
      .getGoogleStatus()
      .then((st) => {
        setGClientId(st.clientId || '');
        setGRedirectUri(st.redirectUri || '');
        onGoogleAccountChanged(st);
      })
      .catch(() => {});
    api
      .getMusicStatus()
      .then(setMusicStatus)
      .catch(() => {});
  }, []);

  // Poll Google Device Code flow while active
  useEffect(() => {
    if (!deviceFlow) return;
    const timer = setInterval(async () => {
      try {
        const res = await api.pollGoogleDeviceFlow(deviceFlow.deviceCode);
        if (res.status === 'connected' && res.account) {
          onGoogleAccountChanged(res.account);
          setDeviceFlow(null);
          setGMsg({ ok: true, text: `✓ התחברת לחשבון Google (${res.account.email})!` });
        }
      } catch (err: any) {
        setDeviceFlow(null);
        setGMsg({ ok: false, text: err.message || 'Device login expired' });
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [deviceFlow, onGoogleAccountChanged]);

  const handleSaveGoogleCreds = async () => {
    setGBusy(true);
    setGMsg(null);
    try {
      const updated = await api.saveGoogleCredentials(gClientId, gClientSecret);
      onGoogleAccountChanged(updated);
      setGRedirectUri(updated.redirectUri || gRedirectUri);
      setGClientSecret('');
      setGMsg({ ok: true, text: '✓ פרטי Google OAuth נשמרו! לחץ עכשיו על התחברות.' });
    } catch (err: any) {
      setGMsg({ ok: false, text: err.message });
    } finally {
      setGBusy(false);
    }
  };

  const handleStartGoogleWebLogin = async () => {
    setGBusy(true);
    setGMsg(null);
    try {
      if (gClientId.trim()) {
        await api.saveGoogleCredentials(gClientId, gClientSecret);
      }
      const { authUrl } = await api.startGoogleOAuth();
      window.open(authUrl, '_blank', 'noopener,noreferrer');
      setGMsg({
        ok: true,
        text: 'נפתח חלון התחברות ל-Google. לאחר האישור המסך יתעדכן אוטומטית.'
      });
    } catch (err: any) {
      setGMsg({ ok: false, text: err.message });
    } finally {
      setGBusy(false);
    }
  };

  const handleStartGoogleDeviceLogin = async () => {
    setGBusy(true);
    setGMsg(null);
    try {
      if (gClientId.trim()) {
        await api.saveGoogleCredentials(gClientId, gClientSecret);
      }
      const flow = await api.startGoogleDeviceFlow();
      setDeviceFlow({
        deviceCode: flow.deviceCode,
        userCode: flow.userCode,
        verificationUrl: flow.verificationUrl
      });
    } catch (err: any) {
      setGMsg({ ok: false, text: err.message });
    } finally {
      setGBusy(false);
    }
  };

  const handleGoogleLogout = async () => {
    const updated = await api.logoutGoogle();
    onGoogleAccountChanged(updated);
    setGMsg({ ok: true, text: 'התנתקת מחשבון Google.' });
  };

  // Weather city search
  const [cityQuery, setCityQuery] = useState(settings.weather.city || '');
  const [citySearching, setCitySearching] = useState(false);
  const [cityError, setCityError] = useState('');
  const [citySearchedOnce, setCitySearchedOnce] = useState(false);
  const [cityResults, setCityResults] = useState<
    Array<{ name: string; country: string; admin1: string; lat: number; lon: number }>
  >([]);

  useEffect(() => {
    api
      .getHealth()
      .then((h) => {
        setIsAddon(Boolean(h.isAddon));
        setDirectUrl(h.directUrl || '');
      })
      .catch(() => {});
  }, []);

  const persistSettings = async (nextForm: DashboardSettings, customMessage?: string) => {
    setSaving(true);
    setSaveMsg('');
    setSaveErr('');
    try {
      const cleaned: DashboardSettings = {
        ...nextForm,
        firebase: {
          ...nextForm.firebase,
          groupCode: normalizeGroupCode(nextForm.firebase.groupCode),
          projectId: nextForm.firebase.projectId.trim(),
          apiKey: nextForm.firebase.apiKey.trim()
        }
      };
      const updated = await api.saveSettings(cleaned);
      setForm(updated);
      onSaved(updated);
      setSaveMsg(customMessage || '✓ ההגדרות נשמרו בהצלחה!');
      return updated;
    } catch (err: any) {
      setSaveErr(`שגיאה בשמירה: ${err.message}`);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistSettings(form);
  };

  const handleTestHa = async () => {
    setHaTesting(true);
    setHaTestResult(null);
    try {
      const res = await api.testHa(form.ha.url, form.ha.token);
      setHaTestResult({
        ok: true,
        text: `Connected! ${res.locationName ? `${res.locationName} ` : ''}(HA ${res.version || ''})`
      });
    } catch (err: any) {
      setHaTestResult({ ok: false, text: err.message || 'Connection failed' });
    } finally {
      setHaTesting(false);
    }
  };

  const handleTestFirebaseSync = async () => {
    const code = normalizeGroupCode(form.firebase.groupCode);
    const projectId = form.firebase.projectId.trim();
    const apiKey = form.firebase.apiKey.trim();

    if (code.length < 4) {
      setFbTestResult({
        ok: false,
        text: 'קוד הקבוצה חייב להכיל לפחות 4 תווים (למשל SHOP-4829).'
      });
      return;
    }
    if (!projectId || !apiKey) {
      setFbTestResult({
        ok: false,
        text: 'חסרים Firebase Project ID ו-Firebase API Key (מתוך shopping-list-android).'
      });
      return;
    }

    setFbTesting(true);
    setFbTestResult(null);
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/(default)/documents/groups/${encodeURIComponent(
        code
      )}/items?pageSize=100&key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error?.message || `Firestore HTTP ${resp.status}`);
      }
      const count = Array.isArray(data.documents) ? data.documents.length : 0;
      // Auto-save working Firebase settings right away!
      await persistSettings(form, `✓ סנכרון הקניות מחובר ונשמר! נמצאו ${count} פריטים בקבוצה ${code}.`);
      setFbTestResult({
        ok: true,
        text: `מחובר ל-Firestore! נמצאו ${count} פריטים בקבוצה ${code}.`
      });
    } catch (err: any) {
      setFbTestResult({
        ok: false,
        text: `שגיאת התחברות ל-Firestore: ${err?.message || 'בדוק Project ID / API Key'}`
      });
    } finally {
      setFbTesting(false);
    }
  };

  const handleSearchCity = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? cityQuery).trim();
    if (q.length < 2) {
      setCityResults([]);
      setCityError('נא להקליד לפחות 2 אותיות (בעברית או אנגלית).');
      return;
    }
    setCitySearching(true);
    setCityError('');
    setCitySearchedOnce(true);
    try {
      const res = await api.searchCity(q);
      setCityResults(res.results || []);
    } catch (err: any) {
      setCityResults([]);
      setCityError(`שגיאה בחיפוש עיר: ${err.message}`);
    } finally {
      setCitySearching(false);
    }
  };

  const handleSelectCity = async (c: { name: string; lat: number; lon: number }) => {
    const nextForm: DashboardSettings = {
      ...form,
      weather: { city: c.name, lat: c.lat, lon: c.lon }
    };
    setForm(nextForm);
    setCityQuery(c.name);
    setCityResults([]);
    setCitySearchedOnce(false);
    setCityError('');
    await persistSettings(nextForm, `✓ מיקום מזג האוויר עודכן ל-${c.name}!`);
  };

  const normalizedCode = normalizeGroupCode(form.firebase.groupCode);
  const missingFirebaseCreds =
    normalizedCode.length >= 4 &&
    (!form.firebase.projectId.trim() || !form.firebase.apiKey.trim());

  return (
    <form onSubmit={handleSave} className="h-full overflow-y-auto pb-8">
      {/* Sticky Top Save Bar so Save is always 1 tap away */}
      <div className="sticky top-0 z-10 bg-kiosk-bg/95 border-b border-kiosk-border px-5 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">הגדרות מערכת · Kiosk Settings</h1>
            <p className="text-xs text-slate-400">
              חיבור Home Assistant, סנכרון אפליקציית הקניות, מזג אוויר ושומר מסך לטאבלט
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center gap-2 shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'שומר...' : 'שמור הגדרות'}</span>
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5 max-w-5xl mx-auto">
        {saveMsg && (
          <div className="bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 px-4 py-3 rounded-xl text-sm font-semibold">
            {saveMsg}
          </div>
        )}
        {saveErr && (
          <div className="bg-rose-500/15 border border-rose-500/40 text-rose-200 px-4 py-3 rounded-xl text-sm font-semibold">
            {saveErr}
          </div>
        )}

        {/* 1. Home Assistant */}
        <section className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Home className="w-5 h-5 text-sky-400" />
              <span>Home Assistant Integration</span>
            </h2>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.ha.useDemo}
                onChange={(e) =>
                  setForm((p) => ({ ...p, ha: { ...p.ha, useDemo: e.target.checked } }))
                }
                className="w-5 h-5 accent-amber-500"
              />
              <span>Demo Mode (Mock devices)</span>
            </label>
          </div>

          {isAddon && (
            <div className="bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 px-4 py-3 rounded-xl text-sm">
              ✓ Running natively as a <strong>Home Assistant Add-on</strong> — automatically
              authenticated via Supervisor API (no URL or token needed!). Leave URL &amp; Token blank
              unless you want to override it.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Home Assistant URL (optional in Add-on mode)
              </label>
              <input
                type="url"
                value={form.ha.url}
                onChange={(e) =>
                  setForm((p) => ({ ...p, ha: { ...p.ha, url: e.target.value, useDemo: false } }))
                }
                placeholder="http://192.168.1.50:8123"
                className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Long-Lived Access Token (optional in Add-on mode)
              </label>
              <input
                type="password"
                value={form.ha.token}
                onChange={(e) =>
                  setForm((p) => ({ ...p, ha: { ...p.ha, token: e.target.value, useDemo: false } }))
                }
                placeholder="eyJhbGciOi..."
                className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={haTesting || (!isAddon && (!form.ha.url || !form.ha.token))}
              onClick={handleTestHa}
              className="px-4 py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 text-sm font-semibold disabled:opacity-40"
            >
              {haTesting ? 'Testing...' : 'Test Home Assistant Connection'}
            </button>
            {haTestResult && (
              <span
                className={`text-sm flex items-center gap-1.5 ${
                  haTestResult.ok ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {haTestResult.ok ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                {haTestResult.text}
              </span>
            )}
          </div>
        </section>

        {/* 1b. Main Page Entity Picker */}
        <section className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-bold">
              בחירת אביזרים לדף הראשי · Main Page Entities
            </h2>
            <span className="text-xs text-slate-400">
              תאורה, מתגים, מיזוג, תריסים, תרחישים וחיישנים
            </span>
          </div>
          <EntityPicker
            entities={haEntities}
            selectedIds={form.ha.selectedEntities || []}
            onChange={(nextIds) => {
              const nextForm: DashboardSettings = {
                ...form,
                ha: { ...form.ha, selectedEntities: nextIds }
              };
              setForm(nextForm);
              persistSettings(nextForm, `✓ עודכנו ${nextIds.length} אביזרים לדף הראשי!`);
            }}
          />
        </section>

        {/* 1c. Google Account Login for YouTube Music & Google Speakers */}
        <section dir="rtl" className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Music className="w-5 h-5 text-rose-400" />
              <span>חשבון Google · YouTube Music &amp; Google Speakers</span>
            </h2>
            {googleAccount?.connected ? (
              <span className="text-xs px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 font-semibold">
                ✓ מחובר: {googleAccount.email || googleAccount.name}
              </span>
            ) : (
              <span className="text-xs px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/40 font-semibold">
                לא מחובר ל-Google
              </span>
            )}
          </div>

          {googleAccount?.connected ? (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                {googleAccount.picture && (
                  <img
                    src={googleAccount.picture}
                    alt=""
                    className="w-11 h-11 rounded-full border border-emerald-400/50"
                  />
                )}
                <div>
                  <div className="font-bold text-sm text-emerald-100">
                    {googleAccount.name || 'Google Account'}
                  </div>
                  <div dir="ltr" className="text-xs text-emerald-300/80 font-mono">
                    {googleAccount.email}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleGoogleLogout}
                className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>התנתק</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                חיבור חשבון Google מאפשר חיפוש ישיר ב-YouTube Music, טעינת הפלייליסטים האישיים שלך
                וניגון ישיר על רמקולי Google (דרך Music Assistant או Google Cast).
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">
                    Google OAuth Client ID
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={gClientId}
                    onChange={(e) => setGClientId(e.target.value)}
                    placeholder="123456789-xxxx.apps.googleusercontent.com"
                    className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300 font-semibold block mb-1">
                    Google OAuth Client Secret{' '}
                    {googleAccount?.hasClientSecret && (
                      <span className="text-emerald-400">(שמור)</span>
                    )}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    value={gClientSecret}
                    onChange={(e) => setGClientSecret(e.target.value)}
                    placeholder={googleAccount?.hasClientSecret ? '•••••••• (saved)' : 'GOCSPX-...'}
                    className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={gBusy || !gClientId.trim()}
                  onClick={handleStartGoogleWebLogin}
                  className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-bold text-sm flex items-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  <span>התחבר עם Google (Web OAuth)</span>
                </button>
                <button
                  type="button"
                  disabled={gBusy || !gClientId.trim()}
                  onClick={handleStartGoogleDeviceLogin}
                  className="px-4 py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 disabled:opacity-40 text-sky-200 font-semibold text-sm flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>התחבר עם קוד מכשיר (TV / Device)</span>
                </button>
                <button
                  type="button"
                  disabled={gBusy || !gClientId.trim()}
                  onClick={handleSaveGoogleCreds}
                  className="px-3.5 py-2.5 rounded-xl bg-kiosk-card border border-kiosk-border text-slate-200 text-xs font-semibold"
                >
                  שמור מפתחות
                </button>
              </div>

              {deviceFlow && (
                <div className="bg-sky-500/15 border border-sky-400/50 rounded-2xl p-4 space-y-2">
                  <div className="text-sm font-bold text-sky-200">
                    פתח בדפדפן בטלפון או במחשב את{' '}
                    <a
                      href={deviceFlow.verificationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline text-amber-300"
                    >
                      {deviceFlow.verificationUrl}
                    </a>{' '}
                    והזן את הקוד:
                  </div>
                  <div
                    dir="ltr"
                    className="text-3xl font-mono font-bold tracking-widest text-amber-300 bg-kiosk-bg px-5 py-3 rounded-xl inline-block"
                  >
                    {deviceFlow.userCode}
                  </div>
                  <div className="text-xs text-sky-200/80 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> ממתין לאישור מחשבון Google...
                  </div>
                </div>
              )}

              <details className="text-xs text-slate-400 bg-kiosk-bg border border-kiosk-border rounded-xl p-3">
                <summary className="cursor-pointer font-semibold text-slate-200">
                  איך משיגים Client ID ו-Secret (חינמי ב-Google Cloud)?
                </summary>
                <ol className="mt-2 space-y-1 list-decimal list-inside leading-relaxed">
                  <li>
                    כנס ל-<strong>console.cloud.google.com</strong> → צור פרויקט → הפעל{' '}
                    <strong>YouTube Data API v3</strong>.
                  </li>
                  <li>
                    ב-<strong>APIs &amp; Services → Credentials → Create OAuth client ID</strong>:
                    בחר <strong>TVs and Limited Input devices</strong> (הכי קל, בלי Redirect URI!) או{' '}
                    <strong>Web application</strong> עם Redirect URI:
                    <div dir="ltr" className="font-mono text-amber-300 mt-1 select-all">
                      {gRedirectUri || 'http://<homeassistant-ip>:3080/api/google/oauth/callback'}
                    </div>
                  </li>
                  <li>
                    ב-<strong>OAuth consent screen → Test users</strong> הוסף את כתובת ה-Gmail שלך.
                  </li>
                </ol>
              </details>
            </div>
          )}

          {gMsg && (
            <div
              className={`text-xs px-3.5 py-2.5 rounded-xl border ${
                gMsg.ok
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
              }`}
            >
              {gMsg.text}
            </div>
          )}

          {/* Music Assistant & Speakers Live Diagnostics */}
          {musicStatus && (
            <div className="bg-kiosk-bg border border-kiosk-border rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Speaker className="w-4 h-4 text-teal-400" />
                  סטטוס Music Assistant ורמקולים ב-HA:
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-semibold ${
                    musicStatus.musicAssistantDomain
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {musicStatus.musicAssistantDomain
                    ? `✓ Music Assistant (${musicStatus.musicAssistantDomain})`
                    : 'Music Assistant לא מחובר כאינטגרציה ב-HA'}
                </span>
              </div>
              <div className="text-slate-400">
                לניגון אודיו מלא על Google Home / Nest, ודא גם שבתוך <strong>Music Assistant → Settings → Music Providers</strong> הוספת את <strong>YouTube Music</strong>.
              </div>
            </div>
          )}
        </section>

        {/* 2. Shopping List Sync (Liorfru/shopping-list-android) */}
        <section className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Cloud className="w-5 h-5 text-emerald-400" />
              <span>סנכרון רשימת קניות · shopping-list-android (Firebase Firestore)</span>
            </h2>
            <span
              className={`text-xs px-3 py-1 rounded-full font-semibold border ${
                shoppingSyncMode === 'synced'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : shoppingSyncMode === 'error'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                    : 'bg-slate-700/60 text-slate-300 border-slate-600'
              }`}
            >
              {shoppingSyncMode === 'synced'
                ? `✓ מסונכרן (${shoppingActiveCount} פריטים פעילים)`
                : shoppingSyncMode === 'connecting'
                  ? 'מתחבר...'
                  : shoppingSyncMode === 'error'
                    ? 'שגיאת סנכרון'
                    : 'מצב מקומי (לא מחובר לענן)'}
            </span>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            כדי לסנכרן בזמן אמת עם אפליקציית האנדרויד (<code>shopping-list-android</code>), יש למלא את
            שלושת השדות למטה — <strong>Group Code</strong>, <strong>Firebase Project ID</strong> ו-
            <strong>Firebase API Key</strong> (אפשר גם להגדיר אותם פעם אחת ב-Home Assistant →
            Add-on → Configuration).
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs text-emerald-300 font-semibold block mb-1">
                1. Group Code (למשל SHOP-4829)
              </label>
              <input
                type="text"
                value={form.firebase.groupCode}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    firebase: { ...p.firebase, groupCode: e.target.value.toUpperCase() }
                  }))
                }
                placeholder="SHOP-XXXX"
                className="w-full bg-kiosk-bg border border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-base font-mono font-bold tracking-wider uppercase"
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 font-semibold block mb-1">
                2. Firebase Project ID
              </label>
              <input
                type="text"
                value={form.firebase.projectId}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    firebase: { ...p.firebase, projectId: e.target.value }
                  }))
                }
                placeholder="shopping-list-app-352d0"
                className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 font-semibold block mb-1">
                3. Firebase API Key
              </label>
              <input
                type="password"
                value={form.firebase.apiKey}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    firebase: { ...p.firebase, apiKey: e.target.value }
                  }))
                }
                placeholder="AIzaSy..."
                className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>

          {missingFirebaseCreds && (
            <div className="bg-amber-500/15 border border-amber-500/40 text-amber-200 px-4 py-3 rounded-xl text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                הזנת קוד קבוצה (<strong>{normalizedCode}</strong>), אבל{' '}
                <strong>Firebase Project ID</strong> ו-<strong>Firebase API Key</strong> עדיין ריקים —
                ללא שניהם הרשימה תישאר במצב מקומי. הזן אותם (מתוך <code>app/google-services.json</code>{' '}
                של <code>shopping-list-android</code>) ולחץ <strong>בדוק ושמור סנכרון</strong>.
              </span>
            </div>
          )}

          {shoppingSyncError && (
            <div className="bg-rose-500/15 border border-rose-500/40 text-rose-200 px-4 py-2.5 rounded-xl text-xs">
              {shoppingSyncError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={fbTesting}
              onClick={handleTestFirebaseSync}
              className="px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-sm font-semibold flex items-center gap-2"
            >
              {fbTesting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{fbTesting ? 'בודק חיבור...' : 'בדוק ושמור סנכרון · Test & Save Sync'}</span>
            </button>
            {fbTestResult && (
              <span
                className={`text-sm flex items-center gap-1.5 ${
                  fbTestResult.ok ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {fbTestResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{fbTestResult.text}</span>
              </span>
            )}
          </div>
        </section>

        {/* 3. Weather Location & Screensaver */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <MapPin className="w-5 h-5 text-amber-400" />
              <span>מזג אוויר · Weather Location (°C)</span>
            </h2>

            <div className="flex gap-2">
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => {
                  setCityQuery(e.target.value);
                  setCityError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSearchCity();
                  }
                }}
                placeholder="חיפוש עיר בעברית או אנגלית (חיפה, רעננה, Haifa...)"
                className="flex-1 bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm"
              />
              <button
                type="button"
                disabled={citySearching}
                onClick={() => handleSearchCity()}
                className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-semibold text-sm flex items-center gap-1.5 shrink-0"
              >
                {citySearching ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>חפש</span>
              </button>
            </div>

            {/* Quick 1-tap Israeli city chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CITIES.map((qc) => (
                <button
                  type="button"
                  key={qc.name}
                  onClick={() => handleSelectCity(qc)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    form.weather.city === qc.name
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                      : 'bg-kiosk-card hover:bg-kiosk-cardHover border-kiosk-border text-slate-300'
                  }`}
                >
                  {qc.name}
                </button>
              ))}
            </div>

            {cityError && <div className="text-xs text-rose-300">{cityError}</div>}

            {cityResults.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs text-slate-400">בחר עיר (נשמר אוטומטית):</div>
                {cityResults.map((c, idx) => (
                  <button
                    type="button"
                    key={`${c.name}-${idx}`}
                    onClick={() => handleSelectCity(c)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-kiosk-card hover:bg-amber-500/20 border border-kiosk-border text-sm flex items-center justify-between"
                  >
                    <span className="font-semibold text-slate-100">
                      {c.name}
                      {c.admin1 ? `, ${c.admin1}` : ''}
                      {c.country ? ` · ${c.country}` : ''}
                    </span>
                    <span className="text-xs text-amber-300">בחר</span>
                  </button>
                ))}
              </div>
            )}

            {citySearchedOnce && !citySearching && cityResults.length === 0 && !cityError && (
              <div className="text-xs text-slate-400">
                לא נמצאו ערים עבור &ldquo;{cityQuery}&rdquo;. נסה איות אחר בעברית או באנגלית.
              </div>
            )}

            <div className="text-xs text-emerald-300 font-mono bg-kiosk-bg px-3 py-2 rounded-xl border border-kiosk-border">
              Active: {form.weather.city} ({form.weather.lat.toFixed(3)}, {form.weather.lon.toFixed(3)})
            </div>
          </section>

          <section className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Moon className="w-5 h-5 text-indigo-400" />
              <span>שומר מסך ועמעום · Idle Screensaver</span>
            </h2>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.screensaver.enabled}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    screensaver: { ...p.screensaver, enabled: e.target.checked }
                  }))
                }
                className="w-5 h-5 accent-indigo-500"
              />
              <span>הפעל שומר מסך כהה בחוסר פעילות (מושהה בזמן בישול)</span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">זמן המתנה (דקות)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={form.screensaver.idleMinutes}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      screensaver: { ...p.screensaver, idleMinutes: Number(e.target.value) || 5 }
                    }))
                  }
                  className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  רמת עמעום ({Math.round(form.screensaver.dimLevel * 100)}%)
                </label>
                <input
                  type="range"
                  min={70}
                  max={98}
                  value={Math.round(form.screensaver.dimLevel * 100)}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      screensaver: { ...p.screensaver, dimLevel: Number(e.target.value) / 100 }
                    }))
                  }
                  className="kiosk-slider w-full mt-2"
                />
              </div>
            </div>
          </section>
        </div>

        {/* 4. Samsung Galaxy Tab A7 Fully Kiosk Tips */}
        <section className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-2.5">
          <h2 className="text-base font-bold flex items-center gap-2 text-amber-300">
            <Tablet className="w-5 h-5" />
            <span>Samsung Galaxy Tab A7 · Fully Kiosk Browser Recommended Setup</span>
          </h2>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>
              Set <strong>Start URL</strong> to{' '}
              <code className="text-amber-300">
                {directUrl || 'http://<homeassistant-ip>:3080'}
              </code>{' '}
              and lock orientation to <strong>Landscape</strong>.
            </li>
            <li>
              Enable <strong>Keep Screen On</strong>,{' '}
              <strong>Disable System Bars / Fullscreen</strong>, and{' '}
              <strong>Motion Detection (Front Camera)</strong> in Fully Kiosk to auto-wake when
              someone walks into the kitchen.
            </li>
            <li>
              In Android Settings → Battery →{' '}
              <strong>Protect Battery (Limit charge to 85%)</strong> to keep the Tab A7 battery
              healthy while wall-mounted 24/7.
            </li>
            <li className="flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-pink-400 inline" />
              Bookmark{' '}
              <code className="text-pink-300">
                {directUrl ? `${directUrl}/quick-add` : 'http://<homeassistant-ip>:3080/quick-add'}
              </code>{' '}
              on your wife&apos;s phone to send Instagram Reels to this screen in 2 taps.
            </li>
          </ul>
        </section>
      </div>
    </form>
  );
};

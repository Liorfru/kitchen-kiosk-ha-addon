import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Home,
  MapPin,
  Moon,
  Save,
  Search,
  Smartphone,
  Tablet,
  XCircle
} from 'lucide-react';
import type { DashboardSettings } from '../types';
import { api } from '../lib/api';
import { normalizeGroupCode } from '../lib/shoppingLogic';

interface SettingsViewProps {
  settings: DashboardSettings;
  onSaved: (next: DashboardSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onSaved }) => {
  const [form, setForm] = useState<DashboardSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  // HA test state & runtime add-on detection
  const [isAddon, setIsAddon] = useState(false);
  const [directUrl, setDirectUrl] = useState('');
  const [haTesting, setHaTesting] = useState(false);
  const [haTestResult, setHaTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api
      .getHealth()
      .then((h) => {
        setIsAddon(Boolean(h.isAddon));
        setDirectUrl(h.directUrl || '');
      })
      .catch(() => {});
  }, []);

  // Weather city search
  const [cityQuery, setCityQuery] = useState(settings.weather.city || '');
  const [cityResults, setCityResults] = useState<
    Array<{ name: string; country: string; admin1: string; lat: number; lon: number }>
  >([]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg('');
    try {
      const cleaned: DashboardSettings = {
        ...form,
        firebase: {
          ...form.firebase,
          groupCode: normalizeGroupCode(form.firebase.groupCode)
        }
      };
      const updated = await api.saveSettings(cleaned);
      setForm(updated);
      onSaved(updated);
      setSaveMsg('✓ ההגדרות נשמרו בהצלחה!');
    } catch (err: any) {
      setSaveMsg(`שגיאה בשמירה: ${err.message}`);
    } finally {
      setSaving(false);
    }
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

  const handleSearchCity = async () => {
    if (cityQuery.trim().length < 2) return;
    const res = await api.searchCity(cityQuery);
    setCityResults(res.results || []);
  };

  return (
    <form onSubmit={handleSave} className="h-full overflow-y-auto p-5 space-y-5 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">הגדרות מערכת · Kiosk Settings</h1>
          <p className="text-sm text-slate-400">
            חיבור Home Assistant, סנכרון אפליקציית הקניות, מזג אוויר ושומר מסך לטאבלט
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'שומר...' : 'שמור הגדרות'}</span>
        </button>
      </div>

      {saveMsg && (
        <div className="bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 px-4 py-3 rounded-xl text-sm font-semibold">
          {saveMsg}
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
              Home Assistant URL (e.g. http://homeassistant.local:8123)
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
              Long-Lived Access Token (Profile → Security → Create Token)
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

      {/* 2. Shopping List Sync (Liorfru/shopping-list-android) */}
      <section className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Cloud className="w-5 h-5 text-emerald-400" />
            <span>סנכרון רשימת קניות · shopping-list-android (Firebase Firestore)</span>
          </h2>
          <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            Compatible with shopping-list-android
          </span>
        </div>

        <p className="text-xs text-slate-400">
          הזן כאן את <strong>קוד הקבוצה המשותף</strong> שמופיע באפליקציית האנדרויד שלך (למשל{' '}
          <code className="text-emerald-300">SHOP-4829</code>). כל פריט שתוסיף בטלפון או תשלח ממתכון
          בטאבלט יסתנכרן אוטומטית בין שני המכשירים!
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs text-emerald-300 font-semibold block mb-1">
              Group Code (קוד קבוצה — לפחות 4 תווים)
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
            <label className="text-xs text-slate-400 block mb-1">Firebase Project ID</label>
            <input
              type="text"
              value={form.firebase.projectId}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  firebase: { ...p.firebase, projectId: e.target.value }
                }))
              }
              className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Firebase API Key</label>
            <input
              type="text"
              value={form.firebase.apiKey}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  firebase: { ...p.firebase, apiKey: e.target.value }
                }))
              }
              className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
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
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Search city (e.g. Tel Aviv, Haifa, Jerusalem)..."
              className="flex-1 bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm"
            />
            <button
              type="button"
              onClick={handleSearchCity}
              className="px-4 py-2.5 rounded-xl bg-kiosk-card border border-kiosk-border text-sm flex items-center gap-1"
            >
              <Search className="w-4 h-4" /> Search
            </button>
          </div>
          {cityResults.length > 0 && (
            <div className="space-y-1.5">
              {cityResults.map((c, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setForm((p) => ({
                      ...p,
                      weather: { city: c.name, lat: c.lat, lon: c.lon }
                    }));
                    setCityQuery(c.name);
                    setCityResults([]);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl bg-kiosk-card hover:bg-amber-500/20 text-sm"
                >
                  {c.name}, {c.admin1 ? `${c.admin1}, ` : ''}
                  {c.country}
                </button>
              ))}
            </div>
          )}
          <div className="text-xs text-slate-400 font-mono">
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
            <code className="text-amber-300">{directUrl || 'http://<homeassistant-ip>:3080'}</code>{' '}
            and lock orientation to <strong>Landscape</strong>.
          </li>
          <li>
            Enable <strong>Keep Screen On</strong>, <strong>Disable System Bars / Fullscreen</strong>, and <strong>Motion Detection (Front Camera)</strong> in Fully Kiosk to auto-wake when someone walks into the kitchen.
          </li>
          <li>
            In Android Settings → Battery → <strong>Protect Battery (Limit charge to 85%)</strong> to keep the Tab A7 battery healthy while wall-mounted 24/7.
          </li>
          <li className="flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-pink-400 inline" />
            Bookmark <code className="text-pink-300">http://&lt;your-server-ip&gt;:3080/quick-add</code> on your wife&apos;s phone to send Instagram Reels to this screen in 2 taps.
          </li>
        </ul>
      </section>
    </form>
  );
};

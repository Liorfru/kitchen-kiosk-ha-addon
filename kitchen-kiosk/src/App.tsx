import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Calendar,
  ChefHat,
  Home,
  LayoutDashboard,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Moon,
  Music,
  Pause,
  Play,
  Settings,
  ShoppingCart,
  SkipBack,
  SkipForward,
  Timer,
  Volume2,
  VolumeX
} from 'lucide-react';
import type {
  DashboardSettings,
  FamilyNote,
  GoogleAccountState,
  HaEntity,
  KitchenTimer,
  LocalCalendarEvent,
  NavTab,
  Recipe,
  WeatherData,
  WidgetLayoutItem
} from './types';
import { api } from './lib/api';
import { useShoppingList } from './lib/useShoppingList';
import {
  formatCountdown,
  primeKitchenAlarmAudio,
  startKitchenAlarm,
  stopKitchenAlarm
} from './lib/kitchenUtils';
import { WeatherIcon } from './components/WeatherIcon';
import { DEFAULT_WIDGETS, HomeOverview } from './components/HomeOverview';
import { MusicPageView } from './components/MusicPageView';
import { SmartHomeView } from './components/SmartHomeView';
import { ShoppingListView } from './components/ShoppingListView';
import { RecipesView } from './components/RecipesView';
import { KitchenToolsView } from './components/KitchenToolsView';
import { CalendarNotesView } from './components/CalendarNotesView';
import { ScreensaverOverlay } from './components/ScreensaverOverlay';
import { TimerAlarmModal } from './components/TimerAlarmModal';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [settings, setSettings] = useState<DashboardSettings | null>(null);
  const [now, setNow] = useState(() => new Date());

  // Smart Home & Google Account state
  const [haMode, setHaMode] = useState('demo');
  const [haEntities, setHaEntities] = useState<HaEntity[]>([]);
  const [googleAccount, setGoogleAccount] = useState<GoogleAccountState | null>(null);

  // Weather, Recipes, Family
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [recipeSyncStatus, setRecipeSyncStatus] = useState<{
    mode: string;
    lastSyncAt: number;
    error: string;
  }>({ mode: 'local', lastSyncAt: 0, error: '' });
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [notes, setNotes] = useState<FamilyNote[]>([]);
  const [localEvents, setLocalEvents] = useState<LocalCalendarEvent[]>([]);

  // Kitchen Multi-Timers & Concurrent Alarm / Music Pause-Resume state
  const [timers, setTimers] = useState<KitchenTimer[]>([]);
  const [musicPausedForAlarm, setMusicPausedForAlarm] = useState(false);
  const pausedSpeakersRef = useRef<string[]>([]);
  const hadFinishedTimersRef = useRef<boolean>(false);
  const haEntitiesRef = useRef<HaEntity[]>([]);
  haEntitiesRef.current = haEntities;

  // Screensaver / Dim Mode, Fullscreen & Home Layout Edit Mode
  const [screensaverActive, setScreensaverActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [layoutEditMode, setLayoutEditMode] = useState(false);
  const lastInteractionRef = useRef<number>(Date.now());

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Shopping list (synced with Liorfru/shopping-list-android Firestore schema, quota-safe polling)
  const shopping = useShoppingList(settings?.firebase, {
    isShoppingTab: activeTab === 'shopping',
    isScreensaver: screensaverActive
  });

  const loadHaStates = useCallback(async () => {
    try {
      const data = await api.getHaStates();
      setHaMode(data.mode);
      setHaEntities(data.states || []);
    } catch {
      // Keep last known states
    }
  }, []);

  const loadRecipes = useCallback(async () => {
    try {
      const res = await api.getRecipes();
      setRecipes(res.recipes || []);
      if (res.syncStatus) setRecipeSyncStatus(res.syncStatus);
    } catch {
      // ignore
    }
  }, []);

  const syncRecipesNow = useCallback(async () => {
    try {
      const res = await api.syncRecipes();
      setRecipes(res.recipes || []);
      if (res.syncStatus) setRecipeSyncStatus(res.syncStatus);
    } catch {
      // ignore
    }
  }, []);

  const loadWeather = useCallback(async () => {
    try {
      const res = await api.getWeather();
      setWeather(res);
    } catch {
      // ignore
    }
  }, []);

  const loadFamily = useCallback(async () => {
    try {
      const res = await api.getFamily();
      setNotes(res.notes || []);
      setLocalEvents(res.events || []);
    } catch {
      // ignore
    }
  }, []);

  // Initial load
  useEffect(() => {
    api.getSettings().then(setSettings).catch(() => {});
    api.getGoogleStatus().then(setGoogleAccount).catch(() => {});
    loadHaStates();
    loadRecipes();
    loadWeather();
    loadFamily();
  }, [loadHaStates, loadRecipes, loadWeather, loadFamily]);

  // Live SSE updates (instant refresh when wife sends an Instagram Reel or Google OAuth completes)
  useEffect(() => {
    const es = new EventSource('./api/events');
    es.addEventListener('recipes_updated', () => {
      loadRecipes();
    });
    es.addEventListener('ha_updated', () => {
      loadHaStates();
    });
    es.addEventListener('google_auth_updated', (ev) => {
      try {
        setGoogleAccount(JSON.parse(ev.data));
      } catch {
        // ignore
      }
    });
    es.addEventListener('settings_updated', (ev) => {
      try {
        setSettings(JSON.parse(ev.data));
      } catch {
        // ignore
      }
    });
    return () => es.close();
  }, [loadRecipes, loadHaStates]);

  // 1-second clock + cooking timer tick
  useEffect(() => {
    const id = setInterval(() => {
      const tickNow = Date.now();
      setNow(new Date(tickNow));

      setTimers((prev) => {
        if (prev.length === 0) return prev;
        let anyJustFinished = false;
        const next = prev.map((t) => {
          if (!t.running || t.finished) return t;
          if (t.remainingSeconds <= 1) {
            anyJustFinished = true;
            return {
              ...t,
              remainingSeconds: 0,
              running: false,
              finished: true,
              finishedAt: tickNow
            };
          }
          return { ...t, remainingSeconds: t.remainingSeconds - 1 };
        });
        if (anyJustFinished) {
          setScreensaverActive(false);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Periodic background refreshes (HA every 12s, Weather every 15m)
  useEffect(() => {
    const haPoll = setInterval(loadHaStates, 12_000);
    const weatherPoll = setInterval(loadWeather, 15 * 60_000);
    return () => {
      clearInterval(haPoll);
      clearInterval(weatherPoll);
    };
  }, [loadHaStates, loadWeather]);

  // Idle Screensaver tracker (automatically paused while viewing a recipe in Cooking Mode or when a timer is ringing!)
  useEffect(() => {
    const bump = () => {
      lastInteractionRef.current = Date.now();
    };
    window.addEventListener('pointerdown', bump, { passive: true });
    window.addEventListener('keydown', bump, { passive: true });

    const checker = setInterval(() => {
      if (!settings?.screensaver.enabled) return;
      if (selectedRecipe && activeTab === 'recipes') return; // Never dim while cooking!
      if (timers.some((t) => t.finished)) return; // Never dim when timer is ringing!
      const idleMs = Date.now() - lastInteractionRef.current;
      const limitMs = Math.max(1, settings.screensaver.idleMinutes || 5) * 60_000;
      if (idleMs >= limitMs) {
        setScreensaverActive(true);
      }
    }, 10_000);

    return () => {
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('keydown', bump);
      clearInterval(checker);
    };
  }, [settings?.screensaver.enabled, settings?.screensaver.idleMinutes, selectedRecipe, activeTab, timers]);

  const handleCallHa = useCallback(
    async (domain: string, service: string, payload: Record<string, any>) => {
      try {
        const res = await api.callHaService(domain, service, payload);
        setHaMode(res.mode);
        setHaEntities(res.states || []);
      } catch {
        // ignore
      }
    },
    []
  );

  // Manage loud continuous alarm + auto-pause/auto-resume playing Google Speakers across concurrent timers
  const finishedTimers = timers.filter((t) => t.finished);
  const hasFinishedTimers = finishedTimers.length > 0;

  useEffect(() => {
    const wasFinished = hadFinishedTimersRef.current;
    hadFinishedTimersRef.current = hasFinishedTimers;

    if (hasFinishedTimers) {
      startKitchenAlarm();
      setScreensaverActive(false);

      // Pause playing music ONLY on the 0 -> >=1 transition (never overwrite if a 2nd timer finishes while ringing!)
      if (!wasFinished && pausedSpeakersRef.current.length === 0) {
        const playingIds = haEntitiesRef.current
          .filter((e) => e.entity_id.startsWith('media_player.') && e.state === 'playing')
          .map((e) => e.entity_id);
        if (playingIds.length > 0) {
          pausedSpeakersRef.current = playingIds;
          setMusicPausedForAlarm(true);
          playingIds.forEach((entityId) => {
            handleCallHa('media_player', 'media_pause', { entity_id: entityId });
          });
        }
      }
    } else {
      stopKitchenAlarm();

      // Resume previously playing speakers once ALL ringing timers have been dismissed/snoozed
      if (wasFinished && pausedSpeakersRef.current.length > 0) {
        const toResume = [...pausedSpeakersRef.current];
        pausedSpeakersRef.current = [];
        setMusicPausedForAlarm(false);
        toResume.forEach((entityId) => {
          handleCallHa('media_player', 'media_play', { entity_id: entityId });
        });
      }
    }
  }, [hasFinishedTimers, handleCallHa]);

  // Clean up alarm on unmount
  useEffect(() => {
    return () => stopKitchenAlarm();
  }, []);

  // Kitchen Timer helpers
  const addTimer = useCallback((label: string, seconds: number) => {
    primeKitchenAlarmAudio();
    setTimers((prev) => [
      {
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label,
        totalSeconds: seconds,
        remainingSeconds: seconds,
        running: true,
        finished: false
      },
      ...prev
    ]);
  }, []);

  const toggleTimer = useCallback((id: string) => {
    setTimers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, running: !t.running } : t))
    );
  }, []);

  const addMinuteToTimer = useCallback((id: string) => {
    setTimers((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              totalSeconds: t.finished ? 60 : t.totalSeconds + 60,
              remainingSeconds: t.remainingSeconds + 60,
              finished: false,
              finishedAt: undefined,
              running: true
            }
          : t
      )
    );
  }, []);

  const resetTimer = useCallback((id: string) => {
    setTimers((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              remainingSeconds: t.totalSeconds,
              running: false,
              finished: false,
              finishedAt: undefined
            }
          : t
      )
    );
  }, []);

  const deleteTimer = useCallback((id: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissAllFinishedTimers = useCallback(() => {
    setTimers((prev) => prev.filter((t) => !t.finished));
  }, []);

  const activeShoppingCount = shopping.items.filter((i) => i.status === 'ACTIVE').length;
  const activeTimersCount = timers.filter((t) => t.running || t.finished).length;

  const time24 = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const dateLabel = now.toLocaleDateString('he-IL', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'home', label: 'ראשי', icon: LayoutDashboard },
    { id: 'music', label: 'מוזיקה', icon: Music },
    { id: 'recipes', label: 'מתכונים', icon: ChefHat, badge: recipes.length },
    { id: 'shopping', label: 'קניות', icon: ShoppingCart, badge: activeShoppingCount },
    { id: 'smarthome', label: 'בית חכם', icon: Home },
    { id: 'kitchen', label: 'טיימרים', icon: Timer, badge: activeTimersCount },
    { id: 'calendar', label: 'יומן', icon: Calendar },
    { id: 'settings', label: 'הגדרות', icon: Settings }
  ];

  const nextEventTitle = localEvents[0]?.title;

  // Resolve active Google Speaker for persistent Top-Bar Music Mini-Controller
  const allSpeakers = haEntities.filter((e) => e.entity_id.startsWith('media_player.'));
  const topBarSpeaker =
    allSpeakers.find((s) => s.entity_id === settings?.music?.defaultSpeaker) ||
    allSpeakers.find((s) => s.state === 'playing') ||
    allSpeakers[0] ||
    null;
  const topSpeakerPlaying = topBarSpeaker?.state === 'playing';
  const topSpeakerMuted = Boolean(topBarSpeaker?.attributes?.is_volume_muted);
  const topSpeakerVolume =
    typeof topBarSpeaker?.attributes?.volume_level === 'number'
      ? topBarSpeaker.attributes.volume_level
      : 0.45;
  const topTrackTitle =
    topBarSpeaker?.attributes?.media_title ||
    topBarSpeaker?.attributes?.friendly_name?.split('·')[0]?.trim() ||
    'YouTube Music';

  return (
    <div className="h-screen w-screen flex bg-kiosk-bg text-slate-100 overflow-hidden">
      {/* Slim Touch Navigation Rail (86px wide — ideal for 2000x1200 Tab A7) */}
      <aside className="w-[86px] bg-kiosk-surface border-r border-kiosk-border flex flex-col items-center py-3 gap-1.5 shrink-0">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                if (item.id !== 'recipes') setSelectedRecipe(null);
                if (item.id !== 'home') setLayoutEditMode(false);
              }}
              className={`relative w-[70px] py-2.5 rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors ${
                active
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-kiosk-card border border-transparent'
              }`}
            >
              <Icon className="w-6 h-6" />
              <span className="text-[11px] font-semibold leading-none">{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center justify-center">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </button>
          );
        })}

        <div className="flex-1" />

        {/* Edit Home Layout Button (above Moon button) */}
        <button
          onClick={() => {
            if (activeTab !== 'home') {
              setActiveTab('home');
              setSelectedRecipe(null);
              setLayoutEditMode(true);
            } else {
              setLayoutEditMode((v) => !v);
            }
          }}
          className={`w-[70px] py-2.5 rounded-2xl flex flex-col items-center gap-1 transition-colors border ${
            layoutEditMode && activeTab === 'home'
              ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
              : 'text-slate-400 hover:text-amber-300 hover:bg-kiosk-card border-transparent'
          }`}
          title="עריכת פריסת דף ראשי"
        >
          <LayoutGrid className="w-5 h-5" />
          <span className="text-[10px] font-medium">
            {layoutEditMode && activeTab === 'home' ? 'סיום ✓' : 'פריסה'}
          </span>
        </button>

        {/* Manual Screensaver Sleep Button */}
        <button
          onClick={() => setScreensaverActive(true)}
          className="w-[70px] py-2.5 rounded-2xl text-slate-400 hover:text-indigo-300 hover:bg-kiosk-card flex flex-col items-center gap-1"
          title="שומר מסך"
        >
          <Moon className="w-5 h-5" />
          <span className="text-[10px] font-medium">לילה</span>
        </button>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Compact Top Status Header (always shows 24H clock, weather °C, and live timers) */}
        <header className="h-14 px-5 bg-kiosk-surface/95 border-b border-kiosk-border flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            <div className="text-2xl font-mono font-bold tabular-nums tracking-tight text-slate-100">
              {time24}
            </div>
            <div className="text-sm text-slate-400 hidden sm:block">{dateLabel}</div>
            {weather && (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-kiosk-card border border-kiosk-border text-sm">
                <WeatherIcon icon={weather.current.icon} className="w-4 h-4" />
                <span className="font-semibold tabular-nums">{weather.current.temp}°C</span>
                <span className="text-xs text-slate-400 hidden md:inline">{weather.city}</span>
              </div>
            )}
          </div>

          {/* Persistent Top-Bar Music Mini-Controls + Live Timers + Fullscreen */}
          <div className="flex items-center gap-2 overflow-x-auto">
            {topBarSpeaker && (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-kiosk-card border border-kiosk-border shrink-0">
                <button
                  onClick={() => setActiveTab('music')}
                  className="flex items-center gap-1.5 pl-1 pr-1.5 text-xs text-slate-200 hover:text-rose-300 max-w-[140px]"
                  title="פתח עמוד מוזיקה"
                >
                  <Music
                    className={`w-3.5 h-3.5 shrink-0 ${
                      topSpeakerPlaying ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate font-medium">{topTrackTitle}</span>
                </button>
                <button
                  onClick={() =>
                    handleCallHa('media_player', 'media_previous_track', {
                      entity_id: topBarSpeaker.entity_id
                    })
                  }
                  className="p-1.5 rounded-full hover:bg-kiosk-surface text-slate-300"
                  title="שיר קודם"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() =>
                    handleCallHa('media_player', 'media_play_pause', {
                      entity_id: topBarSpeaker.entity_id
                    })
                  }
                  className="p-1.5 rounded-full bg-rose-500 hover:bg-rose-400 text-white"
                  title={topSpeakerPlaying ? 'השהה' : 'נגן'}
                >
                  {topSpeakerPlaying ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  onClick={() =>
                    handleCallHa('media_player', 'media_next_track', {
                      entity_id: topBarSpeaker.entity_id
                    })
                  }
                  className="p-1.5 rounded-full hover:bg-kiosk-surface text-slate-300"
                  title="שיר הבא"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() =>
                    handleCallHa('media_player', 'volume_mute', {
                      entity_id: topBarSpeaker.entity_id,
                      is_volume_muted: !topSpeakerMuted
                    })
                  }
                  className="p-1.5 rounded-full hover:bg-kiosk-surface text-slate-300"
                  title="השתק"
                >
                  {topSpeakerMuted || topSpeakerVolume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <div className="flex items-center gap-1.5 pr-1">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={topSpeakerMuted ? 0 : Math.round(topSpeakerVolume * 100)}
                    onChange={(e) =>
                      handleCallHa('media_player', 'volume_set', {
                        entity_id: topBarSpeaker.entity_id,
                        volume_level: Number(e.target.value) / 100
                      })
                    }
                    aria-label="עוצמת שמע"
                    className="kiosk-slider w-20 sm:w-24"
                  />
                  <span className="text-[11px] font-mono text-slate-400 w-8 text-right">
                    {topSpeakerMuted ? '0%' : `${Math.round(topSpeakerVolume * 100)}%`}
                  </span>
                </div>
              </div>
            )}

            {timers.slice(0, 3).map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab('kitchen')}
                className={`px-3 py-1.5 rounded-full text-xs font-mono font-bold flex items-center gap-1.5 border shrink-0 ${
                  t.finished
                    ? 'bg-amber-500 text-slate-950 border-amber-300 animate-pulse'
                    : 'bg-amber-500/15 text-amber-200 border-amber-500/40'
                }`}
              >
                {t.finished ? (
                  <BellRing className="w-3.5 h-3.5" />
                ) : (
                  <Timer className="w-3.5 h-3.5" />
                )}
                <span className="max-w-[90px] truncate font-sans">{t.label}</span>
                <span>{t.finished ? 'DONE!' : formatCountdown(t.remainingSeconds)}</span>
              </button>
            ))}
            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border text-slate-300 shrink-0"
              title={isFullscreen ? 'צא ממסך מלא' : 'מסך מלא'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Active Page */}
        <main className="flex-1 overflow-hidden">
          {activeTab === 'home' && (
            <HomeOverview
              haMode={haMode}
              haEntities={haEntities}
              selectedEntities={settings?.ha.selectedEntities || []}
              defaultSpeakerId={settings?.music?.defaultSpeaker || ''}
              googleAccount={googleAccount}
              layoutWidgets={settings?.layout?.widgets || DEFAULT_WIDGETS}
              editMode={layoutEditMode}
              onExitEditMode={() => setLayoutEditMode(false)}
              onSaveLayout={async (widgets: WidgetLayoutItem[]) => {
                if (!settings) return;
                const next = { ...settings, layout: { widgets } };
                setSettings(next);
                try {
                  const saved = await api.saveSettings({ layout: { widgets } });
                  setSettings(saved);
                } catch {
                  // ignore
                }
              }}
              onSelectDefaultSpeaker={async (entityId) => {
                if (!settings) return;
                const next = { ...settings, music: { defaultSpeaker: entityId } };
                setSettings(next);
                try {
                  const saved = await api.saveSettings({ music: { defaultSpeaker: entityId } });
                  setSettings(saved);
                } catch {
                  // ignore
                }
              }}
              onStatesUpdated={(states) => setHaEntities(states)}
              onCallHa={handleCallHa}
              recipes={recipes}
              onOpenRecipe={(r) => {
                setSelectedRecipe(r);
                setActiveTab('recipes');
              }}
              shoppingItems={shopping.items}
              shoppingSyncMode={shopping.syncMode}
              shoppingGroupCode={shopping.groupCode}
              notes={notes}
              events={localEvents}
              onNavigate={setActiveTab}
              onStartQuickTimer={addTimer}
            />
          )}

          {activeTab === 'music' && (
            <MusicPageView
              haMode={haMode}
              speakers={
                (settings?.ha.selectedEntities || []).some((id) =>
                  id.startsWith('media_player.')
                )
                  ? haEntities.filter(
                      (e) =>
                        e.entity_id.startsWith('media_player.') &&
                        (settings?.ha.selectedEntities || []).includes(e.entity_id)
                    )
                  : allSpeakers
              }
              defaultSpeakerId={settings?.music?.defaultSpeaker || ''}
              googleAccount={googleAccount}
              onSelectDefaultSpeaker={async (entityId) => {
                if (!settings) return;
                const next = { ...settings, music: { defaultSpeaker: entityId } };
                setSettings(next);
                try {
                  const saved = await api.saveSettings({ music: { defaultSpeaker: entityId } });
                  setSettings(saved);
                } catch {
                  // ignore
                }
              }}
              onCallHa={handleCallHa}
              onStatesUpdated={(states) => setHaEntities(states)}
              onOpenSettings={() => setActiveTab('settings')}
            />
          )}

          {activeTab === 'recipes' && (
            <RecipesView
              recipes={recipes}
              recipeSyncStatus={recipeSyncStatus}
              selectedRecipe={selectedRecipe}
              onSelectRecipe={setSelectedRecipe}
              onRecipesChanged={loadRecipes}
              onSyncRecipesNow={syncRecipesNow}
              onAddIngredientsToShopping={shopping.addRecipeIngredients}
              onStartTimer={addTimer}
            />
          )}

          {activeTab === 'shopping' && (
            <ShoppingListView
              items={shopping.items}
              headers={shopping.headers}
              catalog={shopping.catalog}
              syncMode={shopping.syncMode}
              syncError={shopping.syncError}
              groupCode={shopping.groupCode}
              undoAction={shopping.undoAction}
              onDismissUndo={shopping.dismissUndo}
              onUndo={shopping.undoLastAction}
              onRefresh={shopping.refreshNow}
              onAddItem={shopping.addItem}
              onSetStatus={shopping.setItemStatus}
              onDeleteItem={shopping.deleteItem}
              onClearPurchased={shopping.clearPurchased}
              onAddHeader={shopping.addHeader}
              onDeleteHeader={shopping.deleteHeader}
              onOpenSettings={() => setActiveTab('settings')}
            />
          )}

          {activeTab === 'smarthome' && (
            <SmartHomeView
              mode={haMode}
              entities={haEntities}
              onCallHa={handleCallHa}
              onRefresh={loadHaStates}
              onOpenSettings={() => setActiveTab('settings')}
            />
          )}

          {activeTab === 'kitchen' && (
            <KitchenToolsView
              timers={timers}
              onAddTimer={addTimer}
              onToggleTimer={toggleTimer}
              onAddMinute={addMinuteToTimer}
              onResetTimer={resetTimer}
              onDeleteTimer={deleteTimer}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarNotesView
              notes={notes}
              localEvents={localEvents}
              onRefresh={loadFamily}
            />
          )}

          {activeTab === 'settings' && settings && (
            <SettingsView
              settings={settings}
              haEntities={haEntities}
              googleAccount={googleAccount}
              onGoogleAccountChanged={setGoogleAccount}
              shoppingSyncMode={shopping.syncMode}
              shoppingSyncError={shopping.syncError}
              shoppingActiveCount={activeShoppingCount}
              onSaved={(next) => {
                setSettings(next);
                loadHaStates();
                loadWeather();
              }}
            />
          )}
        </main>
      </div>

      {/* Auto-Dimming Idle Screensaver */}
      {screensaverActive && (
        <ScreensaverOverlay
          now={now}
          weather={weather}
          notes={notes}
          dimLevel={settings?.screensaver.dimLevel ?? 0.92}
          nextEventTitle={nextEventTitle}
          onWake={() => {
            lastInteractionRef.current = Date.now();
            setScreensaverActive(false);
          }}
        />
      )}

      {/* Global Loud Multi-Timer Alarm Popup (appears on EVERY screen) */}
      <TimerAlarmModal
        finishedTimers={finishedTimers}
        nowMs={now.getTime()}
        musicPausedForAlarm={musicPausedForAlarm}
        onDismissOne={deleteTimer}
        onSnoozeOne={addMinuteToTimer}
        onDismissAll={dismissAllFinishedTimers}
      />
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  Disc3,
  ListMusic,
  Loader2,
  LogIn,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  SkipBack,
  SkipForward,
  Speaker,
  Square,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import type { GoogleAccountState, HaEntity, MusicPreset, MusicSearchResult } from '../types';
import { api } from '../lib/api';

interface MusicPageViewProps {
  haMode: string;
  speakers: HaEntity[];
  defaultSpeakerId: string;
  googleAccount: GoogleAccountState | null;
  onSelectDefaultSpeaker: (entityId: string) => void;
  onCallHa: (domain: string, service: string, payload: Record<string, any>) => void;
  onStatesUpdated: (states: HaEntity[]) => void;
  onOpenSettings: () => void;
}

/**
 * Full-page YouTube Music -> Google Speakers experience optimized for the 2000x1200 Tab A7:
 * - Left pane: Speaker picker, large Now Playing + transport + volume, YouTube Music playlists & quick mixes
 * - Right pane: Spacious search bar + full-height scrollable song/playlist/artist results
 */
export const MusicPageView: React.FC<MusicPageViewProps> = ({
  haMode,
  speakers,
  defaultSpeakerId,
  googleAccount,
  onSelectDefaultSpeaker,
  onCallHa,
  onStatesUpdated,
  onOpenSettings
}) => {
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>(defaultSpeakerId);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [playingNow, setPlayingNow] = useState(false);
  const [results, setResults] = useState<MusicSearchResult[]>([]);
  const [searchedOnce, setSearchedOnce] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Music Assistant status
  const [maDomain, setMaDomain] = useState<string | null>(null);
  const [maEntityIds, setMaEntityIds] = useState<string[]>([]);
  const [maChecked, setMaChecked] = useState(false);

  // Playlists & custom presets
  const [presets, setPresets] = useState<MusicPreset[]>([]);
  const [ytPlaylists, setYtPlaylists] = useState<MusicPreset[]>([]);
  const [showAddPreset, setShowAddPreset] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newQuery, setNewQuery] = useState('');

  useEffect(() => {
    api
      .getMusicPresets()
      .then((res) => setPresets(res.presets || []))
      .catch(() => {});

    api
      .getMusicStatus()
      .then((st: any) => {
        setMaDomain(st.musicAssistantDomain || null);
        setMaEntityIds(Array.isArray(st.maEntityIds) ? st.maEntityIds : []);
        setMaChecked(true);
      })
      .catch(() => setMaChecked(true));

    api
      .getMusicPlaylists()
      .then((res) => setYtPlaylists(res.playlists || []))
      .catch(() => {});
  }, [googleAccount?.connected]);

  const orderedSpeakers = useMemo(() => {
    const maSet = new Set(maEntityIds);
    const maOnly = speakers.filter(
      (s) =>
        maSet.has(s.entity_id) ||
        Boolean(s.attributes?.mass_player_type || s.attributes?.active_queue !== undefined)
    );
    return maOnly.length > 0 ? maOnly : speakers;
  }, [speakers, maEntityIds]);

  useEffect(() => {
    if (defaultSpeakerId && orderedSpeakers.some((s) => s.entity_id === defaultSpeakerId)) {
      setSelectedSpeakerId(defaultSpeakerId);
      return;
    }
    if (selectedSpeakerId && orderedSpeakers.some((s) => s.entity_id === selectedSpeakerId)) {
      return;
    }
    const playing = orderedSpeakers.find((s) => s.state === 'playing');
    const first = playing || orderedSpeakers[0];
    if (first) setSelectedSpeakerId(first.entity_id);
  }, [orderedSpeakers, defaultSpeakerId, selectedSpeakerId]);

  useEffect(() => {
    if (!statusMsg) return;
    const t = setTimeout(() => setStatusMsg(''), 4000);
    return () => clearTimeout(t);
  }, [statusMsg]);

  const activeSpeaker = useMemo(
    () =>
      orderedSpeakers.find((s) => s.entity_id === selectedSpeakerId) ||
      orderedSpeakers[0] ||
      null,
    [orderedSpeakers, selectedSpeakerId]
  );

  const isPlaying = activeSpeaker?.state === 'playing';
  const volumeLevel =
    typeof activeSpeaker?.attributes?.volume_level === 'number'
      ? activeSpeaker.attributes.volume_level
      : 0.45;
  const isMuted = Boolean(activeSpeaker?.attributes?.is_volume_muted);
  const mediaTitle = activeSpeaker?.attributes?.media_title || '';
  const mediaArtist =
    activeSpeaker?.attributes?.media_artist ||
    activeSpeaker?.attributes?.media_album_name ||
    activeSpeaker?.attributes?.app_name ||
    '';
  const rawPic = activeSpeaker?.attributes?.entity_picture || '';
  const artworkSrc = rawPic ? `./api/ha/media-proxy?path=${encodeURIComponent(rawPic)}` : '';

  const handleChooseSpeaker = (entityId: string) => {
    setSelectedSpeakerId(entityId);
    onSelectDefaultSpeaker(entityId);
  };

  const handlePlayQuery = async (
    targetQuery: string,
    mediaType = '',
    radioMode = true,
    displayLabel?: string,
    videoId = ''
  ) => {
    if (!activeSpeaker) {
      setErrMsg('לא נמצא רמקול Google (media_player) ב-Home Assistant.');
      return;
    }
    const q = targetQuery.trim();
    if (!q) return;
    setPlayingNow(true);
    setErrMsg('');
    try {
      const res = await api.playMusic({
        entityId: activeSpeaker.entity_id,
        query: q,
        mediaType,
        videoId,
        radioMode
      });
      if (res.states) onStatesUpdated(res.states);
      setStatusMsg(
        `▶ מנגן "${displayLabel || q}" ב-${
          activeSpeaker.attributes?.friendly_name || activeSpeaker.entity_id
        }`
      );
    } catch (err: any) {
      setErrMsg(err?.message || 'שגיאה בניגון ברמקול');
    } finally {
      setPlayingNow(false);
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = query.trim();
    if (!q) return;

    if (/^https?:\/\//i.test(q)) {
      await handlePlayQuery(q, 'playlist', false);
      return;
    }

    setSearching(true);
    setSearchedOnce(true);
    setErrMsg('');
    try {
      const res = await api.searchMusic(q);
      if (res.error && (!res.results || res.results.length === 0)) {
        setErrMsg(res.error);
        setResults([]);
      } else {
        setResults(res.results || []);
      }
    } catch (err: any) {
      setErrMsg(err?.message || 'שגיאה בחיפוש');
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleAddPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newQuery.trim()) return;
    try {
      const res = await api.addMusicPreset({
        label: newLabel.trim(),
        query: newQuery.trim(),
        mediaType: 'playlist',
        radio: true
      });
      setPresets(res.presets);
      setNewLabel('');
      setNewQuery('');
      setShowAddPreset(false);
    } catch (err: any) {
      setErrMsg(err.message);
    }
  };

  const handleDeletePreset = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await api.deleteMusicPreset(id);
    setPresets(res.presets);
  };

  return (
    <div dir="rtl" className="h-full flex flex-col p-5 gap-4 overflow-hidden">
      {/* Top Page Header + Speaker Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center">
            <Music className="w-5 h-5 text-rose-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2.5">
              <span>YouTube Music · רמקולי Google</span>
              {haMode === 'demo' ? (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-normal">
                  Demo
                </span>
              ) : maDomain ? (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-normal">
                  Music Assistant ✓
                </span>
              ) : null}
            </h1>
          </div>
          {!googleAccount?.connected && !maDomain && maChecked && (
            <button
              onClick={onOpenSettings}
              className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-200 text-xs font-semibold flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>התחבר ל-Google</span>
            </button>
          )}
        </div>

        {/* Google Speaker Selector */}
        <div className="flex items-center gap-2 overflow-x-auto max-w-full">
          {orderedSpeakers.length === 0 ? (
            <span className="text-xs text-slate-400 px-3 py-2 rounded-xl bg-kiosk-surface border border-kiosk-border">
              לא נמצאו רמקולי Google
            </span>
          ) : (
            orderedSpeakers.map((sp) => {
              const selected = activeSpeaker?.entity_id === sp.entity_id;
              const spPlaying = sp.state === 'playing';
              const isMa = Boolean(
                maEntityIds.includes(sp.entity_id) ||
                  sp.attributes?.mass_player_type ||
                  sp.attributes?.active_queue !== undefined
              );
              const label =
                sp.attributes?.friendly_name?.split('·')[0]?.trim() || sp.entity_id;
              return (
                <button
                  key={sp.entity_id}
                  onClick={() => handleChooseSpeaker(sp.entity_id)}
                  className={`px-3.5 py-2.5 rounded-xl text-sm font-semibold border flex items-center gap-2 shrink-0 transition-colors ${
                    selected
                      ? 'bg-rose-500/20 border-rose-400 text-rose-100'
                      : 'bg-kiosk-surface hover:bg-kiosk-card border-kiosk-border text-slate-300'
                  }`}
                >
                  <Speaker className={`w-4 h-4 ${spPlaying ? 'text-emerald-400' : ''}`} />
                  <span>{label}</span>
                  {isMa && <span className="text-[10px] text-amber-300">MA</span>}
                  {spPlaying && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
                </button>
              );
            })
          )}
        </div>
      </div>

      {maChecked && !maDomain && !googleAccount?.connected && haMode !== 'demo' && (
        <div className="text-xs text-amber-200 bg-amber-500/15 border border-amber-500/40 rounded-xl px-4 py-2.5 shrink-0">
          ⚠ הקיוסק לא מזהה את אינטגרציית <strong>Music Assistant</strong> ב-Home Assistant.
          הוסף אותה ב-HA: <strong>Settings → Devices &amp; Services → Add Integration → Music Assistant</strong>.
        </div>
      )}

      {/* Main 2-Column Split Layout */}
      <div className="flex-1 grid grid-cols-12 gap-5 overflow-hidden">
        {/* Right/Primary Column (7 cols): Spacious Search & Song Picker */}
        <section className="col-span-12 lg:col-span-7 bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 flex flex-col gap-4 overflow-hidden">
          <form onSubmit={handleSearch} className="flex gap-2.5 shrink-0">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חפש שיר, זמר, פלייליסט או הדבק קישור YouTube Music..."
                className="w-full bg-kiosk-bg border border-kiosk-border rounded-2xl pr-12 pl-4 py-3.5 text-base text-slate-100 focus:outline-none focus:border-rose-400"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="px-5 py-3.5 rounded-2xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border text-base font-semibold text-slate-100 flex items-center gap-2 shrink-0 disabled:opacity-40"
            >
              {searching ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Search className="w-5 h-5" />
              )}
              <span>חפש</span>
            </button>
            <button
              type="button"
              disabled={playingNow || !query.trim()}
              onClick={() => handlePlayQuery(query, '', true)}
              className="px-5 py-3.5 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-base flex items-center gap-2 shrink-0 disabled:opacity-40"
            >
              {playingNow ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Radio className="w-5 h-5" />
              )}
              <span>נגן מיד</span>
            </button>
          </form>

          {statusMsg && (
            <div className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2.5 shrink-0">
              {statusMsg}
            </div>
          )}
          {errMsg && (
            <div className="text-sm text-rose-200 bg-rose-500/15 border border-rose-500/40 rounded-xl px-4 py-2.5 shrink-0">
              {errMsg}
            </div>
          )}

          {/* Full-Height Search Results */}
          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {results.length > 0 ? (
              results.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handlePlayQuery(r.uri, r.mediaType, true, r.title, r.videoId || '')}
                  className="w-full p-3 rounded-2xl bg-kiosk-card hover:bg-rose-500/15 border border-kiosk-border flex items-center justify-between gap-3.5 text-right transition-colors active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {r.image ? (
                      <img
                        src={
                          r.image.startsWith('/api/')
                            ? `./api/ha/media-proxy?path=${encodeURIComponent(r.image)}`
                            : r.image
                        }
                        alt=""
                        className="w-14 h-14 rounded-xl object-cover shrink-0 bg-kiosk-bg border border-kiosk-border"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                        <Music className="w-6 h-6 text-rose-400" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-base font-bold text-slate-100 truncate">{r.title}</div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">{r.subtitle}</div>
                    </div>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 flex items-center justify-center shrink-0">
                    <Play className="w-5 h-5" />
                  </div>
                </button>
              ))
            ) : searchedOnce && !searching ? (
              <div className="text-center py-16 text-slate-400">
                לא נמצאו תוצאות עבור &ldquo;{query}&rdquo;. נסה ללחוץ על <strong>נגן מיד</strong> או
                לחפש שם אחר.
              </div>
            ) : (
              <div className="space-y-5">
                {/* Personal YouTube Music Library Playlists */}
                {ytPlaylists.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-sm font-bold text-rose-300 flex items-center gap-2">
                      <ListMusic className="w-4 h-4" />
                      <span>הפלייליסטים שלך מ-YouTube Music</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ytPlaylists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => handlePlayQuery(pl.query, 'playlist', false, pl.label)}
                          className="p-3.5 rounded-2xl bg-kiosk-card hover:bg-rose-500/20 border border-kiosk-border flex items-center justify-between gap-3 text-right"
                        >
                          <span className="font-semibold text-sm text-slate-100 truncate">
                            {pl.label}
                          </span>
                          <Play className="w-4 h-4 text-rose-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick Kitchen Mixes / Custom Presets */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-200">
                      פלייליסטים ומיקסים מהירים למטבח
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddPreset((v) => !v)}
                      className="px-3 py-1.5 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border text-xs font-semibold text-rose-300 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>פלייליסט חדש</span>
                    </button>
                  </div>

                  {showAddPreset && (
                    <form
                      onSubmit={handleAddPreset}
                      className="flex flex-wrap gap-2 bg-kiosk-bg p-3 rounded-2xl border border-kiosk-border"
                    >
                      <input
                        type="text"
                        value={newLabel}
                        onChange={(e) => setNewLabel(e.target.value)}
                        placeholder="שם כפתור (למשל: עומר אדם)"
                        className="w-44 bg-kiosk-surface border border-kiosk-border rounded-xl px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={newQuery}
                        onChange={(e) => setNewQuery(e.target.value)}
                        placeholder="שם פלייליסט / אמן או קישור YouTube Music..."
                        className="flex-1 min-w-[180px] bg-kiosk-surface border border-kiosk-border rounded-xl px-3 py-2 text-sm"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-rose-500 text-white font-bold text-sm"
                      >
                        שמור
                      </button>
                    </form>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {presets.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => handlePlayQuery(p.query, p.mediaType, p.radio, p.label)}
                        className="cursor-pointer p-3.5 rounded-2xl bg-kiosk-card hover:bg-rose-500/20 border border-kiosk-border flex items-center justify-between gap-2 active:scale-[0.99]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Play className="w-4 h-4 text-rose-400 shrink-0" />
                          <span className="font-semibold text-sm text-slate-100 truncate">
                            {p.label}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeletePreset(p.id, e)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300"
                          title="מחק"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Left Column (5 cols): Big Now Playing + Giant Controls + Volume */}
        <section className="col-span-12 lg:col-span-5 bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 flex flex-col justify-between gap-5">
          {/* Large Album Art + Song Info */}
          <div className="flex flex-col items-center text-center gap-4 pt-2">
            {artworkSrc ? (
              <img
                src={artworkSrc}
                alt="Album art"
                className="w-44 h-44 rounded-3xl object-cover border border-kiosk-border shadow-2xl bg-kiosk-bg"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <div className="w-44 h-44 rounded-3xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center">
                <Disc3
                  className={`w-20 h-20 text-rose-400 ${isPlaying ? 'animate-spin' : ''}`}
                  style={{ animationDuration: '6s' }}
                />
              </div>
            )}

            <div className="w-full px-2">
              <div className="text-xl font-bold text-slate-100 line-clamp-2">
                {mediaTitle ||
                  (activeSpeaker
                    ? activeSpeaker.attributes?.friendly_name || activeSpeaker.entity_id
                    : 'בחר רמקול')}
              </div>
              <div className="text-sm text-slate-400 mt-1 truncate">
                {mediaArtist ||
                  (activeSpeaker?.state === 'paused' ? 'מושהה · Paused' : 'מוכן לניגון')}
              </div>
            </div>
          </div>

          {/* Giant Transport + Volume */}
          {activeSpeaker && (
            <div className="space-y-4">
              <div dir="ltr" className="grid grid-cols-4 gap-3">
                <button
                  onClick={() =>
                    onCallHa('media_player', 'media_previous_track', {
                      entity_id: activeSpeaker.entity_id
                    })
                  }
                  className="h-16 rounded-2xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center active:scale-95"
                  title="הקודם"
                >
                  <SkipBack className="w-7 h-7" />
                </button>
                <button
                  onClick={() =>
                    onCallHa('media_player', 'media_play_pause', {
                      entity_id: activeSpeaker.entity_id
                    })
                  }
                  className="h-16 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center active:scale-95 shadow-lg"
                  title={isPlaying ? 'השהה' : 'נגן'}
                >
                  {isPlaying ? <Pause className="w-8 h-8" /> : <Play className="w-8 h-8 ml-1" />}
                </button>
                <button
                  onClick={() =>
                    onCallHa('media_player', 'media_next_track', {
                      entity_id: activeSpeaker.entity_id
                    })
                  }
                  className="h-16 rounded-2xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center active:scale-95"
                  title="הבא"
                >
                  <SkipForward className="w-7 h-7" />
                </button>
                <button
                  onClick={() =>
                    onCallHa('media_player', 'media_stop', {
                      entity_id: activeSpeaker.entity_id
                    })
                  }
                  className="h-16 rounded-2xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border text-slate-400 flex items-center justify-center active:scale-95"
                  title="עצור"
                >
                  <Square className="w-6 h-6" />
                </button>
              </div>

              <div dir="ltr" className="flex items-center gap-3 bg-kiosk-card border border-kiosk-border rounded-2xl px-4 py-3">
                <button
                  onClick={() =>
                    onCallHa('media_player', 'volume_mute', {
                      entity_id: activeSpeaker.entity_id,
                      is_volume_muted: !isMuted
                    })
                  }
                  className="p-2 rounded-xl bg-kiosk-surface border border-kiosk-border text-slate-200"
                  title="השתק"
                >
                  {isMuted || volumeLevel === 0 ? (
                    <VolumeX className="w-5 h-5 text-rose-400" />
                  ) : (
                    <Volume2 className="w-5 h-5 text-slate-200" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={isMuted ? 0 : Math.round(volumeLevel * 100)}
                  onChange={(e) =>
                    onCallHa('media_player', 'volume_set', {
                      entity_id: activeSpeaker.entity_id,
                      volume_level: Number(e.target.value) / 100
                    })
                  }
                  className="kiosk-slider flex-1"
                />
                <span className="text-sm font-mono font-bold text-slate-300 w-11 text-right">
                  {isMuted ? '0%' : `${Math.round(volumeLevel * 100)}%`}
                </span>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

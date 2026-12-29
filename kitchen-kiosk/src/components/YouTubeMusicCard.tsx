import React, { useEffect, useMemo, useState } from 'react';
import {
  Disc3,
  Loader2,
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
import type { HaEntity, MusicPreset, MusicSearchResult } from '../types';
import { api } from '../lib/api';

interface YouTubeMusicCardProps {
  haMode: string;
  speakers: HaEntity[];
  defaultSpeakerId: string;
  onSelectDefaultSpeaker: (entityId: string) => void;
  onCallHa: (domain: string, service: string, payload: Record<string, any>) => void;
  onStatesUpdated: (states: HaEntity[]) => void;
}

export const YouTubeMusicCard: React.FC<YouTubeMusicCardProps> = ({
  haMode,
  speakers,
  defaultSpeakerId,
  onSelectDefaultSpeaker,
  onCallHa,
  onStatesUpdated
}) => {
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>(defaultSpeakerId);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [playingNow, setPlayingNow] = useState(false);
  const [results, setResults] = useState<MusicSearchResult[]>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Editable 1-tap kitchen mixes / playlists
  const [presets, setPresets] = useState<MusicPreset[]>([]);
  const [showAddPreset, setShowAddPreset] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newQuery, setNewQuery] = useState('');

  useEffect(() => {
    api
      .getMusicPresets()
      .then((res) => setPresets(res.presets || []))
      .catch(() => {});
  }, []);

  // Keep selected speaker valid & synced with default
  useEffect(() => {
    if (defaultSpeakerId && speakers.some((s) => s.entity_id === defaultSpeakerId)) {
      setSelectedSpeakerId(defaultSpeakerId);
      return;
    }
    if (selectedSpeakerId && speakers.some((s) => s.entity_id === selectedSpeakerId)) {
      return;
    }
    const playing = speakers.find((s) => s.state === 'playing');
    const first = playing || speakers[0];
    if (first) setSelectedSpeakerId(first.entity_id);
  }, [speakers, defaultSpeakerId, selectedSpeakerId]);

  useEffect(() => {
    if (!statusMsg) return;
    const t = setTimeout(() => setStatusMsg(''), 4000);
    return () => clearTimeout(t);
  }, [statusMsg]);

  const activeSpeaker = useMemo(
    () => speakers.find((s) => s.entity_id === selectedSpeakerId) || speakers[0] || null,
    [speakers, selectedSpeakerId]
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
    displayLabel?: string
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
        radioMode
      });
      if (res.states) onStatesUpdated(res.states);
      setStatusMsg(
        `▶ מנגן "${displayLabel || q}" ב-${
          activeSpeaker.attributes?.friendly_name || activeSpeaker.entity_id
        }`
      );
      setResults([]);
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

    // If user pasted a direct YouTube Music URL, play it right away!
    if (/^https?:\/\//i.test(q)) {
      await handlePlayQuery(q, 'playlist', false);
      return;
    }

    setSearching(true);
    setErrMsg('');
    try {
      const res = await api.searchMusic(q);
      if (res.results && res.results.length > 0) {
        setResults(res.results);
      } else {
        // Fallback: start playing directly via Music Assistant / Google Speaker
        await handlePlayQuery(q, 'track', true);
      }
    } catch (err: any) {
      setErrMsg(err?.message || 'שגיאה בחיפוש');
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
    <section
      dir="rtl"
      className="col-span-12 lg:col-span-7 bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 flex flex-col gap-4"
    >
      {/* Header + Google Speaker Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center">
            <Music className="w-5 h-5 text-rose-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold leading-tight flex items-center gap-2">
              <span>YouTube Music · רמקולי Google</span>
              {haMode === 'demo' && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-normal">
                  Demo
                </span>
              )}
            </h2>
          </div>
        </div>

        {/* Google Speaker Selector Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
          {speakers.length === 0 ? (
            <span className="text-xs text-slate-400 px-3 py-1.5 rounded-xl bg-kiosk-card border border-kiosk-border">
              לא נמצאו רמקולי media_player
            </span>
          ) : (
            speakers.map((sp) => {
              const selected = activeSpeaker?.entity_id === sp.entity_id;
              const spPlaying = sp.state === 'playing';
              const label =
                sp.attributes?.friendly_name?.split('·')[0]?.trim() || sp.entity_id;
              return (
                <button
                  key={sp.entity_id}
                  onClick={() => handleChooseSpeaker(sp.entity_id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 shrink-0 transition-colors ${
                    selected
                      ? 'bg-rose-500/20 border-rose-400 text-rose-100'
                      : 'bg-kiosk-card hover:bg-kiosk-cardHover border-kiosk-border text-slate-300'
                  }`}
                >
                  <Speaker className={`w-3.5 h-3.5 ${spPlaying ? 'text-emerald-400' : ''}`} />
                  <span>{label}</span>
                  {spPlaying && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Now Playing + Touch Transport + Volume */}
      <div className="bg-kiosk-card border border-kiosk-border rounded-2xl p-4 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap">
          {/* Artwork & Track Info */}
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            {artworkSrc ? (
              <img
                src={artworkSrc}
                alt="Album art"
                className="w-16 h-16 rounded-xl object-cover border border-kiosk-border shrink-0 bg-kiosk-bg"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <Disc3
                  className={`w-8 h-8 text-rose-400 ${isPlaying ? 'animate-spin' : ''}`}
                  style={{ animationDuration: '6s' }}
                />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="text-base font-bold text-slate-100 truncate">
                {mediaTitle ||
                  (activeSpeaker
                    ? `${activeSpeaker.attributes?.friendly_name || activeSpeaker.entity_id}`
                    : 'בחר רמקול לניגון')}
              </div>
              <div className="text-xs text-slate-400 truncate mt-0.5">
                {mediaArtist ||
                  (activeSpeaker?.state === 'paused'
                    ? 'מושהה · Paused'
                    : 'מוכן לניגון מ-YouTube Music')}
              </div>
            </div>
          </div>

          {/* Big Touch Transport Controls */}
          {activeSpeaker && (
            <div dir="ltr" className="flex items-center gap-2 shrink-0">
              <button
                onClick={() =>
                  onCallHa('media_player', 'media_previous_track', {
                    entity_id: activeSpeaker.entity_id
                  })
                }
                className="w-12 h-12 rounded-xl bg-kiosk-surface hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center active:scale-95"
                title="הקודם"
              >
                <SkipBack className="w-5 h-5" />
              </button>

              <button
                onClick={() =>
                  onCallHa('media_player', 'media_play_pause', {
                    entity_id: activeSpeaker.entity_id
                  })
                }
                className="w-14 h-12 rounded-xl bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center active:scale-95 shadow-lg"
                title={isPlaying ? 'השהה' : 'נגן'}
              >
                {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
              </button>

              <button
                onClick={() =>
                  onCallHa('media_player', 'media_next_track', {
                    entity_id: activeSpeaker.entity_id
                  })
                }
                className="w-12 h-12 rounded-xl bg-kiosk-surface hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center active:scale-95"
                title="הבא"
              >
                <SkipForward className="w-5 h-5" />
              </button>

              <button
                onClick={() =>
                  onCallHa('media_player', 'media_stop', {
                    entity_id: activeSpeaker.entity_id
                  })
                }
                className="w-11 h-12 rounded-xl bg-kiosk-surface hover:bg-kiosk-cardHover border border-kiosk-border text-slate-400 flex items-center justify-center active:scale-95"
                title="עצור"
              >
                <Square className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Volume Slider */}
        {activeSpeaker && (
          <div dir="ltr" className="flex items-center gap-3 pt-2 border-t border-kiosk-border/60">
            <button
              onClick={() =>
                onCallHa('media_player', 'volume_mute', {
                  entity_id: activeSpeaker.entity_id,
                  is_volume_muted: !isMuted
                })
              }
              className="p-2 rounded-lg bg-kiosk-surface border border-kiosk-border text-slate-300"
              title="השתק"
            >
              {isMuted || volumeLevel === 0 ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-slate-300" />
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
            <span className="text-xs font-mono text-slate-400 w-9 text-right">
              {isMuted ? '0%' : `${Math.round(volumeLevel * 100)}%`}
            </span>
          </div>
        )}
      </div>

      {/* YouTube Music Search & Instant Play */}
      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חפש שיר, אמן, פלייליסט או הדבק קישור YouTube Music..."
            className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl pr-10 pl-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-rose-400"
          />
        </div>
        <button
          type="submit"
          disabled={searching || !query.trim()}
          className="px-4 py-2.5 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border text-sm font-semibold text-slate-200 flex items-center gap-1.5 shrink-0 disabled:opacity-40"
        >
          {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>חפש</span>
        </button>
        <button
          type="button"
          disabled={playingNow || !query.trim()}
          onClick={() => handlePlayQuery(query, '', true)}
          className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm flex items-center gap-1.5 shrink-0 disabled:opacity-40"
        >
          {playingNow ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Radio className="w-4 h-4" />
          )}
          <span>נגן</span>
        </button>
      </form>

      {/* Search Results Dropdown */}
      {results.length > 0 && (
        <div className="bg-kiosk-bg border border-kiosk-border rounded-2xl p-2.5 space-y-1.5 max-h-48 overflow-y-auto">
          <div className="flex items-center justify-between px-2 pb-1">
            <span className="text-xs text-slate-400">תוצאות YouTube Music (לחץ לניגון):</span>
            <button
              type="button"
              onClick={() => setResults([])}
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              סגור ✕
            </button>
          </div>
          {results.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => handlePlayQuery(r.uri, r.mediaType, true, r.title)}
              className="w-full px-3 py-2.5 rounded-xl bg-kiosk-card hover:bg-rose-500/20 border border-kiosk-border flex items-center justify-between gap-3 text-right"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100 truncate">{r.title}</div>
                <div className="text-xs text-slate-400 truncate">{r.subtitle}</div>
              </div>
              <Play className="w-4 h-4 text-rose-400 shrink-0" />
            </button>
          ))}
        </div>
      )}

      {statusMsg && (
        <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2">
          {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="text-xs text-rose-200 bg-rose-500/15 border border-rose-500/40 rounded-xl px-3.5 py-2">
          {errMsg}
        </div>
      )}

      {/* 1-Tap Favorite YouTube Music Presets */}
      <div className="pt-1 border-t border-kiosk-border/70 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {presets.map((p) => (
            <div
              key={p.id}
              onClick={() => handlePlayQuery(p.query, p.mediaType, p.radio, p.label)}
              className="group cursor-pointer flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-kiosk-card hover:bg-rose-500/20 border border-kiosk-border text-sm font-medium text-slate-200 active:scale-[0.98]"
            >
              <Play className="w-3.5 h-3.5 text-rose-400" />
              <span>{p.label}</span>
              <button
                type="button"
                onClick={(e) => handleDeletePreset(p.id, e)}
                className="mr-1 p-0.5 rounded text-slate-500 hover:text-rose-300"
                title="מחק"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setShowAddPreset((v) => !v)}
            className="px-3 py-2 rounded-xl bg-kiosk-bg hover:bg-kiosk-card border border-dashed border-kiosk-border text-xs font-semibold text-slate-400 hover:text-rose-300 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>פלייליסט חדש</span>
          </button>
        </div>

        {showAddPreset && (
          <form onSubmit={handleAddPreset} className="flex flex-wrap gap-2 pt-1">
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="שם כפתור (למשל: עומר אדם)"
              className="w-44 bg-kiosk-bg border border-kiosk-border rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={newQuery}
              onChange={(e) => setNewQuery(e.target.value)}
              placeholder="שם פלייליסט / אמן או קישור YouTube Music..."
              className="flex-1 min-w-[180px] bg-kiosk-bg border border-kiosk-border rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-500 text-white font-bold text-xs"
            >
              שמור
            </button>
          </form>
        )}
      </div>
    </section>
  );
};

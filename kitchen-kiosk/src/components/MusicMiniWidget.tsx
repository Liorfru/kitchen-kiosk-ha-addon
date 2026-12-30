import React, { useMemo } from 'react';
import {
  Disc3,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Speaker,
  Volume2,
  VolumeX
} from 'lucide-react';
import type { HaEntity } from '../types';

interface MusicMiniWidgetProps {
  speakers: HaEntity[];
  defaultSpeakerId: string;
  onSelectDefaultSpeaker: (entityId: string) => void;
  onCallHa: (domain: string, service: string, payload: Record<string, any>) => void;
  onOpenMusicPage: () => void;
}

/**
 * Compact Main-Page Music Remote Widget with giant touch buttons for
 * Previous, Play/Pause, Next, and Mute + quick link to the full Music page.
 */
export const MusicMiniWidget: React.FC<MusicMiniWidgetProps> = ({
  speakers,
  defaultSpeakerId,
  onSelectDefaultSpeaker,
  onCallHa,
  onOpenMusicPage
}) => {
  const orderedSpeakers = useMemo(() => {
    const maOnly = speakers.filter(
      (s) => s.attributes?.mass_player_type || s.attributes?.active_queue !== undefined
    );
    return maOnly.length > 0 ? maOnly : speakers;
  }, [speakers]);

  const activeSpeaker = useMemo(() => {
    return (
      orderedSpeakers.find((s) => s.entity_id === defaultSpeakerId) ||
      orderedSpeakers.find((s) => s.state === 'playing') ||
      orderedSpeakers[0] ||
      null
    );
  }, [orderedSpeakers, defaultSpeakerId]);

  const isPlaying = activeSpeaker?.state === 'playing';
  const isMuted = Boolean(activeSpeaker?.attributes?.is_volume_muted);
  const volumeLevel =
    typeof activeSpeaker?.attributes?.volume_level === 'number'
      ? activeSpeaker.attributes.volume_level
      : 0.45;
  const mediaTitle = activeSpeaker?.attributes?.media_title || '';
  const mediaArtist =
    activeSpeaker?.attributes?.media_artist ||
    activeSpeaker?.attributes?.media_album_name ||
    '';
  const rawPic = activeSpeaker?.attributes?.entity_picture || '';
  const artworkSrc = rawPic ? `./api/ha/media-proxy?path=${encodeURIComponent(rawPic)}` : '';

  const speakerLabel =
    activeSpeaker?.attributes?.friendly_name?.split('·')[0]?.trim() ||
    activeSpeaker?.entity_id ||
    'רמקול';

  const cycleSpeaker = () => {
    if (orderedSpeakers.length < 2 || !activeSpeaker) return;
    const idx = orderedSpeakers.findIndex((s) => s.entity_id === activeSpeaker.entity_id);
    const next = orderedSpeakers[(idx + 1) % orderedSpeakers.length];
    if (next) onSelectDefaultSpeaker(next.entity_id);
  };

  return (
    <div dir="rtl" className="h-full flex flex-col justify-between gap-3">
      {/* Top Header: Speaker switcher + Open Full Music Page */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center shrink-0">
            <Music className="w-4 h-4 text-rose-400" />
          </div>
          {orderedSpeakers.length > 1 ? (
            <button
              onClick={cycleSpeaker}
              className="px-2.5 py-1 rounded-lg bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border text-xs font-semibold text-slate-200 flex items-center gap-1.5 truncate"
              title="לחץ להחלפת רמקול"
            >
              <Speaker className={`w-3.5 h-3.5 shrink-0 ${isPlaying ? 'text-emerald-400' : 'text-slate-400'}`} />
              <span className="truncate">{speakerLabel}</span>
            </button>
          ) : (
            <span className="text-sm font-bold text-slate-200 truncate">{speakerLabel}</span>
          )}
        </div>

        <button
          onClick={onOpenMusicPage}
          className="text-xs px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 font-semibold shrink-0"
        >
          חיפוש שירים ←
        </button>
      </div>

      {/* Now Playing Compact Row (tap opens full Music page) */}
      <button
        onClick={onOpenMusicPage}
        className="flex items-center gap-3 bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border rounded-2xl p-2.5 text-right transition-colors"
      >
        {artworkSrc ? (
          <img
            src={artworkSrc}
            alt="Album art"
            className="w-12 h-12 rounded-xl object-cover border border-kiosk-border shrink-0 bg-kiosk-bg"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        ) : (
          <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
            <Disc3
              className={`w-6 h-6 text-rose-400 ${isPlaying ? 'animate-spin' : ''}`}
              style={{ animationDuration: '6s' }}
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-slate-100 truncate">
            {mediaTitle || 'YouTube Music'}
          </div>
          <div className="text-xs text-slate-400 truncate mt-0.5">
            {mediaArtist || (activeSpeaker ? 'לחץ לבחירת שיר או פלייליסט' : 'לא נמצא רמקול')}
          </div>
        </div>
      </button>

      {/* GIANT Touch Buttons: Previous | Play/Pause | Next | Mute + Volume Control */}
      {activeSpeaker && (
        <div className="space-y-2.5">
          <div dir="ltr" className="grid grid-cols-4 gap-2.5">
            <button
              onClick={() =>
                onCallHa('media_player', 'media_previous_track', {
                  entity_id: activeSpeaker.entity_id
                })
              }
              className="h-14 rounded-2xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex flex-col items-center justify-center gap-0.5 active:scale-95 text-slate-100"
              title="שיר קודם"
            >
              <SkipBack className="w-5 h-5" />
              <span className="text-[10px] text-slate-400 font-medium">הקודם</span>
            </button>

            <button
              onClick={() =>
                onCallHa('media_player', 'media_play_pause', {
                  entity_id: activeSpeaker.entity_id
                })
              }
              className="h-14 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white flex flex-col items-center justify-center gap-0.5 active:scale-95 shadow-lg"
              title={isPlaying ? 'השהה' : 'נגן'}
            >
              {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
              <span className="text-[10px] font-bold">{isPlaying ? 'השהה' : 'נגן'}</span>
            </button>

            <button
              onClick={() =>
                onCallHa('media_player', 'media_next_track', {
                  entity_id: activeSpeaker.entity_id
                })
              }
              className="h-14 rounded-2xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex flex-col items-center justify-center gap-0.5 active:scale-95 text-slate-100"
              title="שיר הבא"
            >
              <SkipForward className="w-5 h-5" />
              <span className="text-[10px] text-slate-400 font-medium">הבא</span>
            </button>

            <button
              onClick={() =>
                onCallHa('media_player', 'volume_mute', {
                  entity_id: activeSpeaker.entity_id,
                  is_volume_muted: !isMuted
                })
              }
              className={`h-14 rounded-2xl border flex flex-col items-center justify-center gap-0.5 active:scale-95 ${
                isMuted
                  ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                  : 'bg-kiosk-card hover:bg-kiosk-cardHover border-kiosk-border text-slate-100'
              }`}
              title="השתק"
            >
              {isMuted || volumeLevel === 0 ? (
                <VolumeX className="w-5 h-5 text-rose-400" />
              ) : (
                <Volume2 className="w-5 h-5" />
              )}
              <span className="text-[10px] text-slate-400 font-medium">
                {isMuted ? 'מושתק' : 'מיוט'}
              </span>
            </button>
          </div>

          {/* Touch Volume Bar (- / Slider / + / %) */}
          <div
            dir="ltr"
            className="flex items-center gap-2 bg-kiosk-card border border-kiosk-border rounded-xl px-2.5 py-2"
          >
            <button
              onClick={() =>
                onCallHa('media_player', 'volume_set', {
                  entity_id: activeSpeaker.entity_id,
                  volume_level: Math.max(0, Math.round((volumeLevel - 0.05) * 100) / 100)
                })
              }
              className="w-8 h-8 rounded-lg bg-kiosk-surface hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center text-slate-200 active:scale-95 shrink-0"
              title="הנמך ווליום"
            >
              <Minus className="w-4 h-4" />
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

            <button
              onClick={() =>
                onCallHa('media_player', 'volume_set', {
                  entity_id: activeSpeaker.entity_id,
                  volume_level: Math.min(1, Math.round((volumeLevel + 0.05) * 100) / 100)
                })
              }
              className="w-8 h-8 rounded-lg bg-kiosk-surface hover:bg-kiosk-cardHover border border-kiosk-border flex items-center justify-center text-slate-200 active:scale-95 shrink-0"
              title="הגבר ווליום"
            >
              <Plus className="w-4 h-4" />
            </button>

            <span className="text-xs font-mono font-bold text-slate-300 w-9 text-right shrink-0">
              {isMuted ? '0%' : `${Math.round(volumeLevel * 100)}%`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

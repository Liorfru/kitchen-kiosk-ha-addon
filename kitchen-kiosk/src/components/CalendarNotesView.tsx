import React, { useState } from 'react';
import { Calendar, Plus, StickyNote, Trash2 } from 'lucide-react';
import type { FamilyNote, LocalCalendarEvent } from '../types';
import { api } from '../lib/api';

interface CalendarNotesViewProps {
  notes: FamilyNote[];
  localEvents: LocalCalendarEvent[];
  haEvents: any[];
  onRefresh: () => void;
}

export const CalendarNotesView: React.FC<CalendarNotesViewProps> = ({
  notes,
  localEvents,
  haEvents,
  onRefresh
}) => {
  const [noteText, setNoteText] = useState('');
  const [noteColor, setNoteColor] = useState<FamilyNote['color']>('amber');

  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evTime, setEvTime] = useState('18:00');

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    await api.addFamilyNote(noteText.trim(), noteColor);
    setNoteText('');
    onRefresh();
  };

  const handleDeleteNote = async (id: string) => {
    await api.deleteFamilyNote(id);
    onRefresh();
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    await api.addFamilyEvent({
      title: evTitle.trim(),
      date: evDate,
      startTime: evTime,
      endTime: '',
      calendar: 'משפחה'
    });
    setEvTitle('');
    onRefresh();
  };

  const handleDeleteEvent = async (id: string) => {
    await api.deleteFamilyEvent(id);
    onRefresh();
  };

  const mergedEvents = [
    ...localEvents.map((e) => ({
      id: e.id,
      title: e.title,
      date: e.date,
      time: e.startTime,
      calendar: e.calendar,
      source: 'local' as const
    })),
    ...haEvents.map((e) => ({
      id: e.id,
      title: e.title,
      date: String(e.start || '').slice(0, 10),
      time: String(e.start || '').includes('T') ? String(e.start).slice(11, 16) : 'כל היום',
      calendar: e.calendar || 'Home Assistant',
      source: 'ha' as const
    }))
  ].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const noteColors: Record<FamilyNote['color'], string> = {
    amber: 'bg-amber-500/15 border-amber-500/40 text-amber-100',
    teal: 'bg-teal-500/15 border-teal-500/40 text-teal-100',
    rose: 'bg-rose-500/15 border-rose-500/40 text-rose-100',
    indigo: 'bg-indigo-500/15 border-indigo-500/40 text-indigo-100'
  };

  return (
    <div dir="rtl" className="h-full overflow-y-auto p-5">
      <div className="grid grid-cols-12 gap-5">
        {/* Family Calendar (7 cols) */}
        <section className="col-span-12 lg:col-span-7 bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold flex items-center gap-2">
              <Calendar className="w-6 h-6 text-indigo-400" />
              <span>יומן משפחתי · Family Calendar</span>
            </h1>
            <span className="text-xs text-slate-400">
              {haEvents.length > 0 ? 'מסונכרן עם Home Assistant + מקומי' : 'אירועים קרובים'}
            </span>
          </div>

          <form onSubmit={handleAddEvent} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="הוסף אירוע משפחתי..."
              className="flex-1 min-w-[180px] bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm"
            />
            <input
              type="date"
              value={evDate}
              onChange={(e) => setEvDate(e.target.value)}
              className="bg-kiosk-bg border border-kiosk-border rounded-xl px-3 py-2.5 text-sm font-mono"
            />
            <input
              type="time"
              value={evTime}
              onChange={(e) => setEvTime(e.target.value)}
              className="bg-kiosk-bg border border-kiosk-border rounded-xl px-3 py-2.5 text-sm font-mono"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-sm flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> הוסף
            </button>
          </form>

          <div className="space-y-2.5">
            {mergedEvents.length === 0 ? (
              <div className="text-center py-10 text-slate-400">אין אירועים מתוכננים.</div>
            ) : (
              mergedEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="bg-kiosk-card border border-kiosk-border rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="bg-indigo-500/15 border border-indigo-500/30 rounded-xl px-3 py-1.5 text-center shrink-0">
                      <div className="text-xs font-mono text-indigo-300">{ev.date}</div>
                      <div className="text-sm font-mono font-bold text-indigo-100">{ev.time}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-base text-slate-100 truncate">
                        {ev.title}
                      </div>
                      <div className="text-xs text-slate-400">{ev.calendar}</div>
                    </div>
                  </div>

                  {ev.source === 'local' && (
                    <button
                      onClick={() => handleDeleteEvent(ev.id)}
                      className="p-2.5 rounded-xl bg-kiosk-surface hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Fridge Sticky Notes (5 cols) */}
        <section className="col-span-12 lg:col-span-5 bg-kiosk-surface border border-kiosk-border rounded-2xl p-5 space-y-4">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <StickyNote className="w-6 h-6 text-amber-400" />
            <span>לוח פתקים למקרר</span>
          </h2>

          <form onSubmit={handleAddNote} className="space-y-2.5">
            <textarea
              rows={2}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="השאירו פתק למשפחה..."
              className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl p-3 text-sm"
            />
            <div className="flex items-center justify-between">
              <div className="flex gap-2">
                {(['amber', 'teal', 'rose', 'indigo'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNoteColor(c)}
                    className={`w-7 h-7 rounded-full border-2 ${
                      c === 'amber'
                        ? 'bg-amber-400'
                        : c === 'teal'
                          ? 'bg-teal-400'
                          : c === 'rose'
                            ? 'bg-rose-400'
                            : 'bg-indigo-400'
                    } ${noteColor === c ? 'border-white scale-110' : 'border-transparent opacity-60'}`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm"
              >
                הדבק פתק
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {notes.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl p-4 border flex items-start justify-between gap-3 ${
                  noteColors[n.color] || noteColors.amber
                }`}
              >
                <p className="text-base leading-relaxed whitespace-pre-wrap">{n.text}</p>
                <button
                  onClick={() => handleDeleteNote(n.id)}
                  className="p-2 rounded-xl bg-black/20 hover:bg-black/40 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

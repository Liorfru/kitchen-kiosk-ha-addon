import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react';
import type { HaEntity } from '../types';

interface EntityPickerProps {
  entities: HaEntity[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
}

const SUPPORTED_DOMAINS = new Set([
  'light',
  'switch',
  'climate',
  'cover',
  'scene',
  'script',
  'fan',
  'input_boolean',
  'lock',
  'media_player',
  'sensor',
  'binary_sensor'
]);

const DOMAIN_FILTERS: Array<{ id: string; label: string; domains: string[] }> = [
  { id: 'all', label: 'הכל', domains: [] },
  { id: 'light', label: 'תאורה', domains: ['light'] },
  { id: 'switch', label: 'מתגים', domains: ['switch', 'input_boolean'] },
  { id: 'climate', label: 'מיזוג', domains: ['climate'] },
  { id: 'cover', label: 'תריסים ומנעולים', domains: ['cover', 'lock'] },
  { id: 'scene', label: 'תרחישים', domains: ['scene', 'script'] },
  { id: 'sensor', label: 'חיישנים', domains: ['sensor', 'binary_sensor'] },
  { id: 'other', label: 'מאוורר / מדיה', domains: ['fan', 'media_player'] }
];

export const EntityPicker: React.FC<EntityPickerProps> = ({
  entities,
  selectedIds,
  onChange
}) => {
  const [query, setQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState('all');

  const entityMap = useMemo(() => {
    const map = new Map<string, HaEntity>();
    for (const e of entities) map.set(e.entity_id, e);
    return map;
  }, [entities]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filterDef = DOMAIN_FILTERS.find((f) => f.id === domainFilter);
    return entities
      .filter((e) => {
        const domain = e.entity_id.split('.')[0];
        if (!SUPPORTED_DOMAINS.has(domain)) return false;
        if (filterDef && filterDef.domains.length > 0 && !filterDef.domains.includes(domain)) {
          return false;
        }
        if (!q) return true;
        const name = String(e.attributes?.friendly_name || '').toLowerCase();
        return name.includes(q) || e.entity_id.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aSel = selectedSet.has(a.entity_id) ? 0 : 1;
        const bSel = selectedSet.has(b.entity_id) ? 0 : 1;
        if (aSel !== bSel) return aSel - bSel;
        const aName = String(a.attributes?.friendly_name || a.entity_id);
        const bName = String(b.attributes?.friendly_name || b.entity_id);
        return aName.localeCompare(bName);
      });
  }, [entities, query, domainFilter, selectedSet]);

  const toggleEntity = (entityId: string) => {
    if (selectedSet.has(entityId)) {
      onChange(selectedIds.filter((id) => id !== entityId));
    } else {
      onChange([...selectedIds, entityId]);
    }
  };

  const moveEntity = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= selectedIds.length) return;
    const next = [...selectedIds];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  return (
    <div dir="rtl" className="space-y-4">
      {/* Selected entities ordered strip */}
      <div className="bg-kiosk-bg border border-kiosk-border rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-sm font-bold text-amber-300 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4" />
            <span>
              נבחרו לדף הראשי ({selectedIds.length}
              {selectedIds.length === 0 ? ' — מצב אוטומטי' : ''})
            </span>
          </div>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="px-3 py-1.5 rounded-lg bg-kiosk-card hover:bg-rose-500/20 border border-kiosk-border text-xs text-slate-300 hover:text-rose-200 flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>אפס לאוטומטי</span>
            </button>
          )}
        </div>

        {selectedIds.length === 0 ? (
          <p className="text-xs text-slate-400">
            כרגע הדף הראשי מציג אביזרים אוטומטית. בחר למטה את התאורה, המזגנים, המתגים, התריסים,
            התרחישים או החיישנים שתרצה לראות בדף הראשי — ובאיזה סדר.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-52 overflow-y-auto">
            {selectedIds.map((id, idx) => {
              const ent = entityMap.get(id);
              const name = ent?.attributes?.friendly_name || id;
              const domain = id.split('.')[0];
              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-2 bg-kiosk-card border border-kiosk-border rounded-xl px-3 py-2"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="text-xs font-mono text-amber-400 w-5">{idx + 1}.</span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-100 truncate">{name}</div>
                      <div dir="ltr" className="text-[11px] font-mono text-slate-400 truncate">
                        {id} · {domain}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveEntity(idx, -1)}
                      className="p-1.5 rounded-lg bg-kiosk-surface border border-kiosk-border text-slate-300 disabled:opacity-30"
                      title="הזז למעלה"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === selectedIds.length - 1}
                      onClick={() => moveEntity(idx, 1)}
                      className="p-1.5 rounded-lg bg-kiosk-surface border border-kiosk-border text-slate-300 disabled:opacity-30"
                      title="הזז למטה"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleEntity(id)}
                      className="p-1.5 rounded-lg bg-kiosk-surface hover:bg-rose-500/20 border border-kiosk-border text-slate-400 hover:text-rose-300"
                      title="הסר"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Search & Domain Filter */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חפש אביזר לפי שם או entity_id (למשל מטבח, light.living, climate)..."
            className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl pr-10 pl-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {DOMAIN_FILTERS.map((f) => (
            <button
              type="button"
              key={f.id}
              onClick={() => setDomainFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border shrink-0 ${
                domainFilter === f.id
                  ? 'bg-teal-500/20 border-teal-400 text-teal-200'
                  : 'bg-kiosk-bg border-kiosk-border text-slate-400 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Available Entities Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-1">
        {filtered.slice(0, 120).map((ent) => {
          const checked = selectedSet.has(ent.entity_id);
          const name = ent.attributes?.friendly_name || ent.entity_id;
          const unit = ent.attributes?.unit_of_measurement || '';
          return (
            <button
              type="button"
              key={ent.entity_id}
              onClick={() => toggleEntity(ent.entity_id)}
              className={`p-3 rounded-xl border text-right flex items-center justify-between gap-2.5 transition-colors ${
                checked
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-50'
                  : 'bg-kiosk-card hover:bg-kiosk-cardHover border-kiosk-border text-slate-200'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                    checked
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'border-slate-500'
                  }`}
                >
                  {checked && <Check className="w-4 h-4 stroke-[3]" />}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{name}</div>
                  <div dir="ltr" className="text-[11px] font-mono text-slate-400 truncate">
                    {ent.entity_id}
                  </div>
                </div>
              </div>
              <span className="text-xs font-mono text-slate-400 shrink-0">
                {ent.state}
                {unit}
              </span>
            </button>
          );
        })}

        {filtered.length === 0 && (
          <div className="col-span-full text-center py-8 text-xs text-slate-400">
            לא נמצאו אביזרים תואמים ב-Home Assistant.
          </div>
        )}
      </div>
    </div>
  );
};

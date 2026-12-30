import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChefHat,
  Clock,
  Cloud,
  CloudOff,
  Edit3,
  ExternalLink,
  Instagram,
  Link2,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShoppingCart,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Users,
  Wand2,
  X
} from 'lucide-react';
import type { Recipe } from '../types';
import { api } from '../lib/api';
import {
  extractTimersFromStep,
  isHebrewText,
  scaleIngredientLine
} from '../lib/kitchenUtils';

interface RecipesViewProps {
  recipes: Recipe[];
  recipeSyncStatus: { mode: string; lastSyncAt: number; error: string };
  selectedRecipe: Recipe | null;
  onSelectRecipe: (recipe: Recipe | null) => void;
  onRecipesChanged: () => void;
  onSyncRecipesNow: () => Promise<void>;
  onAddIngredientsToShopping: (ingredients: string[], recipeTitle: string) => number;
  onStartTimer: (label: string, seconds: number) => void;
}

const RECIPE_TAGS = [
  'הכל',
  'מועדפים',
  'אינסטגרם',
  'ארוחת ערב',
  'מהיר',
  'קינוחים',
  'מאפים',
  'סלטים'
];

export const RecipesView: React.FC<RecipesViewProps> = ({
  recipes,
  recipeSyncStatus,
  selectedRecipe,
  onSelectRecipe,
  onRecipesChanged,
  onSyncRecipesNow,
  onAddIngredientsToShopping,
  onStartTimer
}) => {
  const [search, setSearch] = useState('');
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [activeTag, setActiveTag] = useState('הכל');
  const [showEditor, setShowEditor] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrInfo, setQrInfo] = useState<{ url: string; qrDataUrl: string } | null>(null);

  // Cooking Mode local state
  const [scaleFactor, setScaleFactor] = useState(1);
  const [checkedIngredients, setCheckedIngredients] = useState<Set<number>>(new Set());
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [showEmbed, setShowEmbed] = useState(true);
  const [toastMsg, setToastMsg] = useState('');

  // Editor form state
  const [formUrl, setFormUrl] = useState('');
  const [formCaption, setFormCaption] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formAuthor, setFormAuthor] = useState('');
  const [formServings, setFormServings] = useState(4);
  const [formPrep, setFormPrep] = useState(0);
  const [formCook, setFormCook] = useState(0);
  const [formTags, setFormTags] = useState<string[]>(['אינסטגרם']);
  const [formIngredientsText, setFormIngredientsText] = useState('');
  const [formStepsText, setFormStepsText] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formSourceType, setFormSourceType] = useState<Recipe['sourceType']>('instagram');
  const [formEmbedUrl, setFormEmbedUrl] = useState('');
  const [formShortcode, setFormShortcode] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [autoExtractingView, setAutoExtractingView] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editorMsg, setEditorMsg] = useState('');

  useEffect(() => {
    setScaleFactor(1);
    setCheckedIngredients(new Set());
    setCompletedSteps(new Set());
    setActiveStepIdx(0);
    setShowEmbed(true);
  }, [selectedRecipe?.id]);

  // Keep screen awake while in Cooking Mode on supported Android Chrome/WebView
  useEffect(() => {
    if (!selectedRecipe) return;
    let wakeLock: any = null;
    if ('wakeLock' in navigator) {
      (navigator as any).wakeLock
        .request('screen')
        .then((wl: any) => {
          wakeLock = wl;
        })
        .catch(() => {});
    }
    return () => {
      wakeLock?.release?.().catch?.(() => {});
    };
  }, [selectedRecipe]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(''), 4000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const openQr = async () => {
    setShowQrModal(true);
    try {
      const info = await api.getQuickAddQr();
      setQrInfo(info);
    } catch {
      setQrInfo(null);
    }
  };

  const openAddModal = () => {
    setEditingRecipe(null);
    setFormUrl('');
    setFormCaption('');
    setFormTitle('');
    setFormAuthor('');
    setFormServings(4);
    setFormPrep(0);
    setFormCook(0);
    setFormTags(['אינסטגרם']);
    setFormIngredientsText('');
    setFormStepsText('');
    setFormNotes('');
    setFormSourceType('instagram');
    setFormEmbedUrl('');
    setFormShortcode('');
    setFormImageUrl('');
    setEditorMsg('');
    setShowEditor(true);
  };

  const openEditModal = (recipe: Recipe) => {
    setEditingRecipe(recipe);
    setFormUrl(recipe.sourceUrl || '');
    setFormCaption('');
    setFormTitle(recipe.title);
    setFormAuthor(recipe.author || '');
    setFormServings(recipe.servings || 4);
    setFormPrep(recipe.prepMinutes || 0);
    setFormCook(recipe.cookMinutes || 0);
    setFormTags(recipe.tags || []);
    setFormIngredientsText((recipe.ingredients || []).join('\n'));
    setFormStepsText((recipe.steps || []).join('\n'));
    setFormNotes(recipe.notes || '');
    setFormSourceType(recipe.sourceType || 'manual');
    setFormEmbedUrl(recipe.embedUrl || '');
    setFormShortcode(recipe.instagramShortcode || '');
    setFormImageUrl(recipe.imageUrl || '');
    setEditorMsg('');
    setShowEditor(true);
  };

  const handleExtract = async (mode: 'url' | 'caption') => {
    setExtracting(true);
    setEditorMsg('');
    try {
      const { extracted } = await api.extractRecipe(
        mode === 'url' ? formUrl : formUrl,
        mode === 'caption' ? formCaption : formCaption
      );
      if (extracted) {
        if (extracted.title && (!formTitle || mode === 'url')) setFormTitle(extracted.title);
        if (extracted.author) setFormAuthor(extracted.author);
        if (extracted.sourceType) setFormSourceType(extracted.sourceType);
        if (extracted.embedUrl) setFormEmbedUrl(extracted.embedUrl);
        if (extracted.instagramShortcode) setFormShortcode(extracted.instagramShortcode);
        if (extracted.imageUrl) setFormImageUrl(extracted.imageUrl);
        if (extracted.servings) setFormServings(extracted.servings);
        if (extracted.prepMinutes) setFormPrep(extracted.prepMinutes);
        if (extracted.cookMinutes) setFormCook(extracted.cookMinutes);
        if (extracted.tags && extracted.tags.length > 0 && formTags.length === 0) {
          setFormTags(extracted.tags);
        }
        if (extracted.ingredients && extracted.ingredients.length > 0) {
          setFormIngredientsText(extracted.ingredients.join('\n'));
        }
        if (extracted.steps && extracted.steps.length > 0) {
          setFormStepsText(extracted.steps.join('\n'));
        }
        if (extracted.notes && !formNotes) setFormNotes(extracted.notes);

        if (extracted.needsCaptionPaste) {
          setEditorMsg(
            'זיהינו את ה-Reel, אך לא נמצא כיתוב פומבי (ייתכן שהפוסט פרטי). אפשר להדביק כיתוב ידנית למטה.'
          );
        } else {
          setEditorMsg(
            `✓ נשלפו אוטומטית ${(extracted.ingredients || []).length} מצרכים ו-${
              (extracted.steps || []).length
            } שלבים ישירות מ-Instagram!`
          );
        }
      }
    } catch (err: any) {
      setEditorMsg(`לא הצלחנו לשלוף אוטומטית (${err.message}) — אפשר לשמור עם הקישור ולהדביק כיתוב ידנית.`);
    } finally {
      setExtracting(false);
    }
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Partial<Recipe> = {
        title: formTitle.trim() || 'מתכון חדש',
        sourceType: formSourceType,
        sourceUrl: formUrl.trim(),
        embedUrl: formEmbedUrl.trim(),
        instagramShortcode: formShortcode.trim(),
        author: formAuthor.trim() || 'מטבח הבית',
        imageUrl: formImageUrl.trim(),
        tags: formTags,
        servings: Number(formServings) || 4,
        prepMinutes: Number(formPrep) || 0,
        cookMinutes: Number(formCook) || 0,
        ingredients: formIngredientsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        steps: formStepsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        notes: formNotes.trim()
      };

      let saved: Recipe;
      if (editingRecipe) {
        const res = await api.updateRecipe(editingRecipe.id, payload);
        saved = res.recipe;
      } else {
        const res = await api.createRecipe(payload);
        saved = res.recipe;
      }
      onRecipesChanged();
      onSelectRecipe(saved);
      setShowEditor(false);
    } catch (err: any) {
      setEditorMsg(`שגיאה בשמירה: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFavorite = async (recipe: Recipe, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const res = await api.updateRecipe(recipe.id, { favorite: !recipe.favorite });
    if (selectedRecipe?.id === recipe.id) {
      onSelectRecipe(res.recipe);
    }
    onRecipesChanged();
  };

  const handleAutoExtractCurrentRecipe = async (recipe: Recipe) => {
    if (!recipe.sourceUrl) return;
    setAutoExtractingView(true);
    try {
      const { extracted } = await api.extractRecipe(recipe.sourceUrl);
      if (
        extracted &&
        ((extracted.ingredients && extracted.ingredients.length > 0) ||
          (extracted.steps && extracted.steps.length > 0))
      ) {
        const res = await api.updateRecipe(recipe.id, {
          title: extracted.title || recipe.title,
          author: extracted.author || recipe.author,
          imageUrl: extracted.imageUrl || recipe.imageUrl,
          servings: extracted.servings || recipe.servings,
          cookMinutes: extracted.cookMinutes || recipe.cookMinutes,
          ingredients: extracted.ingredients || recipe.ingredients,
          steps: extracted.steps || recipe.steps,
          notes: extracted.notes || recipe.notes
        });
        onSelectRecipe(res.recipe);
        onRecipesChanged();
        setToastMsg(
          `✓ נשלפו אוטומטית ${(res.recipe.ingredients || []).length} מצרכים ו-${
            (res.recipe.steps || []).length
          } שלבים מהאינסטגרם!`
        );
      } else {
        setToastMsg('לא נמצא כיתוב פומבי ב-Reel (אפשר להדביק ידנית בעריכה).');
      }
    } catch (err: any) {
      setToastMsg(`שגיאה בשליפה: ${err.message}`);
    } finally {
      setAutoExtractingView(false);
    }
  };

  const handleDeleteRecipe = async (recipe: Recipe) => {
    await api.deleteRecipe(recipe.id);
    if (selectedRecipe?.id === recipe.id) {
      onSelectRecipe(null);
    }
    onRecipesChanged();
  };

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipes.filter((r) => {
      if (activeTag === 'מועדפים' && !r.favorite) return false;
      if (
        activeTag !== 'הכל' &&
        activeTag !== 'מועדפים' &&
        !(r.tags || []).includes(activeTag) &&
        !(activeTag === 'אינסטגרם' && r.sourceType === 'instagram')
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.author || '').toLowerCase().includes(q) ||
        (r.ingredients || []).some((i) => i.toLowerCase().includes(q)) ||
        (r.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [recipes, search, activeTag]);

  // --- SPLIT-SCREEN COOKING MODE ---
  if (selectedRecipe && !showEditor) {
    const rtl =
      isHebrewText(selectedRecipe.title) ||
      (selectedRecipe.ingredients || []).some(isHebrewText) ||
      (selectedRecipe.steps || []).some(isHebrewText);

    const scaledIngredients = (selectedRecipe.ingredients || []).map((line) =>
      scaleIngredientLine(line, scaleFactor)
    );

    const handleSendMissingToShopping = () => {
      const missing = scaledIngredients.filter((_, idx) => !checkedIngredients.has(idx));
      if (missing.length === 0) {
        setToastMsg('כל המצרכים כבר מסומנים כקיימים!');
        return;
      }
      const added = onAddIngredientsToShopping(missing, selectedRecipe.title);
      setToastMsg(
        added > 0
          ? `✓ נוספו ${added} מצרכים לרשימת הקניות המסונכרנת!`
          : 'כל המצרכים האלו כבר מופיעים ברשימת הקניות.'
      );
    };

    return (
      <div dir={rtl ? 'rtl' : 'ltr'} className="h-full flex flex-col overflow-hidden">
        {/* Cooking Mode Top Toolbar */}
        <div className="px-5 py-3.5 bg-kiosk-surface border-b border-kiosk-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => onSelectRecipe(null)}
              className="h-11 px-4 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center gap-2 text-sm font-semibold shrink-0"
            >
              <ArrowRight className={`w-4 h-4 ${rtl ? '' : 'rotate-180'}`} />
              <span>חזרה</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold truncate">{selectedRecipe.title}</h1>
                {selectedRecipe.sourceType === 'instagram' && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-pink-500/15 text-pink-300 border border-pink-500/30 inline-flex items-center gap-1 shrink-0">
                    <Instagram className="w-3.5 h-3.5" /> Reel
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
                {selectedRecipe.author && <span>{selectedRecipe.author}</span>}
                {selectedRecipe.cookMinutes > 0 && (
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {selectedRecipe.cookMinutes} דק׳
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />{' '}
                  {Math.round((selectedRecipe.servings || 4) * scaleFactor)} מנות
                </span>
                <span className="text-emerald-400">● מסך נשאר דלוק</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={(e) => handleToggleFavorite(selectedRecipe, e)}
              className={`h-11 w-11 rounded-xl border flex items-center justify-center ${
                selectedRecipe.favorite
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                  : 'bg-kiosk-card border-kiosk-border text-slate-400'
              }`}
              title="מועדף"
            >
              <Star className={`w-5 h-5 ${selectedRecipe.favorite ? 'fill-amber-400' : ''}`} />
            </button>
            {selectedRecipe.sourceUrl && (
              <button
                type="button"
                disabled={autoExtractingView}
                onClick={() => handleAutoExtractCurrentRecipe(selectedRecipe)}
                className="h-11 px-3.5 rounded-xl bg-pink-500/20 hover:bg-pink-500/30 border border-pink-500/40 flex items-center gap-1.5 text-sm text-pink-200 font-semibold disabled:opacity-50"
              >
                <Wand2 className="w-4 h-4" />
                <span>{autoExtractingView ? 'שולף...' : 'שלוף מתכון מהקישור'}</span>
              </button>
            )}
            {selectedRecipe.sourceUrl && (
              <a
                href={selectedRecipe.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 px-3.5 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center gap-1.5 text-sm text-slate-200"
              >
                <ExternalLink className="w-4 h-4" />
                <span>מקור</span>
              </a>
            )}
            <button
              onClick={() => openEditModal(selectedRecipe)}
              className="h-11 px-3.5 rounded-xl bg-kiosk-card hover:bg-kiosk-cardHover border border-kiosk-border flex items-center gap-1.5 text-sm text-slate-200"
            >
              <Edit3 className="w-4 h-4 text-amber-400" />
              <span>עריכה / הדבקת כיתוב</span>
            </button>
            <button
              onClick={() => handleDeleteRecipe(selectedRecipe)}
              className="h-11 w-11 rounded-xl bg-kiosk-card hover:bg-rose-500/20 border border-kiosk-border text-slate-400 hover:text-rose-300 flex items-center justify-center"
              title="מחק מתכון"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Split-Screen Kitchen Body (Left: Reel + Ingredients | Right: Big Steps + Timers) */}
        <div className="flex-1 grid grid-cols-12 overflow-hidden">
          {/* Pane 1: Reel Embed + Ingredients */}
          <div className="col-span-12 lg:col-span-5 border-b lg:border-b-0 lg:border-l border-kiosk-border overflow-y-auto p-5 space-y-5 bg-kiosk-bg/40">
            {/* Embedded Instagram Reel Player */}
            {selectedRecipe.embedUrl && (
              <div className="bg-kiosk-surface border border-kiosk-border rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 flex items-center justify-between border-b border-kiosk-border">
                  <span className="text-sm font-semibold text-pink-300 flex items-center gap-1.5">
                    <Instagram className="w-4 h-4" /> נגן Instagram Reel
                  </span>
                  <button
                    onClick={() => setShowEmbed((v) => !v)}
                    className="text-xs px-3 py-1 rounded-lg bg-kiosk-card text-slate-300"
                  >
                    {showEmbed ? 'הסתר וידאו' : 'הצג וידאו'}
                  </button>
                </div>
                {showEmbed && (
                  <div className="bg-black flex justify-center">
                    <iframe
                      src={selectedRecipe.embedUrl}
                      title={selectedRecipe.title}
                      className="w-full h-[460px] border-0"
                      allow="autoplay; encrypted-media; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                )}
              </div>
            )}

            {/* Servings Multiplier + Ingredients */}
            <div className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-lg font-bold text-amber-300">
                  מצרכים ({scaledIngredients.length})
                </h2>
                <div className="flex items-center gap-1.5">
                  {[0.5, 1, 1.5, 2].map((f) => (
                    <button
                      key={f}
                      onClick={() => setScaleFactor(f)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
                        scaleFactor === f
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-kiosk-card border-kiosk-border text-slate-300'
                      }`}
                    >
                      {f}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {scaledIngredients.length === 0 ? (
                  <div className="text-sm text-slate-400 py-4 text-center">
                    עדיין אין רשימת מצרכים. לחצו על &ldquo;עריכה / הדבקת כיתוב&rdquo; כדי להדביק מהאינסטגרם!
                  </div>
                ) : (
                  scaledIngredients.map((ing, idx) => {
                    const checked = checkedIngredients.has(idx);
                    return (
                      <button
                        key={idx}
                        onClick={() =>
                          setCheckedIngredients((prev) => {
                            const next = new Set(prev);
                            if (next.has(idx)) next.delete(idx);
                            else next.add(idx);
                            return next;
                          })
                        }
                        className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-right flex items-center gap-3 transition-colors ${
                          checked
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-slate-400 line-through'
                            : 'bg-kiosk-card border-kiosk-border text-slate-100 hover:bg-kiosk-cardHover'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                              : 'border-slate-500'
                          }`}
                        >
                          {checked && <Check className="w-4 h-4 stroke-[3]" />}
                        </span>
                        <span className="text-base leading-snug">{ing}</span>
                      </button>
                    );
                  })
                )}
              </div>

              {scaledIngredients.length > 0 && (
                <button
                  onClick={handleSendMissingToShopping}
                  className="w-full py-3.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.99]"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>שלח מצרכים לא מסומנים לרשימת הקניות</span>
                </button>
              )}
            </div>
          </div>

          {/* Pane 2: Large Step-by-Step Cooking Instructions */}
          <div className="col-span-12 lg:col-span-7 overflow-y-auto p-6 space-y-4">
            <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
              <ChefHat className="w-5 h-5 text-amber-400" /> אופן ההכנה
            </h2>

            {(selectedRecipe.steps || []).length === 0 ? (
              <div className="bg-kiosk-surface border border-kiosk-border rounded-2xl p-6 text-slate-400 text-base">
                אין עדיין שלבי הכנה כתובים — אפשר לצפות ב-Reel או להדביק את הכיתוב בלחיצה על
                &ldquo;עריכה / הדבקת כיתוב&rdquo;.
              </div>
            ) : (
              <div className="space-y-3.5">
                {selectedRecipe.steps.map((step, idx) => {
                  const isDone = completedSteps.has(idx);
                  const isCurrent = activeStepIdx === idx;
                  const timers = extractTimersFromStep(step);
                  return (
                    <div
                      key={idx}
                      onClick={() => setActiveStepIdx(idx)}
                      className={`rounded-2xl p-5 border transition-colors cursor-pointer ${
                        isDone
                          ? 'bg-kiosk-surface/60 border-emerald-500/30 opacity-65'
                          : isCurrent
                            ? 'bg-kiosk-card border-amber-400/70'
                            : 'bg-kiosk-surface border-kiosk-border hover:bg-kiosk-card'
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setCompletedSteps((prev) => {
                              const next = new Set(prev);
                              if (next.has(idx)) next.delete(idx);
                              else next.add(idx);
                              return next;
                            });
                          }}
                          className={`w-10 h-10 rounded-xl font-bold text-base flex items-center justify-center shrink-0 border ${
                            isDone
                              ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                              : isCurrent
                                ? 'bg-amber-500 border-amber-400 text-slate-950'
                                : 'bg-kiosk-bg border-kiosk-border text-slate-300'
                          }`}
                        >
                          {isDone ? <Check className="w-5 h-5 stroke-[3]" /> : idx + 1}
                        </button>

                        <div className="flex-1 space-y-3">
                          <p
                            className={`text-lg leading-relaxed ${
                              isDone ? 'line-through text-slate-400' : 'text-slate-100'
                            }`}
                          >
                            {step}
                          </p>

                          {timers.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {timers.map((t) => (
                                <button
                                  key={t.seconds}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onStartTimer(
                                      `${selectedRecipe.title.slice(0, 18)} (${t.label})`,
                                      t.seconds
                                    );
                                    setToastMsg(`⏱️ הופעל טיימר ${t.label}!`);
                                  }}
                                  className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-sm font-semibold flex items-center gap-1.5"
                                >
                                  <Timer className="w-4 h-4" />
                                  <span>הפעל טיימר {t.label}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedRecipe.notes && (
              <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4 text-sm text-amber-100 whitespace-pre-wrap">
                <div className="font-bold text-amber-300 mb-1">הערות / כיתוב מקורי:</div>
                {selectedRecipe.notes}
              </div>
            )}
          </div>
        </div>

        {toastMsg && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 border border-emerald-400/50 text-emerald-200 px-5 py-3 rounded-2xl shadow-2xl font-semibold text-sm">
            {toastMsg}
          </div>
        )}
      </div>
    );
  }

  // --- RECIPES LIBRARY GRID ---
  return (
    <div dir="rtl" className="h-full flex flex-col p-5 gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2.5">
            <ChefHat className="w-7 h-7 text-amber-400" />
            <span>ספר המתכונים ו-Instagram Reels</span>
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            disabled={syncingCloud}
            onClick={async () => {
              setSyncingCloud(true);
              try {
                await onSyncRecipesNow();
              } finally {
                setSyncingCloud(false);
              }
            }}
            className={`px-3.5 py-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
              recipeSyncStatus.mode === 'synced'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : recipeSyncStatus.mode === 'permission_denied' || recipeSyncStatus.mode === 'error'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                  : 'bg-kiosk-surface border-kiosk-border text-slate-400'
            }`}
            title={recipeSyncStatus.error || 'סנכרן מתכונים מול Firebase'}
          >
            {syncingCloud ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : recipeSyncStatus.mode === 'synced' ? (
              <Cloud className="w-4 h-4" />
            ) : recipeSyncStatus.mode === 'permission_denied' || recipeSyncStatus.mode === 'error' ? (
              <AlertTriangle className="w-4 h-4" />
            ) : (
              <CloudOff className="w-4 h-4" />
            )}
            <span>
              {recipeSyncStatus.mode === 'synced'
                ? 'Firebase ✓'
                : recipeSyncStatus.mode === 'permission_denied'
                  ? 'חסרה הרשאת Rules'
                  : 'סנכרן ענן'}
            </span>
          </button>
          <button
            onClick={openQr}
            className="px-4 py-3 rounded-xl bg-kiosk-surface hover:bg-kiosk-card border border-kiosk-border text-slate-200 font-semibold text-sm flex items-center gap-2"
          >
            <QrCode className="w-4 h-4 text-pink-400" />
            <span>שלח מהטלפון (QR)</span>
          </button>
          <button
            onClick={openAddModal}
            className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            <span>הוסף מתכון / Reel</span>
          </button>
        </div>
      </div>

      {recipeSyncStatus.error && (
        <div className="bg-amber-500/15 border border-amber-500/40 text-amber-200 px-4 py-2.5 rounded-xl text-xs shrink-0">
          {recipeSyncStatus.error}
        </div>
      )}

      {/* Search & Category Chips */}
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="חיפוש לפי שם מתכון או מצרך..."
            className="w-full bg-kiosk-surface border border-kiosk-border rounded-xl pr-10 pl-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {RECIPE_TAGS.map((tag) => (
            <button
              key={tag}
              onClick={() => setActiveTag(tag)}
              className={`px-3.5 py-2 rounded-xl text-sm font-semibold border shrink-0 ${
                activeTag === tag
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-kiosk-surface border-kiosk-border text-slate-400 hover:text-slate-200'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Cards Grid */}
      <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 content-start pb-6">
        {filteredRecipes.map((recipe) => (
          <div
            key={recipe.id}
            onClick={() => onSelectRecipe(recipe)}
            className="bg-kiosk-surface hover:bg-kiosk-card border border-kiosk-border rounded-2xl p-5 cursor-pointer flex flex-col justify-between gap-4 transition-colors min-h-[185px]"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {recipe.sourceType === 'instagram' ? (
                    <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-pink-500/15 text-pink-300 border border-pink-500/30 font-medium">
                      <Instagram className="w-3.5 h-3.5" /> Instagram Reel
                    </span>
                  ) : recipe.sourceType === 'pinterest' ? (
                    <span className="text-xs px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                      Pinterest
                    </span>
                  ) : recipe.sourceType === 'web' ? (
                    <span className="text-xs px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                      אתר
                    </span>
                  ) : (
                    <span className="text-xs px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300">
                      מתכון ביתי
                    </span>
                  )}
                  {recipe.tags.slice(0, 2).map((t) => (
                    <span
                      key={t}
                      className="text-xs px-2 py-0.5 rounded-full bg-kiosk-bg text-slate-300"
                    >
                      {t}
                    </span>
                  ))}
                </div>

                <button
                  onClick={(e) => handleToggleFavorite(recipe, e)}
                  className="p-1.5 rounded-lg hover:bg-white/5"
                >
                  <Star
                    className={`w-5 h-5 ${
                      recipe.favorite ? 'text-amber-400 fill-amber-400' : 'text-slate-500'
                    }`}
                  />
                </button>
              </div>

              <h3 className="text-lg font-bold text-slate-100 line-clamp-2">{recipe.title}</h3>
              {recipe.author && <p className="text-xs text-slate-400">{recipe.author}</p>}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-kiosk-border/70 text-xs text-slate-400">
              <span>{(recipe.ingredients || []).length} מצרכים</span>
              <span>{(recipe.steps || []).length} שלבים</span>
              {recipe.cookMinutes > 0 && (
                <span className="flex items-center gap-1 text-amber-300">
                  <Clock className="w-3.5 h-3.5" /> {recipe.cookMinutes} דק׳
                </span>
              )}
            </div>
          </div>
        ))}

        {filteredRecipes.length === 0 && (
          <div className="col-span-full text-center py-16 text-slate-400">
            לא נמצאו מתכונים מתאימים. לחצו על &ldquo;הוסף מתכון / Reel&rdquo; או סרקו QR מהטלפון!
          </div>
        )}
      </div>

      {/* Phone-to-Tablet QR Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-5">
          <div className="bg-kiosk-surface border border-kiosk-border rounded-3xl max-w-md w-full p-6 space-y-4 text-center">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <QrCode className="w-5 h-5 text-pink-400" />
                <span>שליחת מתכון מהטלפון</span>
              </h2>
              <button
                onClick={() => setShowQrModal(false)}
                className="p-2 rounded-xl bg-kiosk-card text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              סרקי את הקוד בטלפון (באותה רשת Wi-Fi), שמרי לסימניות — וכל פעם שמוצאים Instagram Reel
              טעים, מדביקים קישור + כיתוב והוא מופיע כאן מיד!
            </p>
            {qrInfo ? (
              <div className="flex flex-col items-center gap-3">
                <img
                  src={qrInfo.qrDataUrl}
                  alt="Quick Add QR Code"
                  className="w-56 h-56 rounded-2xl border-4 border-white"
                />
                <div dir="ltr" className="text-xs font-mono text-amber-300 bg-kiosk-bg px-3 py-2 rounded-xl break-all">
                  {qrInfo.url}
                </div>
              </div>
            ) : (
              <div className="py-10 text-slate-400">טוען קוד QR...</div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Recipe Modal */}
      {showEditor && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRecipe}
            className="bg-kiosk-surface border border-kiosk-border rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-kiosk-border flex items-center justify-between shrink-0">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <span>{editingRecipe ? 'עריכת מתכון' : 'הוספת מתכון / Instagram Reel'}</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="p-2 rounded-xl bg-kiosk-card text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {/* URL Importer */}
              <div className="bg-kiosk-bg border border-kiosk-border rounded-2xl p-4 space-y-3">
                <label className="text-sm font-semibold text-slate-200 flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-pink-400" />
                  קישור ל-Instagram Reel, Pinterest או אתר מתכונים
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    dir="ltr"
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="https://www.instagram.com/reel/..."
                    className="flex-1 bg-kiosk-surface border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={!formUrl.trim() || extracting}
                    onClick={() => handleExtract('url')}
                    className="px-4 py-2.5 rounded-xl bg-pink-500 hover:bg-pink-400 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-1.5 shrink-0"
                  >
                    <Wand2 className="w-4 h-4" />
                    <span>{extracting ? 'שולף...' : 'שלוף מקישור'}</span>
                  </button>
                </div>

                {/* Optional fallback Caption Parser (only needed if IG post is private) */}
                <label className="text-xs font-semibold text-slate-400 block pt-1">
                  באינסטגרם פומבי הכיתוב נשלף אוטומטית! תיבה זו אופציונלית רק לעריכה/פוסט פרטי:
                </label>
                <div className="flex gap-2 items-start">
                  <textarea
                    rows={3}
                    value={formCaption}
                    onChange={(e) => setFormCaption(e.target.value)}
                    placeholder="הדביקו כאן את הכיתוב מה-Reel..."
                    className="flex-1 bg-kiosk-surface border border-kiosk-border rounded-xl px-3.5 py-2 text-sm text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={!formCaption.trim() || extracting}
                    onClick={() => handleExtract('caption')}
                    className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-semibold text-sm shrink-0"
                  >
                    פרק כיתוב
                  </button>
                </div>

                {editorMsg && (
                  <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
                    {editorMsg}
                  </div>
                )}
              </div>

              {/* Basic Details */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <label className="text-xs text-slate-400 block mb-1">שם המתכון</label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="למשל: פסטה לימון ופרמזן"
                    className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">מנות</label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={formServings}
                    onChange={(e) => setFormServings(Number(e.target.value))}
                    className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">זמן בישול (דק׳)</label>
                  <input
                    type="number"
                    min={0}
                    value={formCook}
                    onChange={(e) => setFormCook(Number(e.target.value))}
                    className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              {/* Tags */}
              <div className="flex flex-wrap gap-2">
                {RECIPE_TAGS.filter((t) => t !== 'הכל' && t !== 'מועדפים').map((t) => {
                  const active = formTags.includes(t);
                  return (
                    <button
                      type="button"
                      key={t}
                      onClick={() =>
                        setFormTags((prev) =>
                          prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
                        )
                      }
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                        active
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-kiosk-bg border-kiosk-border text-slate-300'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>

              {/* Ingredients & Steps */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">מצרכים (שורה לכל מצרך)</label>
                  <textarea
                    rows={7}
                    value={formIngredientsText}
                    onChange={(e) => setFormIngredientsText(e.target.value)}
                    placeholder={'250 גרם פסטה\n2 כפות שמן זית\n3 שיני שום'}
                    className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl p-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">שלבי הכנה (שורה לכל שלב)</label>
                  <textarea
                    rows={7}
                    value={formStepsText}
                    onChange={(e) => setFormStepsText(e.target.value)}
                    placeholder={'מרתיחים מים ומבשלים 10 דקות\nמטגנים שום 2 דקות במחבת'}
                    className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl p-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">הערות נוספות</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full bg-kiosk-bg border border-kiosk-border rounded-xl p-3 text-sm"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-kiosk-border flex justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="px-5 py-2.5 rounded-xl bg-kiosk-card text-slate-300 font-semibold text-sm"
              >
                ביטול
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                {saving ? 'שומר...' : 'שמור מתכון'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

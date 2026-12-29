// Lightweight zero-dependency recipe metadata + Hebrew/English Instagram caption parser

const INSTAGRAM_REGEX =
  /(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|instagr\.am)\/(?:[^/]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i;

const PINTEREST_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:pinterest\.[a-z.]+|pin\.it)\//i;

const INGREDIENT_HEADERS = [
  /^מצרכים(?=$|[\s:.\-–—])/i,
  /^מרכיבים(?=$|[\s:.\-–—])/i,
  /^רכיבים(?=$|[\s:.\-–—])/i,
  /^חומרים(?=$|[\s:.\-–—])/i,
  /^לרוטב(?=$|[\s:.\-–—])/i,
  /^לבצק(?=$|[\s:.\-–—])/i,
  /^למילוי(?=$|[\s:.\-–—])/i,
  /^לציפוי(?=$|[\s:.\-–—])/i,
  /^ingredients?(?=$|[\s:.\-–—])/i,
  /^what you('?ll)? need(?=$|[\s:.\-–—])/i
];

const STEP_HEADERS = [
  /^אופן\s*הה?כנה(?=$|[\s:.\-–—])/i,
  /^הוראות\s*הכנה(?=$|[\s:.\-–—])/i,
  /^הכנה(?=$|[\s:.\-–—])/i,
  /^שלבי\s*הכנה(?=$|[\s:.\-–—])/i,
  /^instructions?(?=$|[\s:.\-–—])/i,
  /^directions?(?=$|[\s:.\-–—])/i,
  /^steps?(?=$|[\s:.\-–—])/i,
  /^method(?=$|[\s:.\-–—])/i,
  /^preparation(?=$|[\s:.\-–—])/i
];

const INGREDIENT_UNIT_REGEX =
  /(?:^|\s)(?:\d+(?:[./,]\d+)?|[½¼¾⅓⅔⅛])\s*(?:גרם|גר׳|ג'|ק"ג|ק״ג|קג|קילו|מ"ל|מ״ל|מל|ליטר|כוסות|כוס|כפות|כף|כפיות|כפית|שיני|שן|יח׳|יחידות|חבילת|חבילה|גביע|שקית|פחית|קופסת|קורט|חופן|g|gr|grams?|kg|ml|l|liters?|cups?|tbsp|tsp|oz|lb|cloves?|slices?|cans?)(?=$|[\s,.;:!?()\-–—])/i;

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

export function parseInstagramUrl(rawUrl = '') {
  const match = String(rawUrl).trim().match(INSTAGRAM_REGEX);
  if (!match) return null;
  const kind = match[1].toLowerCase() === 'p' ? 'p' : 'reel';
  const shortcode = match[2];
  return {
    isInstagram: true,
    kind,
    shortcode,
    canonicalUrl: `https://www.instagram.com/${kind}/${shortcode}/`,
    embedUrl: `https://www.instagram.com/${kind}/${shortcode}/embed/captioned/`
  };
}

export function isPinterestUrl(rawUrl = '') {
  return PINTEREST_REGEX.test(String(rawUrl).trim());
}

export function parseIsoDurationToMinutes(iso) {
  if (!iso || typeof iso !== 'string') return 0;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
  if (!match) return 0;
  const hours = parseInt(match[1] || '0', 10);
  const mins = parseInt(match[2] || '0', 10);
  const secs = parseInt(match[3] || '0', 10);
  return hours * 60 + mins + (secs >= 30 ? 1 : 0);
}

export function parseRecipeText(rawText = '') {
  const cleaned = String(rawText).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!cleaned) {
    return {
      title: '',
      ingredients: [],
      steps: [],
      servings: 4,
      prepMinutes: 0,
      cookMinutes: 0
    };
  }

  const lines = cleaned
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) return false;
      const withoutTags = line.replace(/#[\p{L}\p{N}_]+/gu, '').trim();
      return withoutTags.length > 0;
    });

  let title = '';
  const ingredients = [];
  const steps = [];
  let mode = 'auto';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const stripped = line.replace(/^[\s•▪︎▸►✅✔☑️🔸🔹▪️⭐🍽️🥘🧁🔥✨\-–—*]+/, '').trim();
    if (!stripped) continue;

    if (INGREDIENT_HEADERS.some((rx) => rx.test(stripped))) {
      mode = 'ingredients';
      const afterColon = stripped.split(':').slice(1).join(':').trim();
      if (afterColon.length > 2) ingredients.push(afterColon);
      continue;
    }

    if (STEP_HEADERS.some((rx) => rx.test(stripped))) {
      mode = 'steps';
      const afterColon = stripped.split(':').slice(1).join(':').trim();
      if (afterColon.length > 3) steps.push(afterColon);
      continue;
    }

    if (!title && i === 0 && stripped.length <= 95 && !INGREDIENT_UNIT_REGEX.test(stripped)) {
      title = stripped.replace(/[:\-–—]+$/, '').trim();
      continue;
    }

    if (mode === 'ingredients') {
      ingredients.push(stripped);
      continue;
    }

    if (mode === 'steps') {
      steps.push(stripped.replace(/^\d+[.)]\s*/, '').trim());
      continue;
    }

    const looksNumberedStep = /^\d+[.)]\s+\S/.test(line) && stripped.length > 22;
    const looksIngredient =
      INGREDIENT_UNIT_REGEX.test(stripped) ||
      (/^[•▪︎▸►✅✔\-*]/.test(line) && stripped.length < 75);

    if (looksIngredient && !looksNumberedStep) {
      ingredients.push(stripped);
    } else if (stripped.length > 28 || looksNumberedStep) {
      steps.push(stripped.replace(/^\d+[.)]\s*/, '').trim());
    } else {
      ingredients.push(stripped);
    }
  }

  let servings = 4;
  const servingsMatch = cleaned.match(/(?:ל-?|כ-?)?(\d+)\s*(?:מנות|סועדים|יחידות|servings?|portions?)/i);
  if (servingsMatch) {
    const parsed = parseInt(servingsMatch[1], 10);
    if (parsed >= 1 && parsed <= 40) servings = parsed;
  }

  let cookMinutes = 0;
  const timeMatch = cleaned.match(/(\d+)\s*(?:דקות|דק׳|דק'|minutes?|mins?)/i);
  if (timeMatch) {
    const parsed = parseInt(timeMatch[1], 10);
    if (parsed >= 1 && parsed <= 360) cookMinutes = parsed;
  }

  return {
    title,
    ingredients,
    steps,
    servings,
    prepMinutes: 0,
    cookMinutes
  };
}

function findRecipeJsonLd(html) {
  const rx = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = rx.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1].trim());
      const found = [];
      const collect = (node) => {
        if (!node) return;
        if (Array.isArray(node)) {
          node.forEach(collect);
        } else if (typeof node === 'object') {
          if (node['@graph']) collect(node['@graph']);
          const type = node['@type'];
          const types = Array.isArray(type) ? type : [type];
          if (types.some((t) => String(t || '').toLowerCase() === 'recipe')) {
            found.push(node);
          }
        }
      };
      collect(data);
      if (found.length > 0) return found[0];
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return null;
}

function extractMetaContent(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']`,
    'i'
  );
  const rx2 = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const m = html.match(rx1) || html.match(rx2);
  return m ? decodeHtmlEntities(m[1]) : '';
}

function extractTitleTag(html) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeHtmlEntities(m[1]).trim() : '';
}

function normalizeJsonLdSteps(instructions) {
  if (!instructions) return [];
  if (typeof instructions === 'string') {
    return instructions
      .split(/\n+/)
      .map((s) => decodeHtmlEntities(s).trim())
      .filter(Boolean);
  }
  const out = [];
  const walk = (item) => {
    if (!item) return;
    if (typeof item === 'string') {
      const s = decodeHtmlEntities(item).trim();
      if (s) out.push(s);
    } else if (Array.isArray(item)) {
      item.forEach(walk);
    } else if (typeof item === 'object') {
      if (item.itemListElement) {
        walk(item.itemListElement);
      } else if (item.text) {
        out.push(decodeHtmlEntities(String(item.text)).trim());
      } else if (item.name && !item.itemListElement) {
        out.push(decodeHtmlEntities(String(item.name)).trim());
      }
    }
  };
  walk(instructions);
  return out;
}

function normalizeImage(img) {
  if (!img) return '';
  if (typeof img === 'string') return img;
  if (Array.isArray(img)) return normalizeImage(img[0]);
  if (typeof img === 'object') return img.url || img.contentUrl || '';
  return '';
}

function extractServingsNumber(val) {
  if (typeof val === 'number' && val > 0) return Math.round(val);
  if (Array.isArray(val)) return extractServingsNumber(val[0]);
  if (typeof val === 'string') {
    const m = val.match(/\d+/);
    if (m) return Math.max(1, Math.min(40, parseInt(m[0], 10)));
  }
  return 4;
}

export async function extractRecipeFromUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) throw new Error('URL is required');

  let normalizedUrl = trimmed;
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  const ig = parseInstagramUrl(normalizedUrl);
  const isPin = isPinterestUrl(normalizedUrl);

  const result = {
    title: '',
    sourceType: ig ? 'instagram' : isPin ? 'pinterest' : 'web',
    sourceUrl: normalizedUrl,
    embedUrl: ig ? ig.embedUrl : '',
    instagramShortcode: ig ? ig.shortcode : '',
    author: ig ? 'Instagram' : isPin ? 'Pinterest' : '',
    imageUrl: '',
    tags: ig ? ['אינסטגרם'] : isPin ? ['פינטרסט'] : ['אינטרנט'],
    servings: 4,
    prepMinutes: 0,
    cookMinutes: 0,
    ingredients: [],
    steps: [],
    notes: '',
    needsCaptionPaste: Boolean(ig)
  };

  try {
    const hostname = new URL(normalizedUrl).hostname.replace(/^www\./, '');
    if (!result.author) result.author = hostname;
  } catch {
    throw new Error('Invalid URL format');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const fetchUrl = ig ? ig.canonicalUrl : normalizedUrl;
    const resp = await fetch(fetchUrl, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 12; SM-T500) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7'
      }
    });

    if (resp.ok) {
      const html = await resp.text();
      const jsonLd = findRecipeJsonLd(html);
      if (jsonLd) {
        result.title = decodeHtmlEntities(String(jsonLd.name || '')).trim();
        result.imageUrl = normalizeImage(jsonLd.image);
        result.ingredients = Array.isArray(jsonLd.recipeIngredient)
          ? jsonLd.recipeIngredient.map((s) => decodeHtmlEntities(String(s)).trim()).filter(Boolean)
          : [];
        result.steps = normalizeJsonLdSteps(jsonLd.recipeInstructions);
        result.prepMinutes = parseIsoDurationToMinutes(jsonLd.prepTime);
        result.cookMinutes =
          parseIsoDurationToMinutes(jsonLd.cookTime) ||
          parseIsoDurationToMinutes(jsonLd.totalTime);
        result.servings = extractServingsNumber(jsonLd.recipeYield);
        result.needsCaptionPaste = result.ingredients.length === 0 && result.steps.length === 0;
        if (jsonLd.author) {
          const a = Array.isArray(jsonLd.author) ? jsonLd.author[0] : jsonLd.author;
          result.author = typeof a === 'string' ? a : a?.name || result.author;
        }
        return result;
      }

      const ogTitle =
        extractMetaContent(html, 'og:title') ||
        extractMetaContent(html, 'twitter:title') ||
        extractTitleTag(html);
      const ogDesc =
        extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');
      const ogImage =
        extractMetaContent(html, 'og:image') || extractMetaContent(html, 'twitter:image');

      if (ogImage && !ogImage.includes('rsrc.php')) {
        result.imageUrl = ogImage;
      }

      if (ig) {
        const authorMatch = ogTitle.match(/^(.+?)\s+on\s+Instagram/i);
        if (authorMatch) result.author = authorMatch[1].trim();
        const quotedCaption =
          ogDesc.match(/:\s*["“]([\s\S]+)["”]\s*\.?$/)?.[1] ||
          ogTitle.match(/:\s*["“]([\s\S]+)["”]\s*$/)?.[1] ||
          '';

        if (quotedCaption && quotedCaption.length > 25) {
          const parsed = parseRecipeText(quotedCaption);
          result.title = parsed.title || `${result.author} — Reel`;
          result.ingredients = parsed.ingredients;
          result.steps = parsed.steps;
          result.servings = parsed.servings;
          result.cookMinutes = parsed.cookMinutes;
          result.notes = quotedCaption;
          result.needsCaptionPaste = result.ingredients.length === 0;
        } else {
          result.title =
            ogTitle && !/^instagram$/i.test(ogTitle.trim())
              ? ogTitle.replace(/\s*\|\s*Instagram\s*$/i, '').trim()
              : `Instagram Reel (${ig.shortcode})`;
        }
      } else {
        result.title = ogTitle.trim() || result.author;
        if (ogDesc) {
          const parsed = parseRecipeText(ogDesc);
          result.ingredients = parsed.ingredients;
          result.steps = parsed.steps;
          result.notes = ogDesc.trim();
        }
      }
    }
  } catch {
    // Graceful fallback if site blocks automated fetch or network times out
  } finally {
    clearTimeout(timeout);
  }

  if (!result.title) {
    result.title = ig ? `Instagram Reel (${ig.shortcode})` : `Recipe from ${result.author}`;
  }

  return result;
}

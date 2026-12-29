// Lightweight zero-dependency recipe metadata + automatic Instagram Reel embed caption extractor
// & smart Hebrew/English recipe parser

const INSTAGRAM_REGEX =
  /(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|instagr\.am)\/(?:[^/]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i;

const PINTEREST_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:pinterest\.[a-z.]+|pin\.it)\//i;

const INGREDIENT_HEADERS = [
  /^מצרכים(?=$|[\s:.\-–—])/,
  /^מרכיבים(?=$|[\s:.\-–—])/,
  /^רכיבים(?=$|[\s:.\-–—])/,
  /^חומרים(?=$|[\s:.\-–—])/,
  /^לרוטב(?=$|[\s:.\-–—])/,
  /^לבצק(?=$|[\s:.\-–—])/,
  /^למילוי(?=$|[\s:.\-–—])/,
  /^לציפוי(?=$|[\s:.\-–—])/,
  /^מה צריך(?=$|[\s:.\-–—?])/,
  /^ingredients?(?=$|[\s:.\-–—])/i,
  /^what you('?ll)? need(?=$|[\s:.\-–—])/i
];

const STEP_HEADERS = [
  /^אופן\s*הה?כנה(?=$|[\s:.\-–—])/,
  /^הוראות\s*הכנה(?=$|[\s:.\-–—])/,
  /^איך\s*מכינים(?=$|[\s:.\-–—?])/,
  /^הכנה(?=$|[\s:.\-–—])/,
  /^שלבי\s*הכנה(?=$|[\s:.\-–—])/,
  /^instructions?(?=$|[\s:.\-–—])/i,
  /^directions?(?=$|[\s:.\-–—])/i,
  /^steps?(?=$|[\s:.\-–—])/i,
  /^method(?=$|[\s:.\-–—])/i,
  /^preparation(?=$|[\s:.\-–—])/i
];

const INGREDIENT_UNIT_REGEX =
  /(?:^|\s)(?:\d+(?:[./,]\d+)?|[½¼¾⅓⅔⅛]|חצי|רבע|שליש|כוס|כף|כפית|קורט|חופן|ליטר)\s*(?:גרם|גר׳|ג'|ק"ג|ק״ג|קג|קילו|מ"ל|מ״ל|מל|ליטר|כוסות|כוס|כפות|כף|כפיות|כפית|שיני|שן|יח׳|יחידות|גבעולי|גבעול|חבילת|חבילה|גביע|שקית|פחית|קופסת|קורט|חופן|וחצי|ושלושת|g|gr|grams?|kg|ml|l|liters?|cups?|tbsp|tsp|oz|lb|cloves?|slices?|cans?)(?=$|[\s,.;:!?()\-–—])/i;

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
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
    // Meta's /p/<shortcode>/embed/captioned/ serves full HTML caption for both Reels and Posts
    captionEmbedUrl: `https://www.instagram.com/p/${shortcode}/embed/captioned/`,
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

/**
 * Extracts a concise dish title from an Instagram intro paragraph (Hebrew or English).
 * E.g. "הכנתי מרק עדשים ירוקות ובורגול שיצא ממש טעים אני שומרת..." -> "מרק עדשים ירוקות ובורגול"
 */
function deriveTitleFromIntro(introLines) {
  const fillerRegex = /^(?:תכינו|הנה המתכון|המתכון|בתיאבון|שמרו את הפוסט|מתכון מושלם|recipe below)/i;
  const candidate = introLines.find((l) => !fillerRegex.test(l.trim())) || introLines[0] || '';
  if (!candidate) return '';

  let cleaned = candidate
    .replace(/^(?:הכנתי|הכנו|מתכון ל-?|איך מכינים|היום הכנתי)\s+/i, '')
    .trim();

  // Cut off conversational tail clauses in Hebrew/English Instagram intros
  const cutPatterns = [
    /\s+(?:שיצא|שיצאה|שיוצא|שכולם|שממש|והוא|והיא|ואני|אני שומרת|פשוט|חייבים)/,
    /[.!?]\s+/,
    /\s+[-–—]\s+/
  ];
  for (const rx of cutPatterns) {
    const idx = cleaned.search(rx);
    if (idx >= 8) {
      cleaned = cleaned.slice(0, idx).trim();
    }
  }

  if (cleaned.length > 72) {
    cleaned = `${cleaned.slice(0, 69).trim()}…`;
  }
  return cleaned.replace(/[:\-–—,]+$/, '').trim();
}

/**
 * Parses a caption or free-form Hebrew/English recipe text into structured
 * title, ingredients, steps, prep/cook minutes, and servings.
 */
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

  // Check if caption contains explicit Ingredients or Steps section headers
  const hasExplicitSections = lines.some((l) => {
    const s = l.replace(/^[\s•▪︎▸►✅✔☑️🔸🔹▪️⭐🍽️🥘🧁🔥✨\-–—*]+/, '').trim();
    return INGREDIENT_HEADERS.some((rx) => rx.test(s)) || STEP_HEADERS.some((rx) => rx.test(s));
  });

  const introLines = [];
  const ingredients = [];
  const steps = [];
  let mode = hasExplicitSections ? 'intro' : 'auto';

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

    if (mode === 'intro') {
      introLines.push(stripped);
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

    // Auto heuristic when caption has no explicit section titles
    if (introLines.length === 0 && i === 0 && stripped.length <= 95 && !INGREDIENT_UNIT_REGEX.test(stripped)) {
      introLines.push(stripped);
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

  const title = deriveTitleFromIntro(introLines);

  // Detect servings
  let servings = 4;
  const servingsMatch = cleaned.match(/(?:ל-?|כ-?)?(\d+)\s*(?:מנות|סועדים|יחידות|servings?|portions?)/i);
  if (servingsMatch) {
    const parsed = parseInt(servingsMatch[1], 10);
    if (parsed >= 1 && parsed <= 40) servings = parsed;
  }

  // Sum up cook minutes mentioned in steps (e.g. "כ־30 דקות" + "כ־20 דקות" = 50 min)
  let cookMinutes = 0;
  const stepBlock = steps.length > 0 ? steps.join('\n') : cleaned;
  const minMatches = [...stepBlock.matchAll(/(?:כ[־\-–]?)?(\d+)\s*(?:דקות|דק׳|דק'|minutes?|mins?)/gi)];
  for (const m of minMatches) {
    const val = parseInt(m[1], 10);
    if (val >= 1 && val <= 240) cookMinutes += val;
  }
  if (cookMinutes > 360) cookMinutes = Math.min(360, parseInt(minMatches[0]?.[1] || '0', 10));

  return {
    title,
    ingredients,
    steps,
    servings,
    prepMinutes: 0,
    cookMinutes
  };
}

/**
 * Extracts username, thumbnail, and full multiline caption text from Meta's
 * official public `/p/<shortcode>/embed/captioned/` HTML.
 */
function parseInstagramEmbedHtml(html) {
  const authorMatch = html.match(/class="CaptionUsername"[^>]*>([^<]+)<\/a>/i);
  const author = authorMatch ? decodeHtmlEntities(authorMatch[1]).trim() : '';

  const imgMatch =
    html.match(/class="EmbeddedMediaImage"[^>]+src="([^"]+)"/i) ||
    html.match(/src="([^"]+)"[^>]+class="EmbeddedMediaImage"/i);
  const imageUrl = imgMatch ? decodeHtmlEntities(imgMatch[1]).trim() : '';

  const capStart = html.indexOf('class="Caption"');
  if (capStart < 0) {
    return { author, imageUrl, caption: '' };
  }

  const slice = html.slice(capStart, capStart + 25000);
  const bodyStart = slice.indexOf('>') + 1;
  let body = slice.slice(bodyStart);

  // Stop before CaptionComments or Footer
  const endMarkers = ['<div class="CaptionComments"', '<div class="Footer"'];
  let cutIdx = body.length;
  for (const marker of endMarkers) {
    const idx = body.indexOf(marker);
    if (idx >= 0 && idx < cutIdx) cutIdx = idx;
  }
  body = body.slice(0, cutIdx);

  // Remove the leading <a class="CaptionUsername">...</a>
  body = body.replace(/^[\s]*<a[^>]+class="CaptionUsername"[^>]*>[\s\S]*?<\/a>/i, '');

  // Convert <br> / <p> to real newlines, strip remaining tags, decode entities
  const caption = decodeHtmlEntities(
    body
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { author, imageUrl, caption };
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
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    // For Instagram Reels/Posts, Meta's official /p/<shortcode>/embed/captioned/
    // returns the public caption HTML, author username, and thumbnail automatically.
    if (ig) {
      const embedResp = await fetch(ig.captionEmbedUrl, {
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'Accept-Language': 'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7'
        }
      });

      if (embedResp.ok) {
        const html = await embedResp.text();
        const igData = parseInstagramEmbedHtml(html);
        if (igData.author) result.author = `@${igData.author}`;
        if (igData.imageUrl) result.imageUrl = igData.imageUrl;

        if (igData.caption && igData.caption.length > 10) {
          const parsed = parseRecipeText(igData.caption);
          result.title = parsed.title || `${result.author} — מתכון`;
          result.ingredients = parsed.ingredients;
          result.steps = parsed.steps;
          result.servings = parsed.servings;
          result.cookMinutes = parsed.cookMinutes;
          result.notes = igData.caption;
          result.needsCaptionPaste =
            result.ingredients.length === 0 && result.steps.length === 0;
          return result;
        }
      }
      result.title = `Instagram Reel (${ig.shortcode})`;
      return result;
    }

    // Regular recipe websites & Pinterest
    const resp = await fetch(normalizedUrl, {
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

      result.title = ogTitle.trim() || result.author;
      if (ogDesc) {
        const parsed = parseRecipeText(ogDesc);
        result.ingredients = parsed.ingredients;
        result.steps = parsed.steps;
        result.notes = ogDesc.trim();
      }
    }
  } catch {
    // Graceful fallback if private account or network times out
  } finally {
    clearTimeout(timeout);
  }

  if (!result.title) {
    result.title = ig ? `Instagram Reel (${ig.shortcode})` : `Recipe from ${result.author}`;
  }

  return result;
}

// Kitchen helpers: step timer detection (Hebrew + English), servings scaling, and Web Audio chime

export interface DetectedTimer {
  label: string;
  seconds: number;
}

/**
 * Extracts clickable timer suggestions from recipe step text (Hebrew & English).
 * Examples: "10 דקות", "חצי שעה", "2 שעות", "35 min", "45 sec", "1.5 hours"
 */
export function extractTimersFromStep(stepText: string): DetectedTimer[] {
  const results: DetectedTimer[] = [];
  const seen = new Set<number>();

  if (/רבע\s*שעה/.test(stepText)) {
    seen.add(900);
    results.push({ label: '15 דק׳', seconds: 900 });
  }
  if (/חצי\s*שעה/.test(stepText)) {
    seen.add(1800);
    results.push({ label: '30 דק׳', seconds: 1800 });
  }
  if (/שעתיים/.test(stepText)) {
    seen.add(7200);
    results.push({ label: '2 שע׳', seconds: 7200 });
  }

  const patterns: Array<{ rx: RegExp; mult: number; unit: string }> = [
    {
      rx: /(?:כ[־\-–]?)?(\d+(?:\.\d+)?)\s*(?:שעות|שעה|שע׳|hours?|hrs?|hr)(?=$|[\s,.;:!?()\-–—])/gi,
      mult: 3600,
      unit: 'שע׳'
    },
    {
      rx: /(?:כ[־\-–]?)?(\d+(?:\.\d+)?)\s*(?:דקות|דקה|דק׳|דק'|minutes?|mins?|min)(?=$|[\s,.;:!?()\-–—])/gi,
      mult: 60,
      unit: 'דק׳'
    },
    {
      rx: /(?:כ[־\-–]?)?(\d+)\s*(?:שניות|שנייה|שנ׳|seconds?|secs?|sec)(?=$|[\s,.;:!?()\-–—])/gi,
      mult: 1,
      unit: 'שנ׳'
    }
  ];

  for (const { rx, mult, unit } of patterns) {
    let m: RegExpExecArray | null;
    while ((m = rx.exec(stepText)) !== null) {
      const value = parseFloat(m[1]);
      if (!isFinite(value) || value <= 0) continue;
      const seconds = Math.round(value * mult);
      if (seconds < 5 || seconds > 12 * 3600 || seen.has(seconds)) continue;
      seen.add(seconds);
      results.push({ label: `${m[1]} ${unit}`, seconds });
    }
  }

  // Standalone "שעה" (1 hour) when not preceded by a number or "חצי"/"רבע"
  if (
    !seen.has(3600) &&
    !/(?:חצי|רבע|\d+)\s*שעה/.test(stepText) &&
    /(?:^|[\s,(־\-])(?:למשך\s+|כ[־\-]?)?שעה(?=$|[\s,.;:!?()\-–—])/.test(stepText)
  ) {
    seen.add(3600);
    results.push({ label: 'שעה', seconds: 3600 });
  }

  return results.slice(0, 3);
}

/**
 * Scales leading numeric quantities in an ingredient string by `factor`.
 * E.g. "500 גרם פסטה" * 1.5 -> "750 גרם פסטה"
 */
export function scaleIngredientLine(line: string, factor: number): string {
  if (Math.abs(factor - 1) < 0.001) return line;
  return line.replace(/(^|\s)(\d+(?:[./]\d+)?)(?=\s|$)/g, (match, prefix, numStr) => {
    let val = 0;
    if (numStr.includes('/')) {
      const [a, b] = numStr.split('/').map(Number);
      if (!b) return match;
      val = a / b;
    } else {
      val = parseFloat(numStr);
    }
    if (!isFinite(val)) return match;
    const scaled = val * factor;
    const rounded =
      scaled >= 10 ? Math.round(scaled * 10) / 10 : Math.round(scaled * 100) / 100;
    const formatted = Number.isInteger(rounded) ? String(rounded) : String(rounded);
    return `${prefix}${formatted}`;
  });
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

/**
 * Pleasant multi-tone kitchen chime synthesized via Web Audio API (works offline on Android WebView).
 */
export function playKitchenChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1108.73, 1318.51, 1760];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.58);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1500);
  } catch {
    // Ignore audio restrictions if user hasn't tapped yet
  }
}

export function isHebrewText(text: string): boolean {
  return /[\u0590-\u05FF]/.test(text);
}

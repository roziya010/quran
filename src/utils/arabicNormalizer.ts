import { ExpectedWordToken, QuranAyah } from '../types';

const WAQF_AND_MARKS_ONLY_RE = /^[\u06D6-\u06ED\u06DE\u06E9۩۞ۖۗۘۙۚۛۜ\s]+$/;

// Uthmani orthographic differences relative to standard Imlaei speech output
const UTHMANI_SPECIAL_MAP: Record<string, string> = {
  الصلوة: 'الصلاة',
  صلوة: 'صلاة',
  صلوتك: 'صلاتك',
  صلوتهم: 'صلاتهم',
  الزكوة: 'الزكاة',
  زكوة: 'زكاة',
  الحيوة: 'الحياة',
  حيوة: 'حياة',
  الربوا: 'الربا',
  ربوا: 'ربا',
  بالغدوة: 'بالغداة',
  كمشكوة: 'كمشكاة',
  النجوة: 'النجاة',
  منوة: 'مناة',
  يايها: 'ياايها',
  ياأيها: 'ياايها',
  يبني: 'يابني',
  يموسي: 'ياموسي',
  يعيسي: 'ياعيسي',
  ينوح: 'يانوح',
  هؤلاء: 'هاولاء',
  اولئك: 'اوليك',
  واولئك: 'واوليك',
  الرحمن: 'الرحمان',
  لكن: 'لاكن',
  ولكن: 'ولاكن',
  ذلك: 'ذالك',
  هذا: 'هاذا',
  هذه: 'هاذه',
  هذان: 'هاذان',
  اولي: 'اولى',
  سبحن: 'سبحان',
  العلمين: 'العالمين',
  ملكي: 'مالكي',
  ملك: 'مالك',
};

export function isQuranSymbolOnly(token: string): boolean {
  return !token || WAQF_AND_MARKS_ONLY_RE.test(token);
}

/**
 * Normalizes any Arabic string (Uthmani or standard speech-to-text)
 * for accurate consonantal word comparison.
 */
export function normalizeArabicWord(raw: string): string {
  if (!raw) return '';
  let s = raw
    // Remove BOM, tatweel, harakat, shadda, sukun, small alif/waw/ya, Quran pause marks
    .replace(/[\uFEFF\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u06DE\u06E9]/g, '')
    // Remove punctuation & Arabic ornamental symbols
    .replace(/[.,،؛؟!:"'«»()\[\]{}۝۩۞ۖۗۘۙۚۛۜ\-_/\\]/g, '')
    // Normalize alif forms (alif wasla, hamza above/below, madda) -> bare alif
    .replace(/[\u0671\u0622\u0623\u0625\u0672\u0673]/g, 'ا')
    // Normalize bare hamza/waw-hamza/ya-hamza where ASR omits hamza
    .replace(/\u0624/g, 'و')
    .replace(/\u0626/g, 'ي')
    // Alif maqsura -> ya
    .replace(/\u0649/g, 'ي')
    // Taa marbuta -> haa (common ASR variation at pause)
    .replace(/\u0629/g, 'ه')
    // Strip Uthmani silent circle over alif/waw
    .replace(/\u06DF/g, '')
    .trim();

  if (!s) return '';
  if (UTHMANI_SPECIAL_MAP[s]) {
    s = UTHMANI_SPECIAL_MAP[s];
  }
  return s;
}

/**
 * Generates an expanded set of canonical orthographic forms for a Quranic word
 * so standard speech recognition variants (like "الصلاة" vs "الصلوة" or "الرحمان" vs "الرحمن")
 * match reliably without false alarms.
 */
export function buildAcceptedForms(uthmaniWord: string, cleanWord?: string): string[] {
  const forms = new Set<string>();
  const uNorm = normalizeArabicWord(uthmaniWord);
  if (uNorm) forms.add(uNorm);

  if (cleanWord) {
    const cNorm = normalizeArabicWord(cleanWord);
    if (cNorm) {
      forms.add(cNorm);
      // Handle spaced vocatives in clean text like "يا ايها" -> "ياايها"
      const joined = cNorm.replace(/\s+/g, '');
      if (joined) forms.add(joined);
    }
  }

  // Add reverse Uthmani equivalents (e.g. الرحمن <-> الرحمان, مالك <-> ملك)
  for (const existing of [...forms]) {
    if (existing.endsWith('ه') && existing.length > 2) {
      forms.add(existing.slice(0, -1) + 'ت');
    }
    if (UTHMANI_SPECIAL_MAP[existing]) {
      forms.add(UTHMANI_SPECIAL_MAP[existing]);
    }
    for (const [k, v] of Object.entries(UTHMANI_SPECIAL_MAP)) {
      if (v === existing) forms.add(k);
    }
    // Strip trailing standalone hamza if ASR drops it (e.g. السماء -> السما)
    if (existing.endsWith('ء') && existing.length > 2) {
      forms.add(existing.slice(0, -1));
    }
    // Common Uthmani plural waw+alif vs waw only (امنوا vs امنو)
    if (existing.endsWith('وا') && existing.length > 3) {
      forms.add(existing.slice(0, -1));
    }
  }

  return [...forms];
}

/**
 * Splits a list of Ayahs into word tokens, aligning Uthmani display words
 * with verified Simple Clean words so Uthmani words like يَٰٓأَيُّهَا map cleanly
 * to standard STT output "يا أيها".
 */
export function tokenizeAyahsToWords(surahNumber: number, ayahs: QuranAyah[]): ExpectedWordToken[] {
  const tokens: ExpectedWordToken[] = [];
  let globalWordIdx = 0;

  for (const ayah of ayahs) {
    const uthWords = ayah.t.split(/\s+/).filter((w) => w && !isQuranSymbolOnly(w));
    const clnWords = ayah.c.split(/\s+/).filter((w) => w && !isQuranSymbolOnly(w));

    // Align clean words onto Uthmani words cleanly (handles rare 1-to-2 splits like يَٰٓأَيُّهَا -> يا أيها)
    let cIdx = 0;
    for (let uIdx = 0; uIdx < uthWords.length; uIdx++) {
      const uth = uthWords[uIdx];
      let matchedClean = clnWords[cIdx] || '';

      if (clnWords.length > uthWords.length && cIdx + 1 < clnWords.length) {
        const uNorm = normalizeArabicWord(uth);
        const c1 = normalizeArabicWord(clnWords[cIdx]);
        const c2 = normalizeArabicWord(clnWords[cIdx + 1]);
        const merged = c1 + c2;
        // If joining two clean words is closer to the Uthmani token (e.g. يا + ايها == يايها)
        if (
          uth.includes('يَٰ') ||
          uth.includes('يَٰٓ') ||
          levenshteinSimilarity(uNorm, merged) > levenshteinSimilarity(uNorm, c1) + 0.12
        ) {
          matchedClean = `${clnWords[cIdx]} ${clnWords[cIdx + 1]}`;
          cIdx += 2;
        } else {
          cIdx += 1;
        }
      } else {
        cIdx += 1;
      }

      const norm = normalizeArabicWord(matchedClean ? matchedClean.replace(/\s+/g, '') : uth);
      tokens.push({
        wordIndex: globalWordIdx++,
        surahNumber,
        ayahNumber: ayah.i,
        juz: ayah.j,
        uthmani: uth,
        clean: matchedClean || uth,
        norm,
        acceptedNorms: buildAcceptedForms(uth, matchedClean),
      });
    }
  }

  return tokens;
}

/**
 * Tokenizes Arabic Speech Recognition transcript text, collapsing split vocatives
 * (e.g. "يا أيها" -> "ياأيها" when useful) while keeping original surface tokens.
 */
export function tokenizeTranscript(text: string): { raw: string; norm: string }[] {
  if (!text.trim()) return [];
  const rawTokens = text
    .trim()
    .split(/\s+/)
    .filter((w) => {
      const norm = normalizeArabicWord(w);
      return norm.length > 0;
    });

  return rawTokens.map((raw) => ({
    raw,
    norm: normalizeArabicWord(raw),
  }));
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function levenshteinSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;
  const dist = levenshteinDistance(a, b);
  return Math.max(0, 1 - dist / Math.max(a.length, b.length));
}

// Letters commonly confused by generic ASR engines rather than true memorization failures
const ACOUSTIC_CONFUSABLE_GROUPS = [
  new Set(['ت', 'ط']),
  new Set(['د', 'ض']),
  new Set(['ذ', 'ز', 'ظ']),
  new Set(['س', 'ص', 'ث']),
  new Set(['ه', 'ح']),
  new Set(['ق', 'ك']),
  new Set(['ا', 'ع', 'ء']),
];

export function isAcousticallyCloseArabic(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;

  const sim = levenshteinSimilarity(a, b);
  if (sim >= 0.72) return true;

  if (a.length === b.length) {
    let nonConfusableDiffs = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue;
      const inSameGroup = ACOUSTIC_CONFUSABLE_GROUPS.some(
        (g) => g.has(a[i]) && g.has(b[i])
      );
      if (!inSameGroup) nonConfusableDiffs++;
    }
    if (nonConfusableDiffs === 0) return true;
  }

  return false;
}

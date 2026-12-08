import {
  DetectedMistake,
  ExpectedWordToken,
  MistakeClassification,
  RecitationHideMode,
  RecitationSessionReport,
  RecitedWordResult,
} from '../types';
import {
  isAcousticallyCloseArabic,
  levenshteinSimilarity,
  tokenizeTranscript,
} from './arabicNormalizer';

export interface AlignmentSnapshot {
  wordResults: RecitedWordResult[];
  extraWords: string[];
  mistakes: DetectedMistake[];
  currentWordIndex: number;
  currentAyahNumber: number;
  correctCount: number;
  incorrectCount: number;
  missingCount: number;
  confirmedMistakeCount: number;
  uncertainCount: number;
}

function bestWordMatch(
  expected: ExpectedWordToken,
  spokenTokens: { raw: string; norm: string }[]
): { matched: boolean; sim: number; chosenRaw: string; chosenNorm: string } {
  let bestSim = 0;
  let chosenRaw = spokenTokens[0]?.raw || '';
  let chosenNorm = spokenTokens[0]?.norm || '';

  for (const sp of spokenTokens) {
    for (const acc of expected.acceptedNorms) {
      if (sp.norm === acc) {
        return { matched: true, sim: 1, chosenRaw: sp.raw, chosenNorm: sp.norm };
      }
      const sim = levenshteinSimilarity(sp.norm, acc);
      if (sim > bestSim) {
        bestSim = sim;
        chosenRaw = sp.raw;
        chosenNorm = sp.norm;
      }
    }
  }

  return { matched: false, sim: bestSim, chosenRaw, chosenNorm };
}

/**
 * Performs continuous, fault-tolerant sequence alignment between expected Quranic words
 * and live recognized Arabic speech tokens (merging split vocatives automatically when needed).
 *
 * Uses Needleman-Wunsch prefix-free end-gap alignment (transcript aligns to a prefix of expectedWords)
 * so reciters are never penalized for verses they haven't reached yet, and skipped/wrong words
 * automatically re-sync on the very next matching word without interrupting recitation.
 */
export function computeRecitationAlignment(
  expectedWords: ExpectedWordToken[],
  surahName: string,
  finalTranscript: string,
  interimTranscript: string,
  alternativeTranscripts: string[] = [],
  interimSettled = false
): AlignmentSnapshot {
  const finalTokens = tokenizeTranscript(finalTranscript);
  const rawInterimTokens = tokenizeTranscript(interimTranscript);

  // Completed interim words (all except the actively-forming last word, or all if speaker paused >= 850ms)
  // are evaluated immediately so red underlines and vibration trigger in real time as the user recites!
  const settledInterimCount =
    rawInterimTokens.length === 0
      ? 0
      : interimSettled
      ? rawInterimTokens.length
      : Math.max(0, rawInterimTokens.length - 1);

  const combinedSpokenTokens = [
    ...finalTokens,
    ...rawInterimTokens.slice(0, settledInterimCount),
  ];
  const trailingInterimTokens = rawInterimTokens.slice(settledInterimCount);

  // Build per-position alternative hypotheses from SpeechRecognition maxAlternatives
  const altTokensList = alternativeTranscripts.map((t) => tokenizeTranscript(t));

  // Merge adjacent split vocatives in spoken transcript if next two tokens combine into an expected token
  const mergedFinalTokens: { raw: string; norm: string; alts: { raw: string; norm: string }[] }[] = [];
  for (let i = 0; i < combinedSpokenTokens.length; i++) {
    const cur = combinedSpokenTokens[i];
    const next = combinedSpokenTokens[i + 1];
    let merged = false;
    if (next && (cur.norm === 'يا' || cur.norm === 'في' || cur.norm === 'ما' || cur.norm === 'ان')) {
      const joinedNorm = cur.norm + next.norm;
      if (expectedWords.some((ew) => ew.acceptedNorms.includes(joinedNorm))) {
        mergedFinalTokens.push({
          raw: `${cur.raw} ${next.raw}`,
          norm: joinedNorm,
          alts: [{ raw: `${cur.raw} ${next.raw}`, norm: joinedNorm }],
        });
        i += 1;
        merged = true;
      }
    }
    if (!merged) {
      const alts: { raw: string; norm: string }[] = [cur];
      for (const altArr of altTokensList) {
        const candidate = altArr[i];
        if (candidate && candidate.norm !== cur.norm) {
          alts.push(candidate);
        }
      }
      mergedFinalTokens.push({ ...cur, alts });
    }
  }

  const N = expectedWords.length;
  const M = mergedFinalTokens.length;

  const results: RecitedWordResult[] = expectedWords.map((ew) => ({
    wordIndex: ew.wordIndex,
    surahNumber: ew.surahNumber,
    ayahNumber: ew.ayahNumber,
    expectedUthmani: ew.uthmani,
    expectedClean: ew.clean,
    recognizedWord: null,
    status: 'pending',
    classification: null,
    similarityScore: 0,
  }));

  const extraWords: string[] = [];
  const mistakes: DetectedMistake[] = [];
  let reachedExpectedEnd = 0;

  if (N > 0 && M > 0) {
    // Prefix-alignment DP: align ALL M spoken finalized tokens to a prefix [0..endE] of expectedWords
    // Restrict expected horizon reasonably ahead of spoken length so DP stays instant (<2ms) even on long surahs
    const horizon = Math.min(N, M + Math.max(24, Math.ceil(M * 0.45)));

    const NEG_INF = -1e9;
    const cols = horizon + 1;
    const dp = new Float32Array((M + 1) * cols);
    // op: 1 = diag (align token i-1 to expected j-1), 2 = skip expected (missing), 3 = skip spoken (extra)
    const op = new Uint8Array((M + 1) * cols);

    for (let i = 0; i <= M; i++) {
      for (let j = 0; j < cols; j++) {
        dp[i * cols + j] = NEG_INF;
      }
    }
    dp[0] = 0;
    for (let j = 1; j <= horizon; j++) {
      // Skips before starting are gently penalized so alignment anchors at the start of recitation
      dp[j] = dp[j - 1] - 1.6;
      op[j] = 2;
    }
    for (let i = 1; i <= M; i++) {
      dp[i * cols] = dp[(i - 1) * cols] - 1.6;
      op[i * cols] = 3;
    }

    for (let i = 1; i <= M; i++) {
      const tok = mergedFinalTokens[i - 1];
      for (let j = 1; j <= horizon; j++) {
        const exp = expectedWords[j - 1];
        const m = bestWordMatch(exp, tok.alts);
        let subScore = -2.2;
        if (m.matched || m.sim >= 0.92) {
          subScore = 3.2;
        } else if (isAcousticallyCloseArabic(exp.norm, m.chosenNorm) || m.sim >= 0.68) {
          subScore = 0.8;
        } else {
          subScore = -1.6 + m.sim * 0.8;
        }

        const diag = dp[(i - 1) * cols + (j - 1)] + subScore;
        const skipExp = dp[i * cols + (j - 1)] - 2.1; // missing Quran word
        const skipSpk = dp[(i - 1) * cols + j] - 1.7; // extra spoken word

        if (diag >= skipExp && diag >= skipSpk) {
          dp[i * cols + j] = diag;
          op[i * cols + j] = 1;
        } else if (skipExp >= skipSpk) {
          dp[i * cols + j] = skipExp;
          op[i * cols + j] = 2;
        } else {
          dp[i * cols + j] = skipSpk;
          op[i * cols + j] = 3;
        }
      }
    }

    // Find best ending expected index j for all M spoken words (free suffix of unrecited verses!)
    let bestJ = 0;
    let bestScore = NEG_INF;
    for (let j = 0; j <= horizon; j++) {
      const sc = dp[M * cols + j];
      if (sc > bestScore) {
        bestScore = sc;
        bestJ = j;
      }
    }
    reachedExpectedEnd = bestJ;

    // Backtrack alignment path
    const path: { type: 'diag' | 'missing' | 'extra'; i: number; j: number }[] = [];
    let ci = M;
    let cj = bestJ;
    while (ci > 0 || cj > 0) {
      const move = op[ci * cols + cj];
      if (move === 1 && ci > 0 && cj > 0) {
        path.push({ type: 'diag', i: ci - 1, j: cj - 1 });
        ci--;
        cj--;
      } else if (move === 2 && cj > 0) {
        path.push({ type: 'missing', i: ci, j: cj - 1 });
        cj--;
      } else if (ci > 0) {
        path.push({ type: 'extra', i: ci - 1, j: cj });
        ci--;
      } else {
        break;
      }
    }
    path.reverse();

    for (const step of path) {
      if (step.type === 'extra') {
        extraWords.push(mergedFinalTokens[step.i].raw);
      } else if (step.type === 'missing') {
        const exp = expectedWords[step.j];
        results[step.j] = {
          ...results[step.j],
          status: 'missing',
          classification: 'missing_word',
          recognizedWord: null,
          similarityScore: 0,
        };
        mistakes.push({
          id: `m-${exp.surahNumber}-${exp.ayahNumber}-${exp.wordIndex}`,
          surahNumber: exp.surahNumber,
          surahName,
          ayahNumber: exp.ayahNumber,
          wordIndex: exp.wordIndex,
          expectedWord: exp.uthmani,
          expectedClean: exp.clean,
          recognizedWord: '(Skipped / not detected)',
          classification: 'missing_word',
          explanation: 'Word appeared to be skipped before advancing to subsequent Quranic words.',
        });
      } else if (step.type === 'diag') {
        const exp = expectedWords[step.j];
        const tok = mergedFinalTokens[step.i];
        const m = bestWordMatch(exp, tok.alts);
        if (m.matched || m.sim >= 0.86) {
          results[step.j] = {
            ...results[step.j],
            status: 'correct',
            classification: null,
            recognizedWord: m.chosenRaw,
            similarityScore: m.sim,
          };
        } else {
          const isUncertain =
            isAcousticallyCloseArabic(exp.norm, m.chosenNorm) || m.sim >= 0.62;
          const classification: MistakeClassification = isUncertain
            ? 'uncertain_pronunciation'
            : 'confirmed_text_mismatch';
          results[step.j] = {
            ...results[step.j],
            status: 'incorrect',
            classification,
            recognizedWord: m.chosenRaw,
            similarityScore: m.sim,
          };
          mistakes.push({
            id: `w-${exp.surahNumber}-${exp.ayahNumber}-${exp.wordIndex}`,
            surahNumber: exp.surahNumber,
            surahName,
            ayahNumber: exp.ayahNumber,
            wordIndex: exp.wordIndex,
            expectedWord: exp.uthmani,
            expectedClean: exp.clean,
            recognizedWord: m.chosenRaw,
            classification,
            explanation: isUncertain
              ? 'Close Arabic spelling/letter similarity detected. Speech recognition cannot reliably judge Tajweed or Makharij — verify pronunciation carefully.'
              : 'Confirmed text mismatch: speech recognition understood a clearly different word than expected.',
          });
        }
      }
    }
  }

  // Tentatively highlight the actively-forming trailing interim word forward from reachedExpectedEnd
  // WITHOUT marking red errors prematurely while the user is mid-syllable
  let liveCursor = reachedExpectedEnd;
  for (const itok of trailingInterimTokens) {
    if (liveCursor >= N) break;
    // Look ahead up to 2 words in case interim contains an extra syllable
    for (let look = 0; look <= 2 && liveCursor + look < N; look++) {
      const candidate = expectedWords[liveCursor + look];
      const m = bestWordMatch(candidate, [itok]);
      if (m.matched || m.sim >= 0.72) {
        results[liveCursor + look] = {
          ...results[liveCursor + look],
          status: 'tentative_correct',
          recognizedWord: itok.raw,
          similarityScore: m.sim,
        };
        liveCursor = liveCursor + look + 1;
        break;
      }
    }
  }

  let correctCount = 0;
  let incorrectCount = 0;
  let missingCount = 0;
  let confirmedMistakeCount = 0;
  let uncertainCount = 0;

  for (const r of results) {
    if (r.status === 'correct') correctCount++;
    else if (r.status === 'incorrect') {
      incorrectCount++;
      if (r.classification === 'confirmed_text_mismatch') confirmedMistakeCount++;
      else uncertainCount++;
    } else if (r.status === 'missing') {
      missingCount++;
      confirmedMistakeCount++;
    }
  }

  const clampedCursor = Math.min(Math.max(liveCursor, reachedExpectedEnd), Math.max(0, N - 1));
  const currentAyahNumber = expectedWords[clampedCursor]?.ayahNumber || expectedWords[0]?.ayahNumber || 1;

  return {
    wordResults: results,
    extraWords,
    mistakes,
    currentWordIndex: clampedCursor,
    currentAyahNumber,
    correctCount,
    incorrectCount,
    missingCount,
    confirmedMistakeCount,
    uncertainCount,
  };
}

/**
 * Generates an honest, verified post-STOP recitation report based strictly
 * on actual aligned speech-recognition results.
 */
export function buildRecitationReport(params: {
  surahNumber: number;
  surahName: string;
  surahArabicName: string;
  startAyah: number;
  endAyah: number;
  juzNumber: number;
  hideMode: RecitationHideMode;
  alignment: AlignmentSnapshot;
  transcript: string;
  durationSeconds: number;
  interrupted: boolean;
}): RecitationSessionReport {
  const {
    surahNumber,
    surahName,
    surahArabicName,
    startAyah,
    endAyah,
    juzNumber,
    hideMode,
    alignment,
    transcript,
    durationSeconds,
    interrupted,
  } = params;

  const totalWords = alignment.wordResults.length;
  const attemptedWords =
    alignment.correctCount + alignment.incorrectCount + alignment.missingCount;

  // Group word results per Ayah to identify Ayahs completed correctly vs needing revision
  const ayahMap = new Map<number, { total: number; attempted: number; correct: number; mistakes: number }>();
  for (const w of alignment.wordResults) {
    const entry = ayahMap.get(w.ayahNumber) || { total: 0, attempted: 0, correct: 0, mistakes: 0 };
    entry.total++;
    if (w.status === 'correct') {
      entry.attempted++;
      entry.correct++;
    } else if (w.status === 'incorrect' || w.status === 'missing') {
      entry.attempted++;
      entry.mistakes++;
    }
    ayahMap.set(w.ayahNumber, entry);
  }

  const ayahsCompletedCorrectly: number[] = [];
  const ayahsNeedingRevision: number[] = [];

  for (const [ayahNum, stats] of ayahMap.entries()) {
    if (stats.attempted === 0) continue;
    if (stats.mistakes === 0 && stats.correct === stats.total) {
      ayahsCompletedCorrectly.push(ayahNum);
    } else if (stats.mistakes > 0) {
      ayahsNeedingRevision.push(ayahNum);
    }
  }

  const extraCount = alignment.extraWords.length;
  const denominator = Math.max(1, attemptedWords + extraCount);
  const accuracyPercent =
    attemptedWords === 0 ? 0 : Math.round((alignment.correctCount / denominator) * 100);

  const now = new Date();
  const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  // Include extra word notices in full mistake list if any
  const extraMistakes: DetectedMistake[] = alignment.extraWords.map((ew, idx) => ({
    id: `extra-${surahNumber}-${idx}`,
    surahNumber,
    surahName,
    ayahNumber: alignment.currentAyahNumber,
    wordIndex: -1,
    expectedWord: '(No extra word expected)',
    expectedClean: '',
    recognizedWord: ew,
    classification: 'extra_word',
    explanation: 'Extra spoken word or repetition detected beyond the expected Quranic text.',
  }));

  return {
    id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    dateKey,
    surahNumber,
    surahName,
    surahArabicName,
    startAyah,
    endAyah,
    juzNumber,
    hideMode,
    totalWords,
    attemptedWords,
    correctWords: alignment.correctCount,
    incorrectWords: alignment.incorrectCount,
    missingWords: alignment.missingCount,
    extraWords: extraCount,
    accuracyPercent,
    confirmedMistakesCount: alignment.confirmedMistakeCount + extraCount,
    uncertainCount: alignment.uncertainCount,
    ayahsCompletedCorrectly,
    ayahsNeedingRevision,
    mistakes: [...alignment.mistakes, ...extraMistakes],
    extraRecognizedWords: alignment.extraWords,
    transcript: transcript.trim(),
    durationSeconds,
    interrupted,
  };
}

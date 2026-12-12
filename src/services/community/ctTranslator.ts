import { CT_SLANG_DICTIONARY, CtSlangEntry } from '../../data/ctSlang';

export interface CtTranslationResult {
  original: string;
  normalized: string;
  matchedEntries: CtSlangEntry[];
  suggestedEntries: CtSlangEntry[];
  simpleEnglish: string;
  beginnerExplanation: string;
  exampleConversation: string;
  lofiReaction: string;
  mode: 'exact_term' | 'phrase_match' | 'suggestions_only' | 'empty';
}

const RECENT_SLANG_STORAGE_KEY = 'lofi_quest_recent_slang_v1';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function cleanPhraseText(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

function findAliasMatches(inputLower: string): Array<{ entry: CtSlangEntry; alias: string; index: number }> {
  const hits: Array<{ entry: CtSlangEntry; alias: string; index: number }> = [];
  const seenIds = new Set<string>();

  // Match longer multi-word aliases before single words so "rug pull" matches before "rug"
  const candidates: Array<{ entry: CtSlangEntry; alias: string }> = [];
  for (const entry of CT_SLANG_DICTIONARY) {
    candidates.push({ entry, alias: entry.term.toLowerCase() });
    for (const alias of entry.aliases) {
      candidates.push({ entry, alias: alias.toLowerCase() });
    }
  }
  candidates.sort((a, b) => b.alias.length - a.alias.length);

  for (const { entry, alias } of candidates) {
    if (seenIds.has(entry.id)) continue;
    const regex = new RegExp(`(^|[^a-z0-9])${escapeRegex(alias)}($|[^a-z0-9])`, 'i');
    const match = regex.exec(inputLower);
    if (match) {
      const offset = match.index + (match[1]?.length || 0);
      seenIds.add(entry.id);
      hits.push({ entry, alias, index: offset });
    }
  }

  return hits.sort((a, b) => a.index - b.index);
}

function rewriteSentencePlainEnglish(original: string, matched: CtSlangEntry[]): string {
  let rewritten = original;
  const pairs: Array<{ alias: string; replacement: string }> = [];
  for (const entry of matched) {
    pairs.push({ alias: entry.term, replacement: entry.inlineEnglish });
    for (const alias of entry.aliases) {
      pairs.push({ alias, replacement: entry.inlineEnglish });
    }
  }
  pairs.sort((a, b) => b.alias.length - a.alias.length);

  for (const { alias, replacement } of pairs) {
    const regex = new RegExp(`(^|[^a-z0-9])(${escapeRegex(alias)})(?=$|[^a-z0-9])`, 'gi');
    rewritten = rewritten.replace(regex, (_full, prefix) => `${prefix}[${replacement}]`);
  }
  return rewritten;
}

function findClosestSuggestions(input: string): CtSlangEntry[] {
  const tokens = input
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  const scored: Array<{ entry: CtSlangEntry; score: number }> = [];
  for (const entry of CT_SLANG_DICTIONARY) {
    const keys = [entry.term.toLowerCase(), ...entry.aliases.map((a) => a.toLowerCase())];
    let bestDist = 99;
    for (const token of tokens) {
      for (const key of keys) {
        if (key.includes(token) || token.includes(key)) {
          bestDist = Math.min(bestDist, 0.5);
        } else {
          const dist = levenshtein(token, key);
          const maxLen = Math.max(token.length, key.length);
          if (dist <= 2 && maxLen >= 3) {
            bestDist = Math.min(bestDist, dist);
          }
        }
      }
    }
    if (bestDist <= 2) {
      scored.push({ entry, score: bestDist });
    }
  }

  return scored
    .sort((a, b) => a.score - b.score)
    .slice(0, 4)
    .map((s) => s.entry);
}

export function translateCtPhrase(rawInput: string): CtTranslationResult {
  const original = cleanPhraseText(rawInput);
  if (!original) {
    return {
      original: '',
      normalized: '',
      matchedEntries: [],
      suggestedEntries: [],
      simpleEnglish: '',
      beginnerExplanation: 'Type a Crypto Twitter term, Sui abbreviation, or full phrase above to translate it into simple English.',
      exampleConversation: 'Try typing "WAGMI", "DYOR", or "GM frens, Sui builders are cooking!"',
      lofiReaction: 'Ready when you are, Explorer! Drop any CT slang into the snow scroll.',
      mode: 'empty',
    };
  }

  const lower = original.toLowerCase();

  // Check for single exact term/alias match first for crisp, canonical Lofi responses
  const exactMatch = CT_SLANG_DICTIONARY.find(
    (entry) =>
      entry.term.toLowerCase() === lower || entry.aliases.some((alias) => alias.toLowerCase() === lower)
  );

  if (exactMatch) {
    return {
      original,
      normalized: exactMatch.term,
      matchedEntries: [exactMatch],
      suggestedEntries: [],
      simpleEnglish: `${exactMatch.term} means ${exactMatch.simpleMeaning}`,
      beginnerExplanation: exactMatch.beginnerExplanation,
      exampleConversation: exactMatch.exampleConversation,
      lofiReaction: exactMatch.lofiComment,
      mode: 'exact_term',
    };
  }

  // Multi-term sentence or phrase analysis
  const hits = findAliasMatches(lower);
  if (hits.length > 0) {
    const matchedEntries = hits.map((h) => h.entry);
    const rewritten = rewriteSentencePlainEnglish(original, matchedEntries);
    const breakdownSummaries = matchedEntries.map(
      (entry) => `${entry.term} (${entry.simpleMeaning.replace(/\.$/, '')})`
    );

    const simpleEnglish =
      matchedEntries.length === 1 && original.split(/\s+/).length <= 2
        ? `${matchedEntries[0].term} means ${matchedEntries[0].simpleMeaning}`
        : `Plain English: ${rewritten}`;

    const beginnerExplanation =
      matchedEntries.length === 1
        ? `${matchedEntries[0].beginnerExplanation}`
        : `Lofi spotted ${matchedEntries.length} CT terms here: ${breakdownSummaries.join(' · ')}. ${matchedEntries[0].beginnerExplanation}`;

    return {
      original,
      normalized: matchedEntries.map((m) => m.term).join(' + '),
      matchedEntries,
      suggestedEntries: [],
      simpleEnglish,
      beginnerExplanation,
      exampleConversation: matchedEntries[0].exampleConversation,
      lofiReaction:
        matchedEntries.length > 2
          ? 'Whoa, full Crypto Twitter fluency! Lofi decoded every single term for you.'
          : matchedEntries[0].lofiComment,
      mode: 'phrase_match',
    };
  }

  // Fuzzy fallback / honest unknown message
  const suggestions = findClosestSuggestions(original);
  return {
    original,
    normalized: original,
    matchedEntries: [],
    suggestedEntries: suggestions,
    simpleEnglish:
      suggestions.length > 0
        ? `No exact match found for "${original}" — did you mean one of the terms below?`
        : `Lofi didn't spot a known CT or Sui term in "${original}" yet.`,
    beginnerExplanation:
      suggestions.length > 0
        ? 'Tap any suggested dictionary match below for its plain-English meaning and conversation example.'
        : 'Lofi’s local CT & Sui Slang Dictionary currently covers 50 popular expressions (GM, WAGMI, DYOR, Rug Pull, zkLogin, Sui Kiosk, and more). Try searching the dictionary or picking an example phrase!',
    exampleConversation:
      suggestions.length > 0
        ? suggestions[0].exampleConversation
        : 'Example: "GM frens! DYOR before you ape in, WAGMI!"',
    lofiReaction:
      suggestions.length > 0
        ? 'Hmm, my snowy ears heard something similar! Check those close matches.'
        : 'Hmm, even Elder Bram hasn’t heard that phrase on Frostpeak yet—try another term!',
    mode: 'suggestions_only',
  };
}

export function searchCtDictionary(query: string, category = 'All'): CtSlangEntry[] {
  const q = query.trim().toLowerCase();
  return CT_SLANG_DICTIONARY.filter((entry) => {
    if (category !== 'All' && entry.category !== category) return false;
    if (!q) return true;
    return (
      entry.term.toLowerCase().includes(q) ||
      entry.simpleMeaning.toLowerCase().includes(q) ||
      entry.beginnerExplanation.toLowerCase().includes(q) ||
      entry.aliases.some((a) => a.toLowerCase().includes(q))
    );
  });
}

export interface RecentTranslationItem {
  query: string;
  summary: string;
  translatedAt: string;
}

export function loadRecentTranslations(): RecentTranslationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SLANG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function saveRecentTranslation(item: RecentTranslationItem): RecentTranslationItem[] {
  const existing = loadRecentTranslations().filter(
    (entry) => entry.query.toLowerCase() !== item.query.toLowerCase()
  );
  const next = [item, ...existing].slice(0, 10);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_SLANG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return next;
}

export function clearRecentTranslations(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RECENT_SLANG_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Copy,
  Eraser,
  Languages,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import {
  CT_SLANG_CATEGORIES,
  CT_SLANG_DICTIONARY,
  CtSlangEntry,
  EXAMPLE_CT_PHRASES,
} from '../../data/ctSlang';
import {
  CtTranslationResult,
  RecentTranslationItem,
  clearRecentTranslations,
  loadRecentTranslations,
  saveRecentTranslation,
  searchCtDictionary,
  translateCtPhrase,
} from '../../services/community/ctTranslator';
import { PlayerProfile } from '../../types/game';
import { soundFx } from '../../utils/audio';
import { LofiCharacter } from '../common/LofiArtwork';
import { TopHudBar } from '../common/TopHudBar';

const TRANSLATOR_BG = '/src/assets/images/rescue_night_backdrop_1796431188976.jpg';

interface CtTranslatorScreenProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  onRename: (name: string) => void;
  onOpenSettings: () => void;
  onOpenMarketplace: () => void;
  onOpenRewards: () => void;
  onOpenAccountUpgrade: () => void;
  onBackToHub: () => void;
}

export function CtTranslatorScreen({
  profile,
  liveSuiBalance,
  onRename,
  onOpenSettings,
  onOpenMarketplace,
  onOpenRewards,
  onOpenAccountUpgrade,
  onBackToHub,
}: CtTranslatorScreenProps) {
  const skin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];

  const [inputText, setInputText] = useState('WAGMI');
  const [result, setResult] = useState<CtTranslationResult>(() => translateCtPhrase('WAGMI'));
  const [recentList, setRecentList] = useState<RecentTranslationItem[]>(() =>
    loadRecentTranslations()
  );
  const [dictQuery, setDictQuery] = useState('');
  const [dictCategory, setDictCategory] = useState<string>('All');
  const [copied, setCopied] = useState(false);

  const filteredDictionary = useMemo(
    () => searchCtDictionary(dictQuery, dictCategory),
    [dictQuery, dictCategory]
  );

  const runTranslation = (raw: string, recordRecent = true) => {
    const res = translateCtPhrase(raw);
    setResult(res);
    if (recordRecent && res.original) {
      const next = saveRecentTranslation({
        query: res.original,
        summary: res.simpleEnglish,
        translatedAt: new Date().toISOString(),
      });
      setRecentList(next);
    }
    if (res.matchedEntries.length > 0) {
      soundFx.uiSuccess();
    } else {
      soundFx.click();
    }
  };

  const handleSelectEntry = (entry: CtSlangEntry) => {
    setInputText(entry.term);
    runTranslation(entry.term, true);
  };

  const handleClear = () => {
    soundFx.click();
    setInputText('');
    setResult(translateCtPhrase(''));
  };

  const handleCopy = async () => {
    if (!result.original) return;
    const formatted = [
      `Expression: ${result.original}`,
      `Meaning: ${result.simpleEnglish}`,
      `Explanation: ${result.beginnerExplanation}`,
      `Example: ${result.exampleConversation}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      soundFx.click();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between">
      <img
        src={TRANSLATOR_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07152b]/78 via-[#07152b]/84 to-[#061124]/95" />

      <TopHudBar
        profile={profile}
        liveSuiBalance={liveSuiBalance}
        onRename={onRename}
        onOpenSettings={onOpenSettings}
        onOpenMarketplace={onOpenMarketplace}
        onOpenRewards={onOpenRewards}
        onOpenAccountUpgrade={onOpenAccountUpgrade}
      />

      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 pb-4">
        <div className="max-w-6xl mx-auto flex flex-col gap-3">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onBackToHub();
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0b1d3a]/95 border-2 border-sky-400/55 hover:border-cyan-300 text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Community Hub</span>
              </button>

              <div>
                <h1 className="font-display font-bold text-xl sm:text-2xl text-white text-stroke-dark">
                  LOFI&apos;S CT SLANG TRANSLATOR
                </h1>
                <p className="text-[11px] sm:text-xs font-bold text-cyan-200">
                  Decode Crypto Twitter &amp; Sui Ecosystem Language · {CT_SLANG_DICTIONARY.length} Local Entries
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Column: Input, Results, Recent */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              {/* Translator Input Card */}
              <section className="navy-panel rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="ct-slang-input"
                    className="font-display font-bold text-base text-white flex items-center gap-2"
                  >
                    <Languages className="w-4 h-4 text-cyan-300" />
                    <span>Enter CT Slang or Phrase</span>
                  </label>
                  <span className="text-[11px] font-bold text-sky-200/75">
                    Works with single terms or full sentences
                  </span>
                </div>

                <textarea
                  id="ct-slang-input"
                  rows={2}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      runTranslation(inputText);
                    }
                  }}
                  placeholder='Try "WAGMI", "DYOR", or "GM frens! Builders are cooking with Move & zkLogin"'
                  className="w-full rounded-xl bg-[#071326] border-2 border-sky-400/45 focus:border-cyan-300 focus:outline-none px-3.5 py-2.5 text-sm text-white font-semibold placeholder:text-sky-300/45 resize-none"
                />

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => runTranslation(inputText)}
                      className="gold-cta min-h-[40px] px-5 py-2 rounded-xl font-display font-bold text-xs sm:text-sm text-slate-950 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Translate</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleClear}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/35 text-xs font-bold text-sky-200 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!result.original}
                    onClick={() => void handleCopy()}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 disabled:opacity-45 border border-cyan-300/45 text-xs font-extrabold text-cyan-100 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied!' : 'Copy Translation'}</span>
                  </button>
                </div>

                {/* Example Phrases */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-sky-200/80">
                    Try an example phrase:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {EXAMPLE_CT_PHRASES.map((phrase) => (
                      <button
                        key={phrase}
                        type="button"
                        onClick={() => {
                          setInputText(phrase);
                          runTranslation(phrase);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#071326] hover:bg-[#0e2344] border border-sky-400/35 text-[11px] font-bold text-sky-100 text-left transition-colors"
                      >
                        &ldquo;{phrase}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Translation Result Card */}
              <section className="navy-panel rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <LofiCharacter
                    pose={result.matchedEntries.length > 0 ? 'avatarHappy' : 'avatar'}
                    scarfColor={skin.scarfColor}
                    scarfAccent={skin.scarfAccent}
                    className="w-14 h-14 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-extrabold text-cyan-300">
                      Lofi&apos;s Translation
                    </div>
                    {result.original ? (
                      <div className="text-xs text-sky-200/80 font-bold mt-0.5 select-text">
                        Original expression: <span className="text-white">&ldquo;{result.original}&rdquo;</span>
                      </div>
                    ) : null}
                    <div className="text-base sm:text-lg font-display font-bold text-amber-300 mt-1 leading-snug select-text">
                      {result.simpleEnglish || 'Waiting for your phrase...'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-3 flex flex-col gap-2.5 text-xs select-text">
                  <div>
                    <div className="font-extrabold text-cyan-200 mb-0.5">
                      Beginner-Friendly Explanation
                    </div>
                    <p className="text-sky-100/90 leading-relaxed">{result.beginnerExplanation}</p>
                  </div>

                  <div className="border-t border-sky-400/20 pt-2">
                    <div className="font-extrabold text-amber-200 mb-0.5">
                      Example in Conversation
                    </div>
                    <p className="text-sky-100/85 leading-relaxed">{result.exampleConversation}</p>
                  </div>

                  <div className="border-t border-sky-400/20 pt-2 text-[11px] font-bold text-cyan-200/90">
                    Lofi says: &ldquo;{result.lofiReaction}&rdquo;
                  </div>
                </div>

                {/* Matched / Suggested Terms */}
                {(result.matchedEntries.length > 0 || result.suggestedEntries.length > 0) && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold text-sky-200/85">
                      {result.matchedEntries.length > 0
                        ? `Matched Dictionary Terms (${result.matchedEntries.length}) — tap to inspect individually:`
                        : 'Closest Dictionary Suggestions:'}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(result.matchedEntries.length > 0
                        ? result.matchedEntries
                        : result.suggestedEntries
                      ).map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => handleSelectEntry(entry)}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-300/50 text-xs font-extrabold text-cyan-100"
                        >
                          {entry.term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Recent Translations */}
              {recentList.length > 0 && (
                <section className="navy-panel rounded-2xl p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                      <Clock className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Recently Translated</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        clearRecentTranslations();
                        setRecentList([]);
                      }}
                      className="text-[11px] font-bold text-rose-300 hover:text-rose-200 flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear History</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {recentList.map((item) => (
                      <button
                        key={item.query}
                        type="button"
                        onClick={() => {
                          setInputText(item.query);
                          runTranslation(item.query, false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#071326] hover:bg-[#0e2344] border border-sky-400/30 text-[11px] font-bold text-sky-100 max-w-full truncate"
                      >
                        {item.query}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Right Column: Searchable Slang Dictionary */}
            <aside className="lg:col-span-5 navy-panel rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base sm:text-lg text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-amber-300" />
                  <span>Slang Dictionary</span>
                </h2>
                <span className="font-mono-num text-xs font-bold text-cyan-200">
                  {filteredDictionary.length} / {CT_SLANG_DICTIONARY.length}
                </span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-sky-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={dictQuery}
                  onChange={(e) => setDictQuery(e.target.value)}
                  aria-label="Search slang dictionary"
                  placeholder="Search GM, WAGMI, Sui, Rug Pull..."
                  className="w-full rounded-xl bg-[#071326] border border-sky-400/45 focus:border-cyan-300 focus:outline-none pl-9 pr-3 py-2 text-xs text-white font-semibold placeholder:text-sky-300/45"
                />
              </div>

              {/* Category Filter */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['All', ...CT_SLANG_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      setDictCategory(cat);
                    }}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap shrink-0 ${
                      dictCategory === cat
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-[#071326] text-sky-200 border border-sky-400/35 hover:border-cyan-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Dictionary List */}
              <div className="flex flex-col gap-2 max-h-[430px] overflow-y-auto pr-1">
                {filteredDictionary.length === 0 ? (
                  <div className="rounded-xl bg-[#071326] border border-sky-400/30 p-6 text-center text-xs text-sky-200/80">
                    No slang entries match &ldquo;{dictQuery}&rdquo;. Try another keyword or clear filters.
                  </div>
                ) : (
                  filteredDictionary.map((entry) => {
                    const isSelected = result.normalized.toLowerCase() === entry.term.toLowerCase();
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => handleSelectEntry(entry)}
                        className={`rounded-xl border p-2.5 text-left transition-colors flex flex-col gap-1 ${
                          isSelected
                            ? 'bg-cyan-500/20 border-amber-300'
                            : 'bg-[#071326] border-sky-400/30 hover:border-cyan-300/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-sm text-white">
                            {entry.term}
                          </span>
                          <span className="text-[10px] font-bold text-cyan-300/80 shrink-0">
                            {entry.category}
                          </span>
                        </div>
                        <div className="text-xs text-sky-100/85 leading-snug">
                          {entry.simpleMeaning}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}

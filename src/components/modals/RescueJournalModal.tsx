import React, { useEffect, useState } from 'react';
import { BookOpen, FlaskConical, Search, X } from 'lucide-react';
import { RescueJournalEntry } from '../../types/rescue';
import { soundFx } from '../../utils/audio';

interface RescueJournalModalProps {
  open: boolean;
  entries: RescueJournalEntry[];
  onClose: () => void;
}

export function RescueJournalModal({ open, entries, onClose }: RescueJournalModalProps) {
  const [tab, setTab] = useState<'all' | 'clue' | 'recipe'>('all');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const clues = entries.filter((e) => e.kind === 'clue');
  const recipes = entries.filter((e) => e.kind === 'recipe');
  const visible =
    tab === 'all' ? entries : entries.filter((entry) => entry.kind === tab);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rescue-journal-title"
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div className="navy-panel rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-sky-400/30 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-cyan-300 shrink-0" />
            <div className="min-w-0">
              <h2
                id="rescue-journal-title"
                className="font-display font-bold text-xl sm:text-2xl text-white truncate"
              >
                Expedition Journal
              </h2>
              <p className="text-xs text-sky-200/80">
                Clues &amp; discovered recipes are stored here permanently (0 Backpack slots used).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onClose();
            }}
            aria-label="Close journal"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-200 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filter Tabs (Touchscreen-First >= 44px) */}
        <div className="px-5 pt-3 pb-2 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              setTab('all');
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold border whitespace-nowrap ${
              tab === 'all'
                ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                : 'bg-[#071326] text-sky-200 border-sky-400/35'
            }`}
          >
            All ({entries.length})
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              setTab('clue');
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 whitespace-nowrap ${
              tab === 'clue'
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-[#071326] text-sky-200 border-sky-400/35'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Clues ({clues.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              setTab('recipe');
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 whitespace-nowrap ${
              tab === 'recipe'
                ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                : 'bg-[#071326] text-sky-200 border-sky-400/35'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>Recipes ({recipes.length})</span>
          </button>
        </div>

        {/* Entries List */}
        <div className="px-5 pb-5 pt-1 overflow-y-auto flex-1 min-h-0 flex flex-col gap-2.5">
          {visible.length === 0 ? (
            <div className="rounded-xl bg-[#071326] border border-sky-400/30 p-5 text-center text-xs sm:text-sm text-sky-200/80">
              {tab === 'recipe'
                ? 'No crafting recipes recorded yet. Combine two valid Backpack items to log the recipe here.'
                : tab === 'clue'
                ? 'No clues recorded yet. Inspect markings, fissures, or field notes around Frostpeak to record clues.'
                : 'Your Expedition Journal is currently blank. Inspect world clues or combine valid items to fill it.'}
            </div>
          ) : (
            visible.map((entry) => (
              <article
                key={entry.id}
                className="rounded-xl bg-[#071326] border border-sky-400/35 p-3.5 flex flex-col gap-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-[10px] font-black uppercase px-2 py-0.5 rounded shrink-0 ${
                        entry.kind === 'recipe'
                          ? 'bg-emerald-400/20 text-emerald-200'
                          : 'bg-amber-400/20 text-amber-200'
                      }`}
                    >
                      {entry.kind === 'recipe' ? 'Recipe' : 'Clue'}
                    </span>
                    <h3 className="font-display font-bold text-sm sm:text-base text-white truncate">
                      {entry.title}
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold text-cyan-200/75 capitalize shrink-0">
                    {entry.discoveredInArea.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed">{entry.body}</p>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

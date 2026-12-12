import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Image as ImageIcon,
  MessageSquareText,
  Sparkles,
  Users,
} from 'lucide-react';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { CT_SLANG_DICTIONARY } from '../../data/ctSlang';
import { MEME_TEMPLATES, YETI_JOKES } from '../../data/memeTemplates';
import { PlayerProfile } from '../../types/game';
import { soundFx } from '../../utils/audio';
import { LofiCharacter, SuiDropletIcon } from '../common/LofiArtwork';
import { TopHudBar } from '../common/TopHudBar';

const HUB_BG = '/src/assets/images/story_card_art_1796431188940.jpg';

const HUB_GREETINGS: readonly string[] = [
  'Welcome to Frostpeak Lodge! Kick off your snow boots, craft a meme, or decode Crypto Twitter slang.',
  'Need to know what WAGMI or zkLogin means before jumping back on the trail? My CT Translator has your back!',
  'Feeling creative after dodging frost slimes? Come remix Yeti templates in the Meme Studio!',
  'Built for the Yeti Clay Hackathon on Sui — every explorer is a fren here.',
];

interface CommunityHubScreenProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  onRename: (name: string) => void;
  onOpenMemeStudio: () => void;
  onOpenCtTranslator: () => void;
  onOpenSettings: () => void;
  onOpenMarketplace: () => void;
  onOpenRewards: () => void;
  onOpenAccountUpgrade: () => void;
  onBack: () => void;
}

export function CommunityHubScreen({
  profile,
  liveSuiBalance,
  onRename,
  onOpenMemeStudio,
  onOpenCtTranslator,
  onOpenSettings,
  onOpenMarketplace,
  onOpenRewards,
  onOpenAccountUpgrade,
  onBack,
}: CommunityHubScreenProps) {
  const [greetingIndex, setGreetingIndex] = useState(0);
  const [jokeText, setJokeText] = useState<string | null>(null);
  const skin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];

  const handleTapLofi = () => {
    soundFx.uiSuccess();
    setGreetingIndex((prev) => (prev + 1) % HUB_GREETINGS.length);
    const randomJoke = YETI_JOKES[Math.floor(Math.random() * YETI_JOKES.length)];
    setJokeText(randomJoke);
  };

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between">
      <img
        src={HUB_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07152b]/72 via-[#091c3a]/72 to-[#061124]/92" />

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
        <div className="max-w-5xl mx-auto flex flex-col gap-3.5 sm:gap-4">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onBack();
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0b1d3a]/95 border-2 border-sky-400/55 hover:border-cyan-300 text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Game</span>
              </button>

              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-white text-stroke-heavy tracking-wide">
                  LOFI&apos;S COMMUNITY HUB
                </h1>
                <p className="text-xs sm:text-sm font-extrabold text-amber-200 text-stroke-dark">
                  Frostpeak Lodge · Sui Ecosystem Hangout &amp; Creative Outpost
                </p>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-2 text-xs font-bold text-sky-200">
              <SuiDropletIcon className="w-4 h-5 shrink-0" />
              <span>Yeti Clay Hackathon Edition</span>
            </div>
          </div>

          {/* Interactive Lofi Welcome Lodge Banner */}
          <section className="navy-panel rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <button
                type="button"
                onClick={handleTapLofi}
                title="Tap Lofi for a Yeti joke or lodge greeting"
                className="shrink-0 group cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-300 rounded-2xl p-1 hover:bg-sky-500/15 transition-colors"
              >
                <LofiCharacter
                  pose={jokeText ? 'celebrate' : 'front'}
                  scarfColor={skin.scarfColor}
                  scarfAccent={skin.scarfAccent}
                  className="w-20 h-24 sm:w-24 sm:h-28 drop-shadow-[0_10px_18px_rgba(3,10,24,0.65)] group-hover:scale-105 transition-transform"
                />
              </button>

              <div className="min-w-0">
                <div className="text-[11px] font-bold text-cyan-300 tracking-wide">
                  Frostpeak Basecamp Host · {skin.name}
                </div>
                <p className="text-sm sm:text-base font-extrabold text-white mt-0.5 leading-snug">
                  &ldquo;{HUB_GREETINGS[greetingIndex]}&rdquo;
                </p>
                {jokeText && (
                  <p className="mt-1.5 text-xs font-semibold text-amber-200 leading-snug">
                    Yeti Joke: {jokeText}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleTapLofi}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-cyan-300/50 text-xs font-extrabold text-cyan-100 flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Hear a Yeti Joke</span>
            </button>
          </section>

          {/* Two Primary Destinations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            {/* Destination 1: Lofi Meme Studio */}
            <div className="rounded-2xl border-[3px] border-amber-300/85 bg-gradient-to-b from-[#133568] to-[#0a1d3d] shadow-[0_16px_34px_rgba(3,10,24,0.75)] p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-amber-200 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border-2 border-amber-300/60 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-6 h-6 text-amber-300" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-xl sm:text-2xl text-white text-stroke-dark">
                      LOFI MEME STUDIO
                    </h2>
                    <div className="text-xs font-bold text-amber-200/90 mt-0.5">
                      {MEME_TEMPLATES.length} Frostpeak Templates · PNG Export
                    </div>
                  </div>
                </div>
                <LofiCharacter
                  pose="avatarHappy"
                  scarfColor={skin.scarfColor}
                  scarfAccent={skin.scarfAccent}
                  className="w-12 h-12 shrink-0"
                />
              </div>

              <p className="text-xs sm:text-sm text-sky-100/90 font-semibold leading-relaxed">
                Unwind after platforming! Remix Lofi &amp; Frost Slime scenes, customize comic captions, generate random meme ideas, and download crisp PNGs to share with Sui frens.
              </p>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs font-bold text-sky-200/80">
                  Local Gallery · Random Generator
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onOpenMemeStudio();
                  }}
                  className="gold-cta min-h-[42px] px-5 py-2 rounded-xl font-display font-bold text-sm text-[#131d33] flex items-center gap-2 hover:brightness-105 whitespace-nowrap shrink-0"
                >
                  <span>Open Meme Studio</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Destination 2: CT Slang Translator */}
            <div className="rounded-2xl border-[3px] border-cyan-300/80 bg-gradient-to-b from-[#112e5e] to-[#0a1a38] shadow-[0_16px_34px_rgba(3,10,24,0.75)] p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-cyan-200 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-cyan-400/20 border-2 border-cyan-300/60 flex items-center justify-center shrink-0">
                    <MessageSquareText className="w-6 h-6 text-cyan-300" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-xl sm:text-2xl text-white text-stroke-dark">
                      CT SLANG TRANSLATOR
                    </h2>
                    <div className="text-xs font-bold text-cyan-200/90 mt-0.5">
                      {CT_SLANG_DICTIONARY.length} Sui &amp; Crypto Terms · Sentence Decoder
                    </div>
                  </div>
                </div>
                <div className="w-12 h-12 rounded-full bg-[#091c3a] border-2 border-cyan-300/60 flex items-center justify-center shrink-0">
                  <BookOpen className="w-6 h-6 text-cyan-300" />
                </div>
              </div>

              <p className="text-xs sm:text-sm text-sky-100/90 font-semibold leading-relaxed">
                New to Crypto Twitter or Sui? Paste any abbreviation or full CT sentence and let Lofi translate it into plain English with beginner guides and real chat examples.
              </p>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs font-bold text-sky-200/80">
                  Search Dictionary · Copy Output
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onOpenCtTranslator();
                  }}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#0ea5e9] to-[#2563eb] hover:from-[#38bdf8] hover:to-[#3b82f6] border-2 border-[#0b1c36] font-display font-bold text-sm text-white flex items-center gap-2 shadow-[0_4px_0_#091429] whitespace-nowrap shrink-0"
                >
                  <span>Open Translator</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Community Channels Strip */}
          <section className="rounded-2xl bg-[#071326]/90 border border-sky-400/35 p-3.5">
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-4 h-4 text-cyan-300 shrink-0" />
              <h3 className="text-xs font-extrabold text-white tracking-wide">
                Yeti Explorer Community Channels
              </h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {[
                { label: 'Discord Guild', handle: 'discord.gg/lofiquest' },
                { label: 'X / Crypto Twitter', handle: '@LofiQuestGame' },
                { label: 'YouTube Guides', handle: 'youtube.com/@LofiQuest' },
                { label: 'Sui Ecosystem', handle: 'sui.io/ecosystem' },
              ].map((ch) => (
                <div
                  key={ch.label}
                  className="rounded-xl bg-[#0b1d3a] border border-sky-400/30 px-3 py-2"
                >
                  <div className="text-[11px] font-extrabold text-cyan-300">{ch.label}</div>
                  <div className="text-[11px] font-mono-num text-sky-100/85 select-text truncate mt-0.5">
                    {ch.handle}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

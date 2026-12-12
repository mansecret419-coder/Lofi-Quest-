import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  FolderHeart,
  Pencil,
  RotateCcw,
  Save,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import {
  ACTIVE_MEME_IMAGE_PROVIDER,
  MEME_CATEGORIES,
  MEME_LOADING_QUIPS,
  MEME_TEMPLATES,
  MemeCategory,
  MemeEditorState,
  MemeFontSize,
  MemeTextAlign,
  MemeTextPlacement,
  RANDOM_MEME_IDEAS,
  SavedMemeRecord,
  YETI_JOKES,
  loadSavedMemes,
  saveMemesList,
} from '../../data/memeTemplates';
import { PlayerProfile } from '../../types/game';
import { soundFx } from '../../utils/audio';
import { renderMemeToCanvas } from '../../utils/memeCanvas';
import { LofiCharacter } from '../common/LofiArtwork';
import { TopHudBar } from '../common/TopHudBar';

const STUDIO_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';

const COLOR_SWATCHES = [
  { label: 'Snow White', value: '#ffffff' },
  { label: 'Coin Gold', value: '#fde047' },
  { label: 'Frost Cyan', value: '#67e8f9' },
  { label: 'Danger Red', value: '#fca5a5' },
] as const;

const PLACEMENT_OPTIONS: Array<{ value: MemeTextPlacement; label: string }> = [
  { value: 'top_bottom', label: 'Top & Bottom' },
  { value: 'center_stack', label: 'Center Stack' },
  { value: 'bottom_caption', label: 'Lower Bar' },
  { value: 'comic_banner', label: 'Comic Header' },
];

function createInitialState(templateId = MEME_TEMPLATES[0].id): MemeEditorState {
  const tpl = MEME_TEMPLATES.find((t) => t.id === templateId) || MEME_TEMPLATES[0];
  return {
    templateId: tpl.id,
    topText: tpl.defaultTopText,
    bottomText: tpl.defaultBottomText,
    placement: 'top_bottom',
    fontSize: 'md',
    textColor: '#ffffff',
    textAlign: 'center',
    uppercase: true,
    strokeEnabled: true,
  };
}

interface MemeStudioScreenProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  onRename: (name: string) => void;
  onOpenSettings: () => void;
  onOpenMarketplace: () => void;
  onOpenRewards: () => void;
  onOpenAccountUpgrade: () => void;
  onBackToHub: () => void;
}

export function MemeStudioScreen({
  profile,
  liveSuiBalance,
  onRename,
  onOpenSettings,
  onOpenMarketplace,
  onOpenRewards,
  onOpenAccountUpgrade,
  onBackToHub,
}: MemeStudioScreenProps) {
  const skin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];

  const [tab, setTab] = useState<'editor' | 'gallery'>('editor');
  const [categoryFilter, setCategoryFilter] = useState<'All' | MemeCategory>('All');
  const [editor, setEditor] = useState<MemeEditorState>(() => createInitialState());
  const [savedMemes, setSavedMemes] = useState<SavedMemeRecord[]>(() => loadSavedMemes());
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [loadingQuip, setLoadingQuip] = useState<string | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [lofiMood, setLofiMood] = useState<'front' | 'celebrate' | 'avatarHappy' | 'hurt'>('avatarHappy');
  const [lofiReaction, setLofiReaction] = useState(
    'Pick any Frostpeak scene, type your punchline, or roll a Random Meme Idea!'
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const filteredTemplates = useMemo(() => {
    if (categoryFilter === 'All') return MEME_TEMPLATES;
    return MEME_TEMPLATES.filter((t) => t.category === categoryFilter);
  }, [categoryFilter]);

  const activeTemplate = useMemo(
    () => MEME_TEMPLATES.find((t) => t.id === editor.templateId) || MEME_TEMPLATES[0],
    [editor.templateId]
  );

  const renderPreview = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setRendering(true);
    try {
      const url = await renderMemeToCanvas(canvas, editor, skin.scarfColor);
      setPreviewDataUrl(url);
    } finally {
      setRendering(false);
    }
  }, [editor, skin.scarfColor]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void renderPreview();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [renderPreview]);

  const selectTemplate = (tplId: string) => {
    soundFx.click();
    const tpl = MEME_TEMPLATES.find((t) => t.id === tplId) || MEME_TEMPLATES[0];
    setEditor((prev) => ({
      ...prev,
      id: undefined,
      templateId: tpl.id,
      topText: tpl.defaultTopText,
      bottomText: tpl.defaultBottomText,
    }));
    setLofiMood(tpl.lofiPose === 'hurt' ? 'hurt' : 'avatarHappy');
    setLofiReaction(`Loaded "${tpl.title}"! Add your own twist or change text placement.`);
  };

  const handleRandomIdea = () => {
    soundFx.click();
    const quip = MEME_LOADING_QUIPS[Math.floor(Math.random() * MEME_LOADING_QUIPS.length)];
    setLoadingQuip(quip);

    const others = RANDOM_MEME_IDEAS.filter((idea) => idea.topText !== editor.topText);
    const pool = others.length > 0 ? others : RANDOM_MEME_IDEAS;
    const idea = pool[Math.floor(Math.random() * pool.length)];

    window.setTimeout(() => {
      setEditor((prev) => ({
        ...prev,
        id: undefined,
        templateId: idea.templateId,
        topText: idea.topText,
        bottomText: idea.bottomText,
      }));
      setLoadingQuip(null);
      setLofiMood('celebrate');
      setLofiReaction(idea.reaction);
      soundFx.uiSuccess();
    }, 220);
  };

  const handleYetiJoke = () => {
    soundFx.click();
    const joke = YETI_JOKES[Math.floor(Math.random() * YETI_JOKES.length)];
    setLofiMood('celebrate');
    setLofiReaction(`Yeti Joke: ${joke}`);
  };

  const handleSaveMeme = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = await renderMemeToCanvas(canvas, editor, skin.scarfColor);
    const now = new Date().toISOString();
    const record: SavedMemeRecord = {
      ...editor,
      id: editor.id || `meme-${Date.now()}`,
      createdAt:
        (editor.id && savedMemes.find((m) => m.id === editor.id)?.createdAt) || now,
      updatedAt: now,
      previewDataUrl: dataUrl,
    };

    const nextList = [
      record,
      ...savedMemes.filter((m) => m.id !== record.id),
    ].slice(0, 24);
    setSavedMemes(nextList);
    saveMemesList(nextList);
    setEditor((prev) => ({ ...prev, id: record.id }));
    setPreviewDataUrl(dataUrl);
    soundFx.uiSuccess();
    setLofiMood('celebrate');
    setLofiReaction(
      'Masterpiece saved to your Frostpeak Gallery! You can re-edit it or export PNG anytime.'
    );
  };

  const handleDownloadPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setLoadingQuip('Exporting crisp 960×720 PNG...');
    const dataUrl = await renderMemeToCanvas(canvas, editor, skin.scarfColor);
    setPreviewDataUrl(dataUrl);
    setLoadingQuip(null);

    if (!dataUrl) return;
    const link = document.createElement('a');
    link.download = `lofi-quest-meme-${activeTemplate.id}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    soundFx.uiSuccess();
    setLofiMood('celebrate');
    setLofiReaction('Downloaded! Drop that meme in Sui & Yeti community chats!');
  };

  const handleCopyCaptionText = async () => {
    const text = [editor.topText, editor.bottomText].filter(Boolean).join(' — ');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(true);
      soundFx.click();
      window.setTimeout(() => setCopiedNotice(false), 1800);
    } catch {
      // Ignore clipboard permission denial
    }
  };

  const handleReset = () => {
    soundFx.click();
    setEditor(createInitialState(editor.templateId));
    setLofiMood('front');
    setLofiReaction('Clean snow canvas ready! Start fresh with your next meme.');
  };

  const handleLoadFromGallery = (item: SavedMemeRecord) => {
    soundFx.click();
    setEditor({
      id: item.id,
      templateId: item.templateId,
      topText: item.topText,
      bottomText: item.bottomText,
      placement: item.placement,
      fontSize: item.fontSize,
      textColor: item.textColor,
      textAlign: item.textAlign,
      uppercase: item.uppercase,
      strokeEnabled: item.strokeEnabled,
    });
    setTab('editor');
    setLofiMood('avatarHappy');
    setLofiReaction('Loaded your saved meme for editing!');
  };

  const handleDeleteSaved = (id: string) => {
    soundFx.click();
    const next = savedMemes.filter((m) => m.id !== id);
    setSavedMemes(next);
    saveMemesList(next);
  };

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between">
      <img
        src={STUDIO_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07152b]/78 via-[#07152b]/82 to-[#061124]/95" />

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
          {/* Header Bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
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
                  LOFI MEME STUDIO
                </h1>
                <p className="text-[11px] sm:text-xs font-bold text-amber-200">
                  {ACTIVE_MEME_IMAGE_PROVIDER.aiConnected
                    ? 'AI + Template Studio'
                    : 'Template Canvas Studio · Ready for future AI Art Provider'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 bg-[#071326] p-1 rounded-xl border border-sky-400/35">
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  setTab('editor');
                }}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap ${
                  tab === 'editor'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-sky-200 hover:text-white'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Meme Editor</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  setTab('gallery');
                }}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap ${
                  tab === 'gallery'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-sky-200 hover:text-white'
                }`}
              >
                <FolderHeart className="w-3.5 h-3.5" />
                <span>Saved ({savedMemes.length})</span>
              </button>
            </div>
          </div>

          {/* Hidden working export canvas */}
          <canvas ref={canvasRef} className="hidden" />

          {tab === 'editor' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left Column: Live Preview + Action Buttons + Lofi Companion */}
              <div className="lg:col-span-6 flex flex-col gap-3">
                <div className="navy-panel rounded-2xl p-3 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-extrabold text-white">{activeTemplate.title}</span>
                      <span className="text-sky-300/80 ml-2">· {activeTemplate.category}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        setPreviewModalOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-xs font-bold text-cyan-200 flex items-center gap-1 shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                  </div>

                  {/* Crisp Rendered Meme Image */}
                  <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#071326] border-2 border-sky-400/40 flex items-center justify-center">
                    {previewDataUrl ? (
                      <img
                        src={previewDataUrl}
                        alt={activeTemplate.title}
                        className="w-full h-full object-contain select-none"
                      />
                    ) : (
                      <span className="text-xs font-bold text-sky-200/80">
                        Preparing canvas...
                      </span>
                    )}

                    {(loadingQuip || rendering) && (
                      <div className="absolute inset-0 bg-[#071326]/75 backdrop-blur-xs flex items-center justify-center p-4 text-center">
                        <span className="px-4 py-2 rounded-xl bg-[#0b1d3a] border border-cyan-300/60 text-xs font-extrabold text-cyan-100">
                          {loadingQuip || 'Rendering meme...'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Primary Action Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={handleRandomIdea}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-sky-500/25 hover:bg-sky-500/40 border border-cyan-300/55 text-xs font-extrabold text-cyan-100 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Random Idea</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSaveMeme()}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 border border-[#0b1c36] text-xs font-black text-slate-950 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{editor.id ? 'Update Save' : 'Create & Save'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDownloadPng()}
                      className="gold-cta min-h-[40px] px-3 py-2 rounded-xl font-display font-bold text-xs text-slate-950 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PNG</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleReset}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/35 text-xs font-bold text-sky-200 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                {/* Lofi Reaction & Yeti Joke Box */}
                <div className="navy-panel rounded-2xl p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <LofiCharacter
                      pose={lofiMood}
                      scarfColor={skin.scarfColor}
                      scarfAccent={skin.scarfAccent}
                      className="w-14 h-14 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold text-cyan-300">
                        Lofi&apos;s Studio Reaction
                      </div>
                      <p className="text-xs font-bold text-white leading-snug">{lofiReaction}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleYetiJoke}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/50 text-xs font-extrabold text-amber-200 flex items-center gap-1 shrink-0 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Yeti Joke</span>
                  </button>
                </div>
              </div>

              {/* Right Column: Caption Controls + Template Gallery */}
              <div className="lg:col-span-6 flex flex-col gap-3">
                {/* Text Customization Card */}
                <section className="navy-panel rounded-2xl p-3.5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-base text-white">
                      Caption &amp; Text Style
                    </h2>
                    <button
                      type="button"
                      onClick={() => void handleCopyCaptionText()}
                      className="text-xs font-bold text-cyan-300 hover:text-white flex items-center gap-1"
                    >
                      {copiedNotice ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedNotice ? 'Copied text!' : 'Copy text'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="flex flex-col gap-1 text-xs font-bold text-sky-200">
                      <span>Top Caption</span>
                      <input
                        type="text"
                        value={editor.topText}
                        maxLength={90}
                        onChange={(e) =>
                          setEditor((prev) => ({ ...prev, topText: e.target.value }))
                        }
                        placeholder="Top punchline..."
                        className="w-full rounded-xl bg-[#071326] border border-sky-400/45 px-3 py-2 text-xs sm:text-sm text-white font-bold focus:outline-none focus:border-cyan-300"
                      />
                    </label>

                    <label className="flex flex-col gap-1 text-xs font-bold text-sky-200">
                      <span>Bottom Caption</span>
                      <input
                        type="text"
                        value={editor.bottomText}
                        maxLength={90}
                        onChange={(e) =>
                          setEditor((prev) => ({ ...prev, bottomText: e.target.value }))
                        }
                        placeholder="Bottom punchline..."
                        className="w-full rounded-xl bg-[#071326] border border-sky-400/45 px-3 py-2 text-xs sm:text-sm text-white font-bold focus:outline-none focus:border-cyan-300"
                      />
                    </label>
                  </div>

                  {/* Placement Tabs */}
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-sky-200/85">Text Position</span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {PLACEMENT_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            soundFx.click();
                            setEditor((prev) => ({ ...prev, placement: opt.value }));
                          }}
                          className={`min-h-[34px] px-2 py-1 rounded-lg text-[11px] font-extrabold border transition-colors whitespace-nowrap ${
                            editor.placement === opt.value
                              ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                              : 'bg-[#071326] text-sky-100 border-sky-400/35 hover:border-cyan-300/70'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Font Size, Alignment, Color, Style Toggles */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold text-sky-200/80 mr-1">Size:</span>
                      {(['sm', 'md', 'lg'] as MemeFontSize[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setEditor((prev) => ({ ...prev, fontSize: sz }))}
                          className={`w-8 h-8 rounded-lg text-xs font-black uppercase ${
                            editor.fontSize === sz
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-[#071326] text-sky-200 border border-sky-400/35'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold text-sky-200/80 mr-1">Align:</span>
                      {(['left', 'center', 'right'] as MemeTextAlign[]).map((al) => (
                        <button
                          key={al}
                          type="button"
                          onClick={() => setEditor((prev) => ({ ...prev, textAlign: al }))}
                          className={`px-2.5 h-8 rounded-lg text-[11px] font-black capitalize ${
                            editor.textAlign === al
                              ? 'bg-cyan-400 text-slate-950'
                              : 'bg-[#071326] text-sky-200 border border-sky-400/35'
                          }`}
                        >
                          {al}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {COLOR_SWATCHES.map((sw) => (
                        <button
                          key={sw.value}
                          type="button"
                          title={sw.label}
                          aria-label={`Text color ${sw.label}`}
                          onClick={() => setEditor((prev) => ({ ...prev, textColor: sw.value }))}
                          className={`w-7 h-7 rounded-full border-2 transition-transform ${
                            editor.textColor === sw.value
                              ? 'border-white scale-110 ring-2 ring-cyan-300'
                              : 'border-slate-900'
                          }`}
                          style={{ backgroundColor: sw.value }}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditor((prev) => ({ ...prev, uppercase: !prev.uppercase }))}
                        className={`px-2.5 h-8 rounded-lg text-[11px] font-black ${
                          editor.uppercase
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-[#071326] text-sky-200 border border-sky-400/35'
                        }`}
                      >
                        CAPS
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditor((prev) => ({ ...prev, strokeEnabled: !prev.strokeEnabled }))
                        }
                        className={`px-2.5 h-8 rounded-lg text-[11px] font-black ${
                          editor.strokeEnabled
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-[#071326] text-sky-200 border border-sky-400/35'
                        }`}
                      >
                        Outline
                      </button>
                    </div>
                  </div>
                </section>

                {/* Template Gallery */}
                <section className="navy-panel rounded-2xl p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="font-display font-bold text-base text-white">
                      Template Gallery ({filteredTemplates.length})
                    </h2>
                  </div>

                  {/* Category Filter Bar */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {(['All', ...MEME_CATEGORIES] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          soundFx.click();
                          setCategoryFilter(cat);
                        }}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                          categoryFilter === cat
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-[#071326] text-sky-200 border border-sky-400/35 hover:border-cyan-300'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[260px] overflow-y-auto pr-1">
                    {filteredTemplates.map((tpl) => {
                      const active = editor.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => selectTemplate(tpl.id)}
                          className={`rounded-xl border-2 p-2 text-left flex flex-col gap-1 transition-all ${
                            active
                              ? 'bg-cyan-500/20 border-amber-300 shadow'
                              : 'bg-[#071326] border-sky-400/30 hover:border-cyan-300/70'
                          }`}
                        >
                          <div className="relative w-full h-16 rounded-lg overflow-hidden bg-slate-900">
                            <img
                              src={tpl.backdropUrl}
                              alt=""
                              className="w-full h-full object-cover opacity-85"
                            />
                            <div className="absolute inset-0 flex items-center justify-center">
                              <LofiCharacter
                                pose={tpl.lofiPose}
                                scarfColor={skin.scarfColor}
                                scarfAccent={skin.scarfAccent}
                                className="w-12 h-12"
                              />
                            </div>
                          </div>
                          <div className="text-[11px] font-extrabold text-white truncate">
                            {tpl.title}
                          </div>
                          <div className="text-[10px] font-semibold text-sky-300/80 truncate">
                            {tpl.category}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            </div>
          ) : (
            /* Saved Meme Gallery Tab */
            <section className="navy-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h2 className="font-display font-bold text-xl text-white">
                    Your Saved Lofi Memes
                  </h2>
                  <p className="text-xs text-sky-200/80">
                    Edit any saved meme to tweak captions, or download it again as PNG.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('editor')}
                  className="gold-cta min-h-[38px] px-4 py-1.5 rounded-xl font-display font-bold text-xs text-slate-950"
                >
                  Back to Editor
                </button>
              </div>

              {savedMemes.length === 0 ? (
                <div className="rounded-2xl bg-[#071326] border border-sky-400/35 p-8 text-center flex flex-col items-center gap-2">
                  <LofiCharacter
                    pose="front"
                    scarfColor={skin.scarfColor}
                    scarfAccent={skin.scarfAccent}
                    className="w-20 h-24"
                  />
                  <div className="text-sm font-extrabold text-white">
                    No saved memes in your Frostpeak sketchbook yet!
                  </div>
                  <p className="text-xs text-sky-200/75 max-w-md">
                    Head back to the Meme Editor, create something hilarious, and click &ldquo;Create &amp; Save&rdquo;.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {savedMemes.map((item) => {
                    const tpl = MEME_TEMPLATES.find((t) => t.id === item.templateId);
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl bg-[#071326] border border-sky-400/35 p-2.5 flex flex-col gap-2"
                      >
                        <img
                          src={item.previewDataUrl}
                          alt={tpl?.title || 'Saved Lofi Meme'}
                          className="w-full aspect-[4/3] object-cover rounded-lg border border-sky-400/25"
                        />
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-extrabold text-white truncate">
                            {tpl?.title || 'Custom Meme'}
                          </span>
                          <span className="text-[10px] font-mono-num text-sky-300/75 shrink-0">
                            {item.updatedAt.slice(0, 10)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleLoadFromGallery(item)}
                            className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs flex items-center justify-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit Meme</span>
                          </button>
                          <a
                            href={item.previewDataUrl}
                            download={`lofi-quest-${item.id}.png`}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center justify-center"
                            aria-label="Download saved meme"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeleteSaved(item.id)}
                            aria-label="Delete saved meme"
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      {/* Large Preview Modal */}
      {previewModalOpen && previewDataUrl && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-2xl w-full p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-white">
                Meme Preview · {activeTemplate.title}
              </h2>
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                aria-label="Close meme preview"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewDataUrl}
              alt="Full size meme preview"
              className="w-full aspect-[4/3] object-contain rounded-xl bg-[#071326] border border-sky-400/40"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleSaveMeme()}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Meme</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadPng()}
                className="gold-cta min-h-[38px] px-4 py-1.5 rounded-xl font-display font-bold text-xs text-slate-950 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

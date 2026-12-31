import React, { useEffect, useState } from 'react';
import { RotateCw } from 'lucide-react';

interface LandscapeViewportProps {
  children: React.ReactNode;
}

export function LandscapeViewport({ children }: LandscapeViewportProps) {
  const [isNarrowPortrait, setIsNarrowPortrait] = useState(false);
  const [dismissRotatePrompt, setDismissRotatePrompt] = useState(false);

  useEffect(() => {
    const check = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 768;
      setIsNarrowPortrait(portrait);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return (
    <div className="w-screen h-screen h-[100dvh] bg-[#050d1b] flex items-center justify-center overflow-hidden p-0 md:p-2">
      <div
        className="relative w-full h-full md:max-w-[177.78vh] md:max-h-[56.25vw] md:aspect-video overflow-hidden rounded-none md:rounded-2xl border-0 md:border-2 md:border-sky-400/30 shadow-[0_24px_80px_rgba(0,0,0,0.85)] bg-[#081730]"
      >
        {children}

        {isNarrowPortrait && !dismissRotatePrompt && (
          <div className="fixed inset-0 z-[100] bg-[#061226]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-sky-500/20 border-2 border-sky-400 flex items-center justify-center mb-4">
              <RotateCw className="w-8 h-8 text-sky-300" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white mb-2">
              Rotate to Landscape
            </h2>
            <p className="text-sky-100/80 text-sm max-w-xs mb-6">
              LOFI QUEST plays best in 16:9 landscape orientation for platforming controls and full island vistas.
            </p>
            <button
              type="button"
              onClick={() => setDismissRotatePrompt(true)}
              className="px-5 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm border-2 border-slate-950 shadow-md"
            >
              Play in Current View
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

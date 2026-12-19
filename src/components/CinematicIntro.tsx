import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { SuvariLogo } from './SuvariLogo.tsx';
import { Language } from '../types/index.ts';
import { COPY } from '../i18n/translations.ts';

interface CinematicIntroProps {
  lang: Language;
  logoUrl?: string;
  onComplete: () => void;
}

export const CinematicIntro: React.FC<CinematicIntroProps> = ({
  lang,
  logoUrl,
  onComplete,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const logoWrapRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);
  const completedRef = useRef(false);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      finish();
      return;
    }

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: finish,
      });

      tl.fromTo(
        logoWrapRef.current,
        { opacity: 0, y: 18, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.75, ease: 'power3.out' }
      )
        .fromTo(
          lineRef.current,
          { scaleX: 0, opacity: 0 },
          { scaleX: 1, opacity: 1, duration: 0.55, ease: 'power2.out' },
          '-=0.35'
        )
        .fromTo(
          subtitleRef.current,
          { opacity: 0, y: 8 },
          { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' },
          '-=0.25'
        )
        .to(
          containerRef.current,
          { opacity: 0, y: -24, duration: 0.55, ease: 'power3.inOut' },
          '+=0.35'
        );
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[100] bg-[#09090B] flex flex-col items-center justify-center px-6"
      role="presentation"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(201,164,92,0.12),transparent_60%)] pointer-events-none" />
      <div ref={logoWrapRef} className="relative z-10 flex flex-col items-center">
        <SuvariLogo logoUrl={logoUrl} size="lg" />
      </div>
      <div
        ref={lineRef}
        className="relative z-10 w-40 h-px bg-gradient-to-r from-transparent via-[#C9A45C] to-transparent my-6 origin-center"
      />
      <p
        ref={subtitleRef}
        className="relative z-10 text-xs tracking-[0.22em] text-[#C8C1B3]"
      >
        {COPY[lang].intro.subtitle}
      </p>
      <button
        type="button"
        onClick={finish}
        className="relative z-10 mt-10 text-xs text-[#8F897E] hover:text-[#C9A45C] transition-colors cursor-pointer"
      >
        {COPY[lang].intro.skip}
      </button>
    </div>
  );
};

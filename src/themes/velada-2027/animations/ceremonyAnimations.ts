/**
 * Coreografía GSAP exclusiva para el Modo Presentación / Ceremonia en Vivo.
 * Sin `registerPlugin` en top-level: todas las animaciones son client-only
 * y respetan `prefers-reduced-motion`.
 */

import gsap from 'gsap';
import { animateResultBars } from './scrollChoreography';
import { prefersReducedMotion } from './stageAnimations';

function clearAndShow(targets: Element[]): void {
  if (targets.length === 0) return;
  gsap.set(targets, { clearProps: 'transform,opacity,visibility' });
}

/**
 * Cortinilla inicial (Slide 0).
 */
export function animateCeremonyCover(scopeEl: HTMLElement | null): gsap.core.Timeline | null {
  if (typeof window === 'undefined' || !scopeEl) return null;
  const els = gsap.utils.toArray<HTMLElement>('[data-ceremony-cover]', scopeEl);
  if (els.length === 0) return null;

  if (prefersReducedMotion()) {
    clearAndShow(els);
    return null;
  }

  gsap.killTweensOf(els);
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
  tl.fromTo(
    els,
    { y: 36, autoAlpha: 0 },
    {
      y: 0,
      autoAlpha: 1,
      duration: 0.72,
      stagger: 0.09,
      clearProps: 'transform',
    },
  );
  return tl;
}

/**
 * Paso 1: Revelado del número de anuncio, etiqueta y título colosal.
 */
export function animateCeremonyIntro(scopeEl: HTMLElement | null): gsap.core.Timeline | null {
  if (typeof window === 'undefined' || !scopeEl) return null;
  const accentBar = scopeEl.querySelector<HTMLElement>('[data-ceremony-accent-bar]');
  const els = gsap.utils.toArray<HTMLElement>('[data-ceremony-intro]', scopeEl);

  if (prefersReducedMotion()) {
    if (accentBar) gsap.set(accentBar, { scaleX: 1, transformOrigin: 'left center' });
    clearAndShow(els);
    return null;
  }

  gsap.killTweensOf([accentBar, ...els].filter(Boolean));
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });

  if (accentBar) {
    tl.fromTo(
      accentBar,
      { scaleX: 0, transformOrigin: 'left center' },
      { scaleX: 1, duration: 0.55 },
      0,
    );
  }

  if (els.length > 0) {
    tl.fromTo(
      els,
      { y: 42, autoAlpha: 0 },
      {
        y: 0,
        autoAlpha: 1,
        duration: 0.68,
        stagger: 0.08,
        clearProps: 'transform',
      },
      0.06,
    );
  }

  return tl;
}

/**
 * Paso 2: Postulados en escena con cascada stagger.
 */
export function animateCeremonyRoster(scopeEl: HTMLElement | null): gsap.core.Timeline | null {
  if (typeof window === 'undefined' || !scopeEl) return null;
  const heading = scopeEl.querySelector<HTMLElement>('[data-ceremony-roster-head]');
  const cards = gsap.utils.toArray<HTMLElement>('[data-ceremony-card]', scopeEl);

  if (prefersReducedMotion()) {
    clearAndShow([heading, ...cards].filter(Boolean) as Element[]);
    return null;
  }

  gsap.killTweensOf([heading, ...cards].filter(Boolean));
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });

  if (heading) {
    tl.fromTo(
      heading,
      { y: 20, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: 0.45, clearProps: 'transform' },
      0,
    );
  }

  if (cards.length > 0) {
    tl.fromTo(
      cards,
      { y: 48, scale: 0.94, autoAlpha: 0 },
      {
        y: 0,
        scale: 1,
        autoAlpha: 1,
        duration: 0.62,
        stagger: 0.075,
        clearProps: 'transform',
      },
      0.1,
    );
  }

  return tl;
}

/**
 * Paso 3 (Vista Hero): Impacto dramático al revelar ganador / empate / voto en blanco.
 */
export function animateWinnerReveal(scopeEl: HTMLElement | null): gsap.core.Timeline | null {
  if (typeof window === 'undefined' || !scopeEl) return null;
  const flash = scopeEl.querySelector<HTMLElement>('[data-ceremony-flash]');
  const marquee = scopeEl.querySelector<HTMLElement>('[data-ceremony-marquee]');
  const portraits = gsap.utils.toArray<HTMLElement>('[data-ceremony-winner-portrait]', scopeEl);
  const labels = gsap.utils.toArray<HTMLElement>('[data-ceremony-winner-label]', scopeEl);

  if (prefersReducedMotion()) {
    if (flash) gsap.set(flash, { scaleX: 0, autoAlpha: 0 });
    clearAndShow([marquee, ...portraits, ...labels].filter(Boolean) as Element[]);
    return null;
  }

  gsap.killTweensOf([flash, marquee, ...portraits, ...labels].filter(Boolean));
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });

  if (flash) {
    tl.fromTo(
      flash,
      { scaleX: 0, autoAlpha: 0.95, transformOrigin: 'left center' },
      { scaleX: 1, duration: 0.34, ease: 'power4.inOut' },
      0,
    ).to(
      flash,
      { autoAlpha: 0, scaleX: 1, duration: 0.38, ease: 'power2.out' },
      0.34,
    );
  }

  if (marquee) {
    tl.fromTo(
      marquee,
      { autoAlpha: 0, scale: 1.06 },
      { autoAlpha: 0.09, scale: 1, duration: 0.9, clearProps: 'transform' },
      0.12,
    );
  }

  if (portraits.length > 0) {
    tl.fromTo(
      portraits,
      { scale: 0.84, y: 28, autoAlpha: 0 },
      {
        scale: 1,
        y: 0,
        autoAlpha: 1,
        duration: 0.72,
        stagger: 0.1,
        clearProps: 'transform',
      },
      0.16,
    );
  }

  if (labels.length > 0) {
    tl.fromTo(
      labels,
      { y: 30, autoAlpha: 0 },
      {
        y: 0,
        autoAlpha: 1,
        duration: 0.58,
        stagger: 0.07,
        clearProps: 'transform',
      },
      0.28,
    );
  }

  return tl;
}

/**
 * Transición suave al desglose completo (tecla D) con barras `scaleX` y contadores.
 */
export function animateBreakdownReveal(scopeEl: HTMLElement | null): void {
  if (typeof window === 'undefined' || !scopeEl) return;
  const panel = scopeEl.querySelector<HTMLElement>('[data-ceremony-breakdown]');

  if (panel) {
    if (prefersReducedMotion()) {
      clearAndShow([panel]);
    } else {
      gsap.killTweensOf(panel);
      gsap.fromTo(
        panel,
        { y: 22, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 0.42, ease: 'power3.out', clearProps: 'transform' },
      );
    }
  }

  animateResultBars(scopeEl);
}

/**
 * Slide Final: Cartelera con todos los ganadores electos reunidos.
 */
export function animateCeremonyFinale(scopeEl: HTMLElement | null): gsap.core.Timeline | null {
  if (typeof window === 'undefined' || !scopeEl) return null;
  const header = scopeEl.querySelector<HTMLElement>('[data-ceremony-finale-head]');
  const items = gsap.utils.toArray<HTMLElement>('[data-ceremony-finale-card]', scopeEl);

  if (prefersReducedMotion()) {
    clearAndShow([header, ...items].filter(Boolean) as Element[]);
    return null;
  }

  gsap.killTweensOf([header, ...items].filter(Boolean));
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });

  if (header) {
    tl.fromTo(
      header,
      { y: 28, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: 0.6, clearProps: 'transform' },
      0,
    );
  }

  if (items.length > 0) {
    tl.fromTo(
      items,
      { y: 36, scale: 0.94, autoAlpha: 0 },
      {
        y: 0,
        scale: 1,
        autoAlpha: 1,
        duration: 0.56,
        stagger: 0.08,
        clearProps: 'transform',
      },
      0.16,
    );
  }

  return tl;
}

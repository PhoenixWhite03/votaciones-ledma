/**
 * Animaciones GSAP para Drawers laterales (perfil del candidato y funciones del cargo).
 */

import gsap from 'gsap';
import { prefersReducedMotion } from './stageAnimations';

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 767px)').matches;
}

export function animateDrawerOpen(
  backdropEl: HTMLElement | null,
  panelEl: HTMLElement | null,
): gsap.core.Timeline | null {
  if (!panelEl) return null;

  const targets = [backdropEl, panelEl].filter(Boolean) as HTMLElement[];
  gsap.killTweensOf(targets);

  if (prefersReducedMotion()) {
    if (backdropEl) gsap.set(backdropEl, { autoAlpha: 1 });
    gsap.set(panelEl, { xPercent: 0, yPercent: 0, autoAlpha: 1 });
    return null;
  }

  const mobile = isMobileViewport();
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });

  if (backdropEl) {
    tl.fromTo(
      backdropEl,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 0.26 },
      0,
    );
  }

  tl.fromTo(
    panelEl,
    mobile
      ? { yPercent: 100, xPercent: 0, autoAlpha: 1 }
      : { xPercent: 100, yPercent: 0, autoAlpha: 1 },
    {
      xPercent: 0,
      yPercent: 0,
      autoAlpha: 1,
      duration: 0.42,
      clearProps: 'transform',
    },
    0,
  );

  return tl;
}

export function animateDrawerClose(
  backdropEl: HTMLElement | null,
  panelEl: HTMLElement | null,
  onComplete: () => void,
): gsap.core.Timeline | null {
  if (!panelEl) {
    onComplete();
    return null;
  }

  const targets = [backdropEl, panelEl].filter(Boolean) as HTMLElement[];
  gsap.killTweensOf(targets);

  if (prefersReducedMotion()) {
    onComplete();
    return null;
  }

  const mobile = isMobileViewport();
  const tl = gsap.timeline({
    defaults: { ease: 'power3.in' },
    onComplete,
  });

  if (backdropEl) {
    tl.to(backdropEl, { autoAlpha: 0, duration: 0.2 }, 0);
  }

  tl.to(
    panelEl,
    mobile
      ? { yPercent: 100, duration: 0.28 }
      : { xPercent: 100, duration: 0.28 },
    0,
  );

  return tl;
}

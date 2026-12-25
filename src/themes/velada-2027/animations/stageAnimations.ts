/**
 * Animaciones puras de GSAP para el Escenario Principal (Stage),
 * transición de pose ('principal' -> 'hover') y feedback táctil de selección.
 */

import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

let gsapClientReady = false;

function ensureGsapClient(): void {
  if (typeof window === 'undefined' || gsapClientReady) return;
  gsap.registerPlugin(useGSAP);
  gsapClientReady = true;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Transición de cambio de candidato en el Stage principal.
 */
export function animateStageCandidateSwap(
  containerEl: HTMLElement | null,
  direction: 1 | -1 = 1,
): gsap.core.Timeline | null {
  if (typeof window === 'undefined' || !containerEl) return null;
  ensureGsapClient();

  const portrait = containerEl.querySelector('[data-stage-portrait]');
  const meta = containerEl.querySelector('[data-stage-meta]');
  const targets = [portrait, meta].filter(Boolean) as HTMLElement[];

  if (targets.length === 0) return null;

  if (prefersReducedMotion()) {
    gsap.set(targets, { clearProps: 'transform,opacity,visibility' });
    return null;
  }

  gsap.killTweensOf(targets);

  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });

  if (portrait) {
    tl.fromTo(
      portrait,
      {
        x: direction * 28,
        scale: 0.94,
        autoAlpha: 0,
      },
      {
        x: 0,
        scale: 1,
        autoAlpha: 1,
        duration: 0.52,
        clearProps: 'transform',
      },
      0,
    );
  }

  if (meta) {
    tl.fromTo(
      meta,
      {
        x: direction * 18,
        autoAlpha: 0,
      },
      {
        x: 0,
        autoAlpha: 1,
        duration: 0.44,
        clearProps: 'transform',
      },
      0.06,
    );
  }

  return tl;
}

/**
 * Crossfade acelerado por GPU entre la foto 'principal' y la foto 'hover'
 * precargada superpuesta.
 */
export function animatePoseCrossfade(
  hoverImgEl: HTMLElement | null,
  active: boolean,
): gsap.core.Tween | null {
  if (typeof window === 'undefined' || !hoverImgEl) return null;
  ensureGsapClient();

  gsap.killTweensOf(hoverImgEl);

  if (prefersReducedMotion()) {
    gsap.set(hoverImgEl, {
      autoAlpha: active ? 1 : 0,
      scale: 1,
    });
    return null;
  }

  return gsap.to(hoverImgEl, {
    autoAlpha: active ? 1 : 0,
    scale: active ? 1.03 : 1,
    duration: active ? 0.32 : 0.26,
    ease: active ? 'power3.out' : 'power2.out',
    overwrite: 'auto',
  });
}

/**
 * Feedback táctil al presionar "ELEGIR PARA ESTE CARGO" y golpe de sello.
 */
export function animateConfirmStamp(
  buttonEl: HTMLElement | null,
  stampEl?: HTMLElement | null,
): gsap.core.Timeline | null {
  if (typeof window === 'undefined' || prefersReducedMotion()) return null;
  ensureGsapClient();

  const tl = gsap.timeline();

  if (buttonEl) {
    gsap.killTweensOf(buttonEl);
    tl.to(buttonEl, {
      scale: 0.96,
      duration: 0.09,
      ease: 'power2.in',
    }).to(buttonEl, {
      scale: 1,
      duration: 0.24,
      ease: 'back.out(2)',
      clearProps: 'transform',
    });
  }

  if (stampEl) {
    gsap.killTweensOf(stampEl);
    tl.fromTo(
      stampEl,
      { scale: 1.32, autoAlpha: 0 },
      {
        scale: 1,
        autoAlpha: 1,
        duration: 0.28,
        ease: 'power4.out',
        clearProps: 'transform',
      },
      0.04,
    );
  }

  return tl;
}

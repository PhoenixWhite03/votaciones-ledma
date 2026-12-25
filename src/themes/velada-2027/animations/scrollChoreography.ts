/**
 * Coreografía de ScrollTrigger y escrutinio animado (barras `scaleX` + contadores).
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion } from './stageAnimations';

let scrollTriggerRegistered = false;

function ensureScrollTriggerRegistered(): void {
  if (typeof window === 'undefined' || scrollTriggerRegistered) return;
  gsap.registerPlugin(ScrollTrigger);
  scrollTriggerRegistered = true;
}

/**
 * Anima la entrada sutil de cada sección de la boleta al hacer scroll.
 */
export function setupCategoryScrollTriggers(containerEl: HTMLElement | null): void {
  if (typeof window === 'undefined' || !containerEl || prefersReducedMotion()) return;
  ensureScrollTriggerRegistered();

  const sections = gsap.utils.toArray<HTMLElement>('[data-scroll-section]', containerEl);
  if (sections.length === 0) return;

  sections.forEach((section) => {
    gsap.fromTo(
      section,
      { y: 24, autoAlpha: 0.25 },
      {
        y: 0,
        autoAlpha: 1,
        duration: 0.55,
        ease: 'power3.out',
        clearProps: 'transform,opacity,visibility',
        scrollTrigger: {
          trigger: section,
          start: 'top 88%',
          once: true,
        },
      },
    );
  });
}

/**
 * Anima las barras de resultados exclusivamente con `scaleX` (aceleración GPU)
 * y los contadores numéricos de votos / porcentajes.
 */
export function animateResultBars(containerEl: HTMLElement | null): void {
  if (!containerEl) return;

  const bars = gsap.utils.toArray<HTMLElement>('[data-result-bar]', containerEl);
  const counters = gsap.utils.toArray<HTMLElement>('[data-result-counter]', containerEl);

  if (prefersReducedMotion()) {
    bars.forEach((bar) => {
      const ratio = Number(bar.dataset.targetScale ?? '0');
      gsap.set(bar, {
        scaleX: Math.max(0, Math.min(1, ratio)),
        transformOrigin: 'left center',
      });
    });
    counters.forEach((counter) => {
      const target = Number(counter.dataset.targetValue ?? '0');
      const decimals = Number(counter.dataset.decimals ?? '0');
      const suffix = counter.dataset.suffix ?? '';
      counter.textContent = `${target.toFixed(decimals)}${suffix}`;
    });
    return;
  }

  if (bars.length > 0) {
    gsap.fromTo(
      bars,
      { scaleX: 0, transformOrigin: 'left center' },
      {
        scaleX: (_i: number, el: HTMLElement) =>
          Math.max(0, Math.min(1, Number(el.dataset.targetScale ?? '0'))),
        duration: 0.72,
        stagger: 0.06,
        ease: 'power4.out',
      },
    );
  }

  counters.forEach((counter) => {
    const target = Number(counter.dataset.targetValue ?? '0');
    const decimals = Number(counter.dataset.decimals ?? '0');
    const suffix = counter.dataset.suffix ?? '';
    const state = { val: 0 };

    gsap.to(state, {
      val: target,
      duration: 0.75,
      ease: 'power3.out',
      onUpdate: () => {
        counter.textContent = `${state.val.toFixed(decimals)}${suffix}`;
      },
    });
  });
}

/**
 * Desplazamiento suave hacia la siguiente sección de la boleta.
 */
export function scrollToSection(elementId: string): void {
  if (typeof window === 'undefined') return;
  const target = document.getElementById(elementId);
  if (!target) return;

  target.scrollIntoView({
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    block: 'start',
  });
}

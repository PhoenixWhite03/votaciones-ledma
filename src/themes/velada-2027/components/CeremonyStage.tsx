/**
 * Pantalla de Ceremonia / Modo Presentación a pantalla completa para proyector.
 * Inspirada en los anuncios de ganadores de La Velada.
 *
 * Controles de teclado:
 * - ArrowRight / Space: avanzar paso / revelar ganador
 * - ArrowLeft: retroceder
 * - D: alternar Solo Ganador (Hero) vs Desglose Completo (solo en Paso 3)
 * - F: pantalla completa
 * - R: refrescar votos en vivo sin salir de fullscreen
 * - Escape: cerrar selector rápido
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Crown,
  List,
  Maximize2,
  Minimize2,
  RefreshCw,
  X,
} from 'lucide-react';
import type { PresentacionCandidato, PresentacionData } from '@core/types';
import { adminApiClient } from '@core/services/adminApiClient';
import { getCelebrationPhoto, resolveCategoryOutcome } from '@core/utils/ceremony';
import { getMonogram, getPrincipalPhoto } from '@core/utils/photos';
import {
  animateBreakdownReveal,
  animateCeremonyCover,
  animateCeremonyFinale,
  animateCeremonyIntro,
  animateCeremonyRoster,
  animateWinnerReveal,
} from '../animations/ceremonyAnimations';

export interface CeremonyStageProps {
  initialData: PresentacionData;
}

type SlideState =
  | { type: 'cover' }
  | { type: 'category'; catIndex: number; step: 1 | 2 | 3 }
  | { type: 'finale' };

function CandidatePortrait({
  candidato,
  useCelebration = false,
  className = '',
  monogramClassName = 'text-6xl md:text-8xl',
}: {
  candidato: PresentacionCandidato;
  useCelebration?: boolean;
  className?: string;
  monogramClassName?: string;
}) {
  if (candidato.es_voto_blanco) {
    return (
      <div
        className={`relative overflow-hidden bg-[var(--bg-surface)] flex items-center justify-center ${className}`}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(-45deg, rgba(245,245,240,0.22) 0, rgba(245,245,240,0.22) 1px, transparent 1px, transparent 14px)',
          }}
          aria-hidden="true"
        />
        <span className="relative z-10 w-16 h-16 border border-[var(--border-strong)] flex items-center justify-center font-mono-tech text-sm text-[var(--text-muted)]">
          —
        </span>
      </div>
    );
  }

  const photoUrl = useCelebration
    ? getCelebrationPhoto(candidato)
    : getPrincipalPhoto(candidato.galeria_fotos, candidato.foto_url);

  return (
    <div className={`relative overflow-hidden bg-[var(--bg-elevated)] ${className}`}>
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={candidato.nombre}
          className="absolute inset-0 w-full h-full object-cover object-top"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-[var(--bg-surface)] relative">
          <div
            className="absolute inset-0 opacity-15"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px)',
              backgroundSize: '36px 36px',
            }}
            aria-hidden="true"
          />
          <span
            className={`relative z-10 font-display text-[var(--text-primary)] leading-none ${monogramClassName}`}
          >
            {getMonogram(candidato.nombre)}
          </span>
        </div>
      )}
    </div>
  );
}

export function CeremonyStage({ initialData }: CeremonyStageProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const hideBarTimerRef = useRef<number | null>(null);

  const [data, setData] = useState<PresentacionData>(initialData);
  const [slide, setSlide] = useState<SlideState>({ type: 'cover' });
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [barVisible, setBarVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshToast, setRefreshToast] = useState<string | null>(null);

  const categorias = data.categorias;
  const totalCats = categorias.length;

  const activeCategory =
    slide.type === 'category' ? categorias[slide.catIndex] ?? null : null;

  const activeOutcome = useMemo(
    () => (activeCategory ? resolveCategoryOutcome(activeCategory) : null),
    [activeCategory],
  );

  // Navegación determinista (reset automático de showBreakdown para evitar spoilers)
  const goNext = useCallback(() => {
    setShowBreakdown(false);
    setSlide((prev) => {
      if (prev.type === 'cover') {
        return totalCats > 0
          ? { type: 'category', catIndex: 0, step: 1 }
          : { type: 'finale' };
      }
      if (prev.type === 'category') {
        if (prev.step < 3) {
          return { ...prev, step: (prev.step + 1) as 2 | 3 };
        }
        if (prev.catIndex + 1 < totalCats) {
          return { type: 'category', catIndex: prev.catIndex + 1, step: 1 };
        }
        return { type: 'finale' };
      }
      return prev;
    });
  }, [totalCats]);

  const goPrev = useCallback(() => {
    setShowBreakdown(false);
    setSlide((prev) => {
      if (prev.type === 'cover') return prev;
      if (prev.type === 'finale') {
        return totalCats > 0
          ? { type: 'category', catIndex: totalCats - 1, step: 3 }
          : { type: 'cover' };
      }
      if (prev.step > 1) {
        return { ...prev, step: (prev.step - 1) as 1 | 2 };
      }
      if (prev.catIndex > 0) {
        return { type: 'category', catIndex: prev.catIndex - 1, step: 3 };
      }
      return { type: 'cover' };
    });
  }, [totalCats]);

  const jumpToSlide = useCallback((next: SlideState) => {
    setShowBreakdown(false);
    setQuickJumpOpen(false);
    setSlide(next);
  }, []);

  const toggleBreakdown = useCallback(() => {
    if (slide.type !== 'category' || slide.step !== 3) return;
    setShowBreakdown((v) => !v);
  }, [slide]);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignorar si el navegador restringe Fullscreen
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const fresh = await adminApiClient.getPresentationData(data.evento.slug);
      setData(fresh);
      setRefreshToast(
        `Actualizado · ${fresh.quorum.total_votaron}/${fresh.quorum.total_habilitados}`,
      );
      window.setTimeout(() => setRefreshToast(null), 2200);
    } catch {
      setRefreshToast('No se pudo refrescar');
      window.setTimeout(() => setRefreshToast(null), 2200);
    } finally {
      setRefreshing(false);
    }
  }, [data.evento.slug, refreshing]);

  // Barra inferior auto-ocultable tras 3 segundos de inactividad
  const revealBar = useCallback(() => {
    setBarVisible(true);
    if (hideBarTimerRef.current !== null) {
      window.clearTimeout(hideBarTimerRef.current);
    }
    if (!quickJumpOpen) {
      hideBarTimerRef.current = window.setTimeout(() => {
        setBarVisible(false);
      }, 3000);
    }
  }, [quickJumpOpen]);

  useEffect(() => {
    revealBar();
    return () => {
      if (hideBarTimerRef.current !== null) {
        window.clearTimeout(hideBarTimerRef.current);
      }
    };
  }, [revealBar]);

  // Sincronía con Fullscreen
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Atajos de teclado
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'ArrowRight' || e.code === 'Space') {
        e.preventDefault();
        goNext();
        return;
      }
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
        return;
      }
      if (e.code === 'KeyD') {
        e.preventDefault();
        toggleBreakdown();
        return;
      }
      if (e.code === 'KeyF') {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }
      if (e.code === 'KeyR') {
        e.preventDefault();
        void handleRefresh();
        return;
      }
      if (e.code === 'Escape' && quickJumpOpen) {
        e.preventDefault();
        setQuickJumpOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, handleRefresh, quickJumpOpen, toggleBreakdown, toggleFullscreen]);

  // Animaciones GSAP por slide/paso
  const slideKey =
    slide.type === 'category'
      ? `cat-${slide.catIndex}-step-${slide.step}-bd-${showBreakdown}`
      : slide.type;

  useGSAP(
    () => {
      const el = rootRef.current;
      if (!el) return;

      if (slide.type === 'cover') {
        animateCeremonyCover(el);
      } else if (slide.type === 'finale') {
        animateCeremonyFinale(el);
      } else if (slide.step === 1) {
        animateCeremonyIntro(el);
      } else if (slide.step === 2) {
        animateCeremonyRoster(el);
      } else if (showBreakdown) {
        animateBreakdownReveal(el);
      } else {
        animateWinnerReveal(el);
      }
    },
    { dependencies: [slideKey, data.generated_at], scope: rootRef },
  );

  // Texto principal del marquee de fondo en Paso 3 Hero
  const winnerMarqueeText = useMemo(() => {
    if (!activeOutcome) return '';
    if (activeOutcome.tipo === 'ganador_unico') {
      return activeOutcome.ganadores[0].nombre.toUpperCase();
    }
    if (activeOutcome.tipo === 'empate') {
      return 'EMPATE TÉCNICO';
    }
    if (activeOutcome.tipo === 'voto_blanco') {
      return activeCategory?.modo_votacion === 'oficial'
        ? 'VOTO EN BLANCO'
        : 'SIN SUGERENCIA';
    }
    return 'SIN VOTOS';
  }, [activeCategory?.modo_votacion, activeOutcome]);

  const isFirstSlide = slide.type === 'cover';
  const isLastSlide = slide.type === 'finale';

  return (
    <div
      ref={rootRef}
      onMouseMove={revealBar}
      onTouchStart={revealBar}
      className="relative min-h-dvh w-full bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-hidden flex flex-col justify-between select-none"
    >
      {/* Flash de impacto (Paso 3) */}
      <div
        data-ceremony-flash
        className="pointer-events-none fixed inset-0 z-30 bg-[var(--accent)] opacity-0"
        aria-hidden="true"
      />

      {/* Cabecera minimalista para proyector */}
      <header className="relative z-20 px-6 py-4 md:px-12 hairline-b flex items-center justify-between gap-4 bg-[var(--bg-primary)]/90 backdrop-blur-sm">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-block size-2.5 bg-[var(--accent)] shrink-0" aria-hidden="true" />
          <span className="font-mono-tech text-[11px] text-[var(--text-muted)] truncate">
            {data.evento.titulo.toUpperCase()}
          </span>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {refreshToast && (
            <span className="font-mono-tech text-[10px] px-2.5 py-1 bg-[var(--accent)] text-[var(--accent-ink)] font-bold">
              {refreshToast}
            </span>
          )}
          <span className="font-mono-tech text-[11px] text-[var(--accent)]">
            {slide.type === 'cover' && 'BIENVENIDA'}
            {slide.type === 'category' &&
              `ANUNCIO ${String(slide.catIndex + 1).padStart(2, '0')} / ${String(totalCats).padStart(2, '0')}`}
            {slide.type === 'finale' && 'CIERRE OFICIAL'}
          </span>
        </div>
      </header>

      {/* Escenario principal */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-10 md:px-12 md:py-12">
        {/* ================= SLIDE 0: CORTINILLA INICIAL ================= */}
        {slide.type === 'cover' && (
          <div className="w-full max-w-6xl mx-auto text-center space-y-8">
            <div data-ceremony-cover className="flex flex-wrap items-center justify-center gap-3">
              <span className="font-mono-tech text-xs px-3 py-1.5 bg-[var(--accent)] text-[var(--accent-ink)] font-bold">
                CEREMONIA EN VIVO
              </span>
              <span className="font-mono-tech text-xs px-3 py-1.5 hairline-strong text-[var(--text-muted)]">
                {totalCats} {totalCats === 1 ? 'CATEGORÍA' : 'CATEGORÍAS'} · QUÓRUM{' '}
                {data.quorum.total_votaron}/{data.quorum.total_habilitados}
              </span>
            </div>

            <h1
              data-ceremony-cover
              className="font-display text-[clamp(3.6rem,11vw,9.5rem)] leading-[0.86] text-[var(--text-primary)] tracking-tight"
            >
              {data.evento.titulo}
            </h1>

            {data.evento.descripcion && (
              <p
                data-ceremony-cover
                className="max-w-2xl mx-auto text-lg md:text-xl text-[var(--text-muted)] leading-relaxed"
              >
                {data.evento.descripcion}
              </p>
            )}

            <div data-ceremony-cover className="pt-4">
              <button
                type="button"
                onClick={goNext}
                className="inline-flex items-center gap-3 bg-[var(--accent)] text-[var(--accent-ink)] px-8 py-4 font-mono-tech text-xs md:text-sm font-bold hover:opacity-90 transition-opacity"
              >
                INICIAR PRESENTACIÓN
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= PASO 1: INTRO DE CATEGORÍA ================= */}
        {slide.type === 'category' && activeCategory && slide.step === 1 && (
          <div className="w-full max-w-6xl mx-auto">
            <div
              data-ceremony-accent-bar
              className="h-1.5 w-32 bg-[var(--accent)] mb-8"
              aria-hidden="true"
            />
            <div data-ceremony-intro className="flex flex-wrap items-center gap-3 mb-5">
              <span className="font-mono-tech text-xs px-3 py-1 bg-[var(--accent)] text-[var(--accent-ink)] font-bold">
                ANUNCIO {String(slide.catIndex + 1).padStart(2, '0')} /{' '}
                {String(totalCats).padStart(2, '0')}
              </span>
              <span className="font-mono-tech text-xs md:text-sm text-[var(--accent)]">
                {activeCategory.etiqueta_tipo}
              </span>
            </div>

            <h1
              data-ceremony-intro
              className="font-display text-[clamp(3.8rem,12vw,10rem)] leading-[0.86] text-[var(--text-primary)]"
            >
              {activeCategory.titulo}
            </h1>

            {activeCategory.descripcion && (
              <p
                data-ceremony-intro
                className="mt-8 max-w-3xl text-xl md:text-2xl text-[var(--text-muted)] leading-relaxed hairline-l border-l-2 border-[var(--accent)] pl-5"
              >
                {activeCategory.descripcion}
              </p>
            )}
          </div>
        )}

        {/* ================= PASO 2: POSTULADOS EN ESCENA ================= */}
        {slide.type === 'category' && activeCategory && slide.step === 2 && (
          <div className="w-full max-w-7xl mx-auto space-y-8">
            <div
              data-ceremony-roster-head
              className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 hairline-b"
            >
              <div>
                <p className="font-mono-tech text-xs text-[var(--accent)] mb-2">
                  {activeCategory.modo_votacion === 'oficial'
                    ? `POSTULADOS OFICIALES // ${activeCategory.etiqueta_tipo}`
                    : 'MÁS MENCIONADOS // ORDEN ALFABÉTICO'}
                </p>
                <h2 className="font-display text-[clamp(2.6rem,6vw,5rem)] leading-[0.9]">
                  {activeCategory.titulo}
                </h2>
              </div>
              <span className="font-mono-tech text-xs text-[var(--text-muted)]">
                {activeCategory.postulados_escena.length}{' '}
                {activeCategory.modo_votacion === 'oficial' ? 'CANDIDATOS' : 'FINALISTAS'}
              </span>
            </div>

            {activeCategory.postulados_escena.length === 0 ? (
              <div
                data-ceremony-card
                className="p-12 hairline-strong bg-[var(--bg-surface)] text-center font-mono-tech text-sm text-[var(--text-muted)]"
              >
                {activeCategory.modo_votacion === 'oficial'
                  ? 'NO HAY CANDIDATOS POSTULADOS EN ESTA CATEGORÍA.'
                  : 'AÚN NO HAY PERSONAS MENCIONADAS EN ESTA CONSULTA.'}
              </div>
            ) : (
              <div
                className={`grid gap-5 justify-center ${
                  activeCategory.postulados_escena.length <= 2
                    ? 'grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto'
                    : activeCategory.postulados_escena.length === 3
                      ? 'grid-cols-1 sm:grid-cols-3 max-w-5xl mx-auto'
                      : activeCategory.postulados_escena.length === 4
                        ? 'grid-cols-2 lg:grid-cols-4'
                        : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-5'
                }`}
              >
                {activeCategory.postulados_escena.map((cand, i) => (
                  <article
                    key={cand.id}
                    data-ceremony-card
                    className="hairline-strong bg-[var(--bg-surface)] flex flex-col overflow-hidden"
                  >
                    <div className="relative aspect-[3/4] w-full">
                      <CandidatePortrait
                        candidato={cand}
                        useCelebration={false}
                        className="w-full h-full"
                        monogramClassName="text-5xl md:text-6xl"
                      />
                      <span className="absolute top-2.5 left-2.5 font-mono-tech text-[10px] px-2 py-0.5 bg-[var(--bg-primary)]/90 text-[var(--accent)] font-bold">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="p-4 hairline-t">
                      <h3 className="font-display text-2xl md:text-3xl leading-[0.95] text-[var(--text-primary)]">
                        {cand.nombre}
                      </h3>
                      {cand.detalle && (
                        <p className="mt-1.5 text-xs md:text-sm text-[var(--text-muted)] line-clamp-2">
                          {cand.detalle}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= PASO 3: REVELACIÓN DEL GANADOR ================= */}
        {slide.type === 'category' && activeCategory && activeOutcome && slide.step === 3 && (
          <>
            {!showBreakdown ? (
              <div className="relative w-full max-w-7xl mx-auto flex flex-col items-center justify-center">
                {/* Marquee gigante de fondo */}
                <div
                  data-ceremony-marquee
                  className="pointer-events-none fixed inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden opacity-[0.09] z-0"
                  aria-hidden="true"
                >
                  <div className="stage-marquee-track font-display text-[clamp(6rem,20vw,16rem)] leading-none text-[var(--accent)] whitespace-nowrap">
                    <span className="pr-14">{winnerMarqueeText}</span>
                    <span className="pr-14">{winnerMarqueeText}</span>
                    <span className="pr-14">{winnerMarqueeText}</span>
                    <span className="pr-14">{winnerMarqueeText}</span>
                  </div>
                </div>

                {/* Ganador único */}
                {activeOutcome.tipo === 'ganador_unico' && (
                  <div className="relative z-10 w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center max-w-5xl mx-auto">
                    <div className="lg:col-span-5 flex justify-center">
                      <div
                        data-ceremony-winner-portrait
                        className="w-full max-w-[330px] md:max-w-[390px] aspect-[3/4] border-2 border-[var(--accent)] bg-[var(--bg-surface)] overflow-hidden"
                      >
                        <CandidatePortrait
                          candidato={activeOutcome.ganadores[0]}
                          useCelebration={true}
                          className="w-full h-full"
                          monogramClassName="text-8xl md:text-9xl"
                        />
                      </div>
                    </div>

                    <div className="lg:col-span-7 text-center lg:text-left space-y-5">
                      <div
                        data-ceremony-winner-label
                        className="inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 font-mono-tech text-xs font-bold"
                      >
                        <Crown className="size-4" />
                        {activeCategory.modo_votacion === 'oficial'
                          ? 'GANADOR OFICIAL'
                          : 'MÁS SUGERIDO'}
                      </div>
                      <p
                        data-ceremony-winner-label
                        className="font-mono-tech text-xs md:text-sm text-[var(--text-muted)]"
                      >
                        {activeCategory.titulo.toUpperCase()}
                      </p>
                      <h2
                        data-ceremony-winner-label
                        className="font-display text-[clamp(3.6rem,9vw,7.8rem)] leading-[0.86] text-[var(--text-primary)]"
                      >
                        {activeOutcome.ganadores[0].nombre}
                      </h2>
                      {activeOutcome.ganadores[0].detalle && (
                        <p
                          data-ceremony-winner-label
                          className="text-lg md:text-xl text-[var(--text-muted)] max-w-xl mx-auto lg:mx-0"
                        >
                          {activeOutcome.ganadores[0].detalle}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Empate técnico */}
                {activeOutcome.tipo === 'empate' && (
                  <div className="relative z-10 w-full space-y-8 text-center">
                    <div data-ceremony-winner-label className="space-y-3">
                      <span className="inline-flex items-center gap-2 bg-[var(--accent-alt)] text-white px-4 py-2 font-mono-tech text-xs font-bold">
                        EMPATE TÉCNICO
                      </span>
                      <h2 className="font-display text-[clamp(2.8rem,6.5vw,5.2rem)] leading-[0.9]">
                        {activeCategory.titulo}
                      </h2>
                      <p className="font-mono-tech text-xs text-[var(--text-muted)]">
                        {activeOutcome.ganadores.length} OPCIONES EMPATADAS EN PRIMER LUGAR
                      </p>
                    </div>

                    <div
                      className={`grid gap-6 justify-center mx-auto ${
                        activeOutcome.ganadores.length === 2
                          ? 'grid-cols-1 sm:grid-cols-2 max-w-3xl'
                          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl'
                      }`}
                    >
                      {activeOutcome.ganadores.map((winner) => (
                        <article
                          key={winner.id}
                          data-ceremony-winner-portrait
                          className="border-2 border-[var(--accent-alt)] bg-[var(--bg-surface)] overflow-hidden"
                        >
                          <div className="aspect-[3/4] w-full">
                            <CandidatePortrait
                              candidato={winner}
                              useCelebration={true}
                              className="w-full h-full"
                              monogramClassName="text-6xl"
                            />
                          </div>
                          <div className="p-4 hairline-t">
                            <h3 className="font-display text-3xl leading-none">
                              {winner.nombre}
                            </h3>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                {/* Gana el Voto en Blanco */}
                {activeOutcome.tipo === 'voto_blanco' && (
                  <div
                    data-ceremony-winner-label
                    className="relative z-10 max-w-3xl w-full hairline-strong bg-[var(--bg-surface)] p-10 md:p-16 text-center space-y-5"
                  >
                    <p className="font-mono-tech text-xs text-[var(--text-muted)]">
                      {activeCategory.titulo.toUpperCase()}
                    </p>
                    <h2 className="font-display text-[clamp(3rem,8vw,6.2rem)] leading-[0.9] text-[var(--text-primary)]">
                      {activeCategory.modo_votacion === 'oficial'
                        ? 'GANA EL VOTO EN BLANCO'
                        : 'SIN SUGERENCIA MAYORITARIA'}
                    </h2>
                    <p className="text-base md:text-lg text-[var(--text-muted)]">
                      {activeCategory.modo_votacion === 'oficial'
                        ? 'La mayoría eligió la abstención activa en esta categoría.'
                        : 'La mayoría prefirió no emitir una sugerencia en esta consulta.'}
                    </p>
                  </div>
                )}

                {/* Sin votos */}
                {activeOutcome.tipo === 'sin_votos' && (
                  <div
                    data-ceremony-winner-label
                    className="relative z-10 max-w-3xl w-full hairline-strong bg-[var(--bg-surface)] p-10 md:p-16 text-center space-y-4"
                  >
                    <p className="font-mono-tech text-xs text-[var(--text-muted)]">
                      {activeCategory.titulo.toUpperCase()}
                    </p>
                    <h2 className="font-display text-5xl md:text-7xl leading-none">
                      SIN VOTOS REGISTRADOS
                    </h2>
                  </div>
                )}
              </div>
            ) : (
              /* Desglose Completo (tecla D) */
              <div data-ceremony-breakdown className="w-full max-w-5xl mx-auto space-y-7">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 hairline-b">
                  <div>
                    <p className="font-mono-tech text-xs text-[var(--accent)] mb-2">
                      DESGLOSE COMPLETO // {activeCategory.etiqueta_tipo}
                    </p>
                    <h2 className="font-display text-[clamp(2.6rem,6vw,4.8rem)] leading-[0.9]">
                      {activeCategory.titulo}
                    </h2>
                  </div>
                  <span className="font-mono-tech text-xs text-[var(--accent)]">
                    {activeCategory.total_votos}{' '}
                    {activeCategory.total_votos === 1 ? 'VOTO' : 'VOTOS'}
                  </span>
                </div>

                <div className="space-y-4">
                  {activeCategory.resultados.map((row) => {
                    const isWinner = activeOutcome.ganadores.some((g) => g.id === row.id);
                    const ratio = Math.max(0, Math.min(1, row.porcentaje / 100));

                    return (
                      <div key={row.id} className="space-y-2">
                        <div className="flex items-baseline justify-between gap-4">
                          <div className="flex items-center gap-3 min-w-0">
                            {isWinner && !row.es_voto_blanco && (
                              <Crown className="size-4 text-[var(--accent)] shrink-0" />
                            )}
                            <span
                              className={`font-display text-2xl md:text-4xl leading-none truncate ${
                                isWinner && activeOutcome.tipo === 'empate'
                                  ? 'text-[var(--accent-alt)]'
                                  : isWinner
                                    ? 'text-[var(--accent)]'
                                    : row.es_voto_blanco
                                      ? 'text-[var(--text-muted)]'
                                      : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {row.nombre}
                            </span>
                          </div>
                          <div className="flex items-baseline gap-4 shrink-0">
                            <span className="font-mono-tech text-xs md:text-sm text-[var(--text-muted)]">
                              {row.votos} {row.votos === 1 ? 'voto' : 'votos'}
                            </span>
                            <span
                              data-result-counter
                              data-target-value={row.porcentaje}
                              data-decimals="1"
                              data-suffix="%"
                              className="font-display text-3xl md:text-4xl leading-none w-20 text-right"
                            >
                              {row.porcentaje.toFixed(1)}%
                            </span>
                          </div>
                        </div>

                        <div className="h-4 w-full bg-[var(--bg-surface)] hairline-all overflow-hidden">
                          <div
                            data-result-bar
                            data-target-scale={ratio}
                            style={{
                              transform: `scaleX(${ratio})`,
                              transformOrigin: 'left center',
                            }}
                            className={`h-full w-full will-change-transform ${
                              isWinner && activeOutcome.tipo === 'empate'
                                ? 'bg-[var(--accent-alt)]'
                                : isWinner
                                  ? 'bg-[var(--accent)]'
                                  : row.es_voto_blanco
                                    ? 'bg-[var(--text-muted)]/40'
                                    : 'bg-[var(--text-primary)]/75'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* ================= SLIDE FINAL: TODOS LOS GANADORES ================= */}
        {slide.type === 'finale' && (
          <div className="w-full max-w-7xl mx-auto space-y-8">
            <div
              data-ceremony-finale-head
              className="text-center space-y-3 pb-6 hairline-b"
            >
              <span className="inline-block font-mono-tech text-xs px-3 py-1 bg-[var(--accent)] text-[var(--accent-ink)] font-bold">
                CUADRO FINAL // {data.evento.titulo.toUpperCase()}
              </span>
              <h2 className="font-display text-[clamp(3rem,8vw,6.5rem)] leading-[0.88]">
                RESULTADOS DE LA CEREMONIA
              </h2>
            </div>

            <div
              className={`grid gap-5 justify-center ${
                totalCats <= 2
                  ? 'grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto'
                  : totalCats === 3
                    ? 'grid-cols-1 md:grid-cols-3 max-w-6xl mx-auto'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {categorias.map((cat) => {
                const outcome = resolveCategoryOutcome(cat);
                const lead = outcome.ganadores[0] ?? null;

                return (
                  <article
                    key={cat.categoria_id}
                    data-ceremony-finale-card
                    className="hairline-strong bg-[var(--bg-surface)] flex flex-col overflow-hidden"
                  >
                    <div className="px-4 py-2.5 hairline-b bg-[var(--bg-primary)] flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-[10px] text-[var(--accent)] truncate">
                        {cat.titulo.toUpperCase()}
                      </span>
                      {outcome.tipo === 'empate' && (
                        <span className="font-mono-tech text-[9px] px-1.5 py-0.5 bg-[var(--accent-alt)] text-white font-bold shrink-0">
                          EMPATE
                        </span>
                      )}
                    </div>

                    {outcome.tipo === 'ganador_unico' && lead && (
                      <>
                        <div className="aspect-[3/4] w-full">
                          <CandidatePortrait
                            candidato={lead}
                            useCelebration={true}
                            className="w-full h-full"
                            monogramClassName="text-6xl"
                          />
                        </div>
                        <div className="p-4 hairline-t">
                          <p className="font-display text-2xl md:text-3xl leading-none">
                            {lead.nombre}
                          </p>
                        </div>
                      </>
                    )}

                    {outcome.tipo === 'empate' && (
                      <div className="flex-1 p-5 flex flex-col justify-center gap-2 bg-[var(--bg-surface)]">
                        {outcome.ganadores.map((g) => (
                          <p
                            key={g.id}
                            className="font-display text-2xl leading-tight text-[var(--text-primary)]"
                          >
                            {g.nombre}
                          </p>
                        ))}
                      </div>
                    )}

                    {outcome.tipo === 'voto_blanco' && (
                      <div className="flex-1 p-6 flex items-center justify-center text-center">
                        <p className="font-display text-2xl text-[var(--text-muted)]">
                          {cat.modo_votacion === 'oficial'
                            ? 'VOTO EN BLANCO'
                            : 'SIN SUGERENCIA'}
                        </p>
                      </div>
                    )}

                    {outcome.tipo === 'sin_votos' && (
                      <div className="flex-1 p-6 flex items-center justify-center text-center">
                        <p className="font-mono-tech text-xs text-[var(--text-muted)]">
                          SIN VOTOS
                        </p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Menú de salto rápido */}
      {quickJumpOpen && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-md hairline-strong bg-[var(--bg-primary)] shadow-2xl overflow-hidden">
          <div className="px-4 py-3 hairline-b bg-[var(--bg-surface)] flex items-center justify-between">
            <span className="font-mono-tech text-[10px] text-[var(--accent)]">
              SALTO RÁPIDO
            </span>
            <button
              type="button"
              onClick={() => setQuickJumpOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-rigid)]">
            <button
              type="button"
              onClick={() => jumpToSlide({ type: 'cover' })}
              className={`w-full text-left px-4 py-3 font-mono-tech text-[11px] hover:bg-[var(--bg-elevated)] ${
                slide.type === 'cover' ? 'text-[var(--accent)] font-bold' : ''
              }`}
            >
              00 // CORTINILLA INICIAL
            </button>
            {categorias.map((cat, idx) => {
              const active = slide.type === 'category' && slide.catIndex === idx;
              return (
                <button
                  key={cat.categoria_id}
                  type="button"
                  onClick={() => jumpToSlide({ type: 'category', catIndex: idx, step: 1 })}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 hover:bg-[var(--bg-elevated)] ${
                    active ? 'text-[var(--accent)] font-bold' : ''
                  }`}
                >
                  <span className="font-mono-tech text-[11px] truncate">
                    {String(idx + 1).padStart(2, '0')} // {cat.titulo.toUpperCase()}
                  </span>
                  <span className="font-mono-tech text-[9px] text-[var(--text-muted)] shrink-0">
                    {cat.modo_votacion === 'oficial' ? 'OFICIAL' : 'CONSULTA'}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => jumpToSlide({ type: 'finale' })}
              className={`w-full text-left px-4 py-3 font-mono-tech text-[11px] hover:bg-[var(--bg-elevated)] ${
                slide.type === 'finale' ? 'text-[var(--accent)] font-bold' : ''
              }`}
            >
              FIN // RESUMEN DE GANADORES
            </button>
          </div>
        </div>
      )}

      {/* Barra inferior auto-ocultable */}
      <footer
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-40 transition-all duration-300 ${
          barVisible || quickJumpOpen
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <div className="hairline-strong bg-[var(--bg-primary)]/95 backdrop-blur-md px-2 py-2 flex items-center gap-1.5">
          <button
            type="button"
            disabled={isFirstSlide}
            onClick={goPrev}
            aria-label="Anterior"
            className="p-2.5 text-[var(--text-primary)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)] disabled:opacity-30"
          >
            <ChevronLeft className="size-4" />
          </button>

          <button
            type="button"
            disabled={isLastSlide}
            onClick={goNext}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-[10px] font-bold hover:opacity-90 disabled:opacity-35"
          >
            {slide.type === 'category' && slide.step === 2
              ? 'REVELAR GANADOR'
              : slide.type === 'cover'
                ? 'COMENZAR'
                : 'SIGUIENTE'}
            <ChevronRight className="size-3.5" />
          </button>

          {slide.type === 'category' && slide.step === 3 && (
            <button
              type="button"
              onClick={toggleBreakdown}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 font-mono-tech text-[10px] font-bold transition-colors ${
                showBreakdown
                  ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]'
                  : 'hairline-all text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
              }`}
              title="Tecla D"
            >
              <BarChart3 className="size-3.5" />
              <span className="hidden sm:inline">
                {showBreakdown ? 'SOLO GANADOR' : 'DESGLOSE'}
              </span>
              <span className="opacity-60">[D]</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setQuickJumpOpen((v) => !v)}
            className="p-2.5 text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
            title="Salto rápido a categoría"
            aria-label="Salto rápido"
          >
            <List className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            className="p-2.5 text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
            title="Refrescar votos (R)"
            aria-label="Refrescar votos"
          >
            <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="p-2.5 text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
            title="Pantalla completa (F)"
            aria-label="Pantalla completa"
          >
            {isFullscreen ? (
              <Minimize2 className="size-4" />
            ) : (
              <Maximize2 className="size-4" />
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}

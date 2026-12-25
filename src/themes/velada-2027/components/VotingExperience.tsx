/**
 * Orquestador principal de la experiencia pública de votación (`velada-2027`).
 * Conecta los hooks headless de `src/core/hooks/` con los componentes presentacionales
 * y la coreografía GSAP. Cero imports de Supabase.
 */

import { useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import { ArrowDown, BadgeCheck, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import type {
  Categoria,
  CategoriaConOpciones,
  Evento,
  MiembroElegible,
  Opcion,
  ResultadoEvento,
} from '@core/types';
import { useBallotState, useVotingSession } from '@core/hooks';
import {
  scrollToSection,
  setupCategoryScrollTriggers,
} from '../animations/scrollChoreography';
import { BallotSummary } from './BallotSummary';
import { CandidateDrawer } from './CandidateDrawer';
import { ResultsBoard } from './ResultsBoard';
import { RoleDutiesDrawer } from './RoleDutiesDrawer';
import { StageSelector } from './StageSelector';
import { SurveyNominator } from './SurveyNominator';

export interface VotingExperienceProps {
  evento: Evento;
  categorias: CategoriaConOpciones[];
  elegibles: MiembroElegible[];
  initialCode?: string | null;
  initialResultados?: ResultadoEvento | null;
}

export function VotingExperience({
  evento,
  categorias,
  elegibles,
  initialCode,
  initialResultados,
}: VotingExperienceProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [drawerCandidate, setDrawerCandidate] = useState<{
    categoriaTitulo: string;
    categoriaId: string;
    opcion: Opcion;
  } | null>(null);
  const [drawerRole, setDrawerRole] = useState<Categoria | null>(null);

  const session = useVotingSession(evento.slug, initialCode);
  const ballot = useBallotState(categorias, () => {
    session.markAsVoted();
  });

  useGSAP(
    () => {
      setupCategoryScrollTriggers(rootRef.current);
    },
    { scope: rootRef },
  );

  const canVote =
    session.status === 'valid' &&
    Boolean(session.code) &&
    ballot.submitState !== 'success';

  const scrollToNextAfter = (categoriaId: string) => {
    const idx = categorias.findIndex((c) => c.id === categoriaId);
    const nextCat = idx >= 0 ? categorias[idx + 1] : null;
    window.setTimeout(() => {
      scrollToSection(nextCat ? `cat-${nextCat.id}` : 'boleta-resumen');
    }, 240);
  };

  const handleConfirmOfficial = (cat: CategoriaConOpciones, opcion: Opcion) => {
    ballot.selectOfficialOption(cat.id, opcion.id, opcion.es_voto_blanco);
    scrollToNextAfter(cat.id);
  };

  const handleConfirmSurvey = (
    cat: CategoriaConOpciones,
    miembroId: string | null,
    esVotoBlanco: boolean,
  ) => {
    ballot.selectSurveyMember(cat.id, miembroId, esVotoBlanco);
    scrollToNextAfter(cat.id);
  };

  return (
    <div ref={rootRef} className="min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* Barra superior fija */}
      <header className="sticky top-0 z-40 hairline-b bg-[var(--bg-primary)]/95 backdrop-blur-sm px-4 py-3 md:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href="/"
            className="font-mono-tech text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors shrink-0"
          >
            ← INICIO
          </a>
          <span className="text-[var(--border-strong)] shrink-0">/</span>
          <span className="font-mono-tech text-[10px] text-[var(--accent)] truncate">
            {evento.slug}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href={`/${evento.slug}/cargos`}
            className="hidden sm:inline-flex font-mono-tech text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            CARGOS
          </a>
          {evento.resultados_publicos && (
            <button
              type="button"
              onClick={() => scrollToSection('resultados-en-vivo')}
              className="font-mono-tech text-[10px] px-2 py-1 border border-[var(--accent)] text-[var(--accent)]"
            >
              RESULTADOS
            </button>
          )}
          <span className="font-mono-tech text-[10px] px-2 py-1 hairline-strong bg-[var(--bg-surface)]">
            {ballot.estadoBoleta.confirmadas}/{ballot.estadoBoleta.total_categorias}
          </span>
        </div>
      </header>

      {/* Hero editorial */}
      <section className="px-4 py-10 md:px-8 md:py-16 hairline-b bg-[var(--bg-primary)]">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] px-2.5 py-1 bg-[var(--accent)] text-[var(--accent-ink)] font-bold">
              <Lock className="size-3" />
              VOTO SECRETO
            </span>
            <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
              {categorias.length}{' '}
              {categorias.length === 1 ? 'CATEGORÍA' : 'CATEGORÍAS'}
            </span>
          </div>

          <h1 className="font-display text-[clamp(2.9rem,10vw,7.5rem)] leading-[0.88] text-[var(--text-primary)]">
            {evento.titulo}
          </h1>

          {evento.descripcion && (
            <p className="mt-5 max-w-2xl text-base md:text-lg text-[var(--text-muted)] leading-relaxed">
              {evento.descripcion}
            </p>
          )}

          {/* Banner tipo pase oficial / acceso manual */}
          <div className="mt-8">
            {session.status === 'valid' && session.voter && (
              <div className="hairline-strong border-[var(--accent)] bg-[var(--bg-surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <BadgeCheck className="size-6 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-mono-tech text-[10px] text-[var(--accent)]">
                      PASE OFICIAL VALIDADO // ENLACE PROTEGIDO
                    </p>
                    <p className="font-display text-2xl sm:text-3xl leading-none mt-1">
                      HOLA, {session.voter.nombre}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Tu clave ya fue ocultada de la URL. Selecciona tus opciones y
                      emite tu boleta al final.
                    </p>
                  </div>
                </div>
                {categorias[0] && (
                  <button
                    type="button"
                    onClick={() => scrollToSection(`cat-${categorias[0].id}`)}
                    className="inline-flex items-center justify-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] px-5 py-3 font-mono-tech text-xs font-bold shrink-0"
                  >
                    EMPEZAR
                    <ArrowDown className="size-3.5" />
                  </button>
                )}
              </div>
            )}

            {session.status === 'validating' && (
              <div className="hairline-all bg-[var(--bg-surface)] p-5 font-mono-tech text-xs text-[var(--text-muted)]">
                VALIDANDO TU PASE OFICIAL...
              </div>
            )}

            {session.status === 'already_voted' && (
              <div className="hairline-strong border-[var(--accent)] bg-[var(--bg-surface)] p-5 flex items-start gap-3">
                <ShieldCheck className="size-6 text-[var(--accent)] shrink-0 mt-0.5" />
                <div>
                  <p className="font-mono-tech text-[10px] text-[var(--accent)]">
                    BOLETA YA REGISTRADA
                  </p>
                  <p className="text-sm md:text-base text-[var(--text-primary)] mt-1">
                    {session.voter
                      ? `${session.voter.nombre}, tu voto secreto ya quedó registrado.`
                      : 'Tu voto secreto ya fue registrado anteriormente.'}{' '}
                    Puedes explorar los perfiles y cargos en modo lectura.
                  </p>
                </div>
              </div>
            )}

            {(session.status === 'no_code' || session.status === 'invalid') && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void session.validateCode(manualCode);
                }}
                className="hairline-all bg-[var(--bg-surface)] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono-tech text-[10px] text-[var(--text-muted)]">
                    <KeyRound className="size-3.5 text-[var(--accent)]" />
                    {session.status === 'invalid'
                      ? 'CLAVE NO VÁLIDA — MODO LECTURA'
                      : 'MODO LECTURA — INGRESA TU CLAVE DE WHATSAPP PARA VOTAR'}
                  </div>
                  {session.errorMessage && session.status === 'invalid' && (
                    <p className="mt-1.5 text-xs text-[var(--accent-alt)]">
                      {session.errorMessage}
                    </p>
                  )}
                </div>

                <div className="flex gap-2 w-full md:w-auto">
                  <input
                    type="text"
                    maxLength={6}
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                    placeholder="CÓDIGO (6)"
                    className="flex-1 md:w-36 bg-[var(--bg-primary)] hairline-strong px-3.5 py-3 font-mono-tech text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    className="px-5 py-3 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-xs font-bold shrink-0 hover:opacity-90"
                  >
                    VALIDAR
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Categorías (oficiales y encuestas consultivas) */}
      <main>
        {categorias.map((cat, idx) => {
          const sel = ballot.selecciones[cat.id];

          if (cat.modo_votacion === 'oficial') {
            return (
              <StageSelector
                key={cat.id}
                categoria={cat}
                index={idx}
                previewOptionId={ballot.previewByCategory[cat.id] ?? null}
                confirmedOptionId={sel?.confirmado ? sel.opcion_id : null}
                disabled={!canVote}
                onPreviewOption={(opcionId) => ballot.setPreviewOption(cat.id, opcionId)}
                onConfirmOption={(opcion) => handleConfirmOfficial(cat, opcion)}
                onOpenCandidateDrawer={(opcion) =>
                  setDrawerCandidate({
                    categoriaTitulo: cat.titulo,
                    categoriaId: cat.id,
                    opcion,
                  })
                }
                onOpenRoleDuties={() => setDrawerRole(cat)}
              />
            );
          }

          return (
            <SurveyNominator
              key={cat.id}
              categoria={cat}
              index={idx}
              elegibles={elegibles}
              currentVoterId={session.voter?.id ?? null}
              selectedMemberId={sel?.miembro_sugerido_id ?? null}
              isBlankConfirmed={Boolean(sel?.confirmado && sel.es_voto_blanco)}
              isConfirmed={Boolean(sel?.confirmado)}
              disabled={!canVote}
              onConfirmMember={(miembroId, isBlank) =>
                handleConfirmSurvey(cat, miembroId, isBlank)
              }
              onOpenRoleDuties={() => setDrawerRole(cat)}
            />
          );
        })}

        {/* Resumen y envío atómico */}
        {(canVote || ballot.submitState === 'success') && (
          <BallotSummary
            categorias={categorias}
            elegibles={elegibles}
            estadoBoleta={ballot.estadoBoleta}
            canVote={canVote}
            submitState={ballot.submitState}
            submitError={ballot.submitError}
            onSubmit={() => {
              if (session.code) void ballot.submitBallot(session.code);
            }}
          />
        )}

        {/* Escrutinio público en vivo cuando está habilitado */}
        <ResultsBoard
          slug={evento.slug}
          eventoId={evento.id}
          enabled={evento.resultados_publicos}
          initialResultados={initialResultados}
        />
      </main>

      {/* Footer */}
      <footer className="px-4 py-6 md:px-8 flex flex-wrap items-center justify-between gap-4 font-mono-tech text-[10px] text-[var(--text-muted)]">
        <span>{evento.titulo.toUpperCase()}</span>
        <span>TEMA // VELADA-2027</span>
      </footer>

      {/* Drawers laterales GSAP */}
      <CandidateDrawer
        slug={evento.slug}
        categoriaTitulo={drawerCandidate?.categoriaTitulo ?? ''}
        opcion={drawerCandidate?.opcion ?? null}
        isConfirmed={Boolean(
          drawerCandidate &&
            ballot.selecciones[drawerCandidate.categoriaId]?.opcion_id ===
              drawerCandidate.opcion.id,
        )}
        disabled={!canVote}
        onClose={() => setDrawerCandidate(null)}
        onSelect={(opcion) => {
          if (!drawerCandidate) return;
          const cat = categorias.find((c) => c.id === drawerCandidate.categoriaId);
          if (cat) handleConfirmOfficial(cat, opcion);
        }}
      />

      <RoleDutiesDrawer
        slug={evento.slug}
        categoria={drawerRole}
        onClose={() => setDrawerRole(null)}
      />
    </div>
  );
}

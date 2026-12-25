/**
 * Hook headless para manejar el estado de la boleta completa:
 * - previsualización activa en el Stage por categoría oficial
 * - selecciones confirmadas (oficiales y encuesta consultiva)
 * - envío atómico vía RPC `registrar_boleta_completa`
 */

import { useCallback, useMemo, useState } from 'react';
import { votingService } from '../services/votingService';
import type {
  CategoriaConOpciones,
  EstadoBoleta,
  RegistroBoletaResponse,
  SeleccionBoleta,
  VotoEntrada,
} from '../types';

export type BallotSubmitState = 'idle' | 'submitting' | 'success' | 'error';

export interface UseBallotStateReturn {
  previewByCategory: Record<string, string | null>;
  selecciones: Record<string, SeleccionBoleta>;
  estadoBoleta: EstadoBoleta;
  submitState: BallotSubmitState;
  submitError: string | null;
  submitResponse: RegistroBoletaResponse | null;
  setPreviewOption: (categoriaId: string, opcionId: string) => void;
  selectOfficialOption: (
    categoriaId: string,
    opcionId: string,
    esVotoBlanco: boolean,
  ) => void;
  selectSurveyMember: (
    categoriaId: string,
    miembroId: string | null,
    esVotoBlanco?: boolean,
  ) => void;
  submitBallot: (codigo: string) => Promise<boolean>;
}

export function useBallotState(
  categorias: CategoriaConOpciones[],
  onSuccess?: (response: RegistroBoletaResponse) => void,
): UseBallotStateReturn {
  const [previewByCategory, setPreviewByCategory] = useState<Record<string, string | null>>(
    () => {
      const initial: Record<string, string | null> = {};
      for (const cat of categorias) {
        if (cat.modo_votacion === 'oficial') {
          const firstNonBlank = cat.opciones.find((op) => !op.es_voto_blanco);
          initial[cat.id] = firstNonBlank?.id ?? cat.opciones[0]?.id ?? null;
        }
      }
      return initial;
    },
  );

  const [selecciones, setSelecciones] = useState<Record<string, SeleccionBoleta>>({});
  const [submitState, setSubmitState] = useState<BallotSubmitState>('idle');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResponse, setSubmitResponse] = useState<RegistroBoletaResponse | null>(null);

  const setPreviewOption = useCallback((categoriaId: string, opcionId: string) => {
    setPreviewByCategory((prev) => ({ ...prev, [categoriaId]: opcionId }));
  }, []);

  const selectOfficialOption = useCallback(
    (categoriaId: string, opcionId: string, esVotoBlanco: boolean) => {
      setPreviewByCategory((prev) => ({ ...prev, [categoriaId]: opcionId }));
      setSelecciones((prev) => ({
        ...prev,
        [categoriaId]: {
          categoria_id: categoriaId,
          modo_votacion: 'oficial',
          opcion_id: opcionId,
          miembro_sugerido_id: null,
          es_voto_blanco: esVotoBlanco,
          confirmado: true,
        },
      }));
      setSubmitError(null);
    },
    [],
  );

  const selectSurveyMember = useCallback(
    (categoriaId: string, miembroId: string | null, esVotoBlanco = false) => {
      setSelecciones((prev) => ({
        ...prev,
        [categoriaId]: {
          categoria_id: categoriaId,
          modo_votacion: 'encuesta_nominacion',
          opcion_id: null,
          miembro_sugerido_id: esVotoBlanco ? null : miembroId,
          es_voto_blanco: esVotoBlanco || miembroId === null,
          confirmado: true,
        },
      }));
      setSubmitError(null);
    },
    [],
  );

  const estadoBoleta: EstadoBoleta = useMemo(() => {
    const total = categorias.length;
    const confirmadas = categorias.filter((cat) => selecciones[cat.id]?.confirmado).length;
    return {
      selecciones,
      total_categorias: total,
      confirmadas,
      completa: total > 0 && confirmadas === total,
    };
  }, [categorias, selecciones]);

  const submitBallot = useCallback(
    async (codigo: string): Promise<boolean> => {
      if (!estadoBoleta.completa) {
        setSubmitError('Completa todas las categorías antes de emitir tu boleta.');
        return false;
      }

      setSubmitState('submitting');
      setSubmitError(null);

      try {
        const votosPayload: VotoEntrada[] = categorias.map((cat) => {
          const sel = selecciones[cat.id];
          return {
            categoria_id: cat.id,
            opcion_id: cat.modo_votacion === 'oficial' ? sel.opcion_id : null,
            miembro_sugerido_id:
              cat.modo_votacion === 'encuesta_nominacion'
                ? sel.miembro_sugerido_id
                : null,
          };
        });

        const response = await votingService.registrarBoleta(codigo, votosPayload);
        setSubmitResponse(response);
        setSubmitState('success');
        onSuccess?.(response);
        return true;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No pudimos registrar tu boleta. Inténtalo nuevamente.';
        setSubmitError(message);
        setSubmitState('error');
        return false;
      }
    },
    [categorias, estadoBoleta.completa, onSuccess, selecciones],
  );

  return {
    previewByCategory,
    selecciones,
    estadoBoleta,
    submitState,
    submitError,
    submitResponse,
    setPreviewOption,
    selectOfficialOption,
    selectSurveyMember,
    submitBallot,
  };
}

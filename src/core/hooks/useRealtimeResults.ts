/**
 * Hook headless para resultados consolidados con Supabase Realtime y debounce.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { votingService } from '../services/votingService';
import type { ResultadoEvento } from '../types';

export interface UseRealtimeResultsReturn {
  resultados: ResultadoEvento | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useRealtimeResults(
  slug: string,
  eventoId: string | null | undefined,
  enabled: boolean,
  initialResultados?: ResultadoEvento | null,
): UseRealtimeResultsReturn {
  const [resultados, setResultados] = useState<ResultadoEvento | null>(
    initialResultados ?? null,
  );
  const [loading, setLoading] = useState<boolean>(enabled && !initialResultados);
  const [error, setError] = useState<string | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const data = await votingService.getResultadosPublicos(slug);
      setResultados(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron actualizar los resultados en tiempo real.',
      );
    } finally {
      setLoading(false);
    }
  }, [enabled, slug]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    void refresh();

    if (!eventoId) return;

    const unsubscribe = votingService.subscribeToEventUpdates(eventoId, () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void refresh();
      }, 350);
    });

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      unsubscribe();
    };
  }, [enabled, eventoId, refresh]);

  return {
    resultados,
    loading,
    error,
    refresh,
  };
}

/**
 * Hook headless para validar la sesión del votante (`?k=`), limpiar la URL
 * con `history.replaceState` y manejar ingreso manual de código de 6 caracteres.
 */

import { useCallback, useEffect, useState } from 'react';
import { votingService } from '../services/votingService';
import type {
  EstadoCodigoVotante,
  ValidacionCodigoResponse,
  VotanteSesion,
} from '../types';
import { readAccessCodeFromUrl, scrubAccessCodeFromUrl } from '../utils/url';

export type VotingSessionStatus =
  | 'idle'
  | 'validating'
  | 'valid'
  | 'invalid'
  | 'already_voted'
  | 'no_code';

export interface UseVotingSessionReturn {
  status: VotingSessionStatus;
  code: string | null;
  voter: VotanteSesion | null;
  estadoCodigo: EstadoCodigoVotante | null;
  validation: ValidacionCodigoResponse | null;
  errorMessage: string | null;
  validateCode: (rawCode: string) => Promise<boolean>;
  markAsVoted: () => void;
}

export function useVotingSession(
  slug: string,
  initialCode?: string | null,
): UseVotingSessionReturn {
  const storageKey = `vl_code_${slug}`;

  const [status, setStatus] = useState<VotingSessionStatus>('idle');
  const [code, setCode] = useState<string | null>(null);
  const [validation, setValidation] = useState<ValidacionCodigoResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const validateCode = useCallback(
    async (rawCode: string): Promise<boolean> => {
      const cleanCode = rawCode.trim().toUpperCase();
      if (!cleanCode) {
        setStatus('no_code');
        setErrorMessage('Ingresa tu código personal de 6 caracteres.');
        return false;
      }

      setStatus('validating');
      setErrorMessage(null);

      try {
        const res = await votingService.validarCodigo(slug, cleanCode);
        setValidation(res);
        setCode(cleanCode);

        if (res.valido && res.codigo_estado === 'OK') {
          setStatus('valid');
          try {
            window.sessionStorage.setItem(storageKey, cleanCode);
          } catch {
            // Ignorar si sessionStorage está restringido
          }
          return true;
        }

        if (res.codigo_estado === 'YA_VOTO') {
          setStatus('already_voted');
          try {
            window.sessionStorage.removeItem(storageKey);
          } catch {
            // noop
          }
        } else {
          setStatus('invalid');
        }

        setErrorMessage(res.mensaje);
        return false;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No se pudo validar tu código en este momento.';
        setStatus('invalid');
        setErrorMessage(message);
        return false;
      }
    },
    [slug, storageKey],
  );

  useEffect(() => {
    const urlCode = readAccessCodeFromUrl();
    if (urlCode) {
      scrubAccessCodeFromUrl();
    }

    let storedCode: string | null = null;
    try {
      storedCode = window.sessionStorage.getItem(storageKey);
    } catch {
      storedCode = null;
    }

    const candidate = urlCode || initialCode?.trim().toUpperCase() || storedCode;
    if (candidate) {
      void validateCode(candidate);
    } else {
      setStatus('no_code');
    }
  }, [initialCode, storageKey, validateCode]);

  const markAsVoted = useCallback(() => {
    setStatus('already_voted');
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {
      // noop
    }
  }, [storageKey]);

  return {
    status,
    code,
    voter: validation?.miembro ?? null,
    estadoCodigo: validation?.codigo_estado ?? null,
    validation,
    errorMessage,
    validateCode,
    markAsVoted,
  };
}

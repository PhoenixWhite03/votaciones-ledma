/**
 * Pestaña 05: Configuración general del evento y Zona de Peligro
 * (Reiniciar Urna y Eliminar Evento Completo con confirmación explícita de slug).
 */

import { useEffect, useMemo, useState, type SubmitEvent } from 'react';
import { AlertTriangle, RotateCcw, Save, Trash2, X } from 'lucide-react';
import type {
  CategoriaConOpciones,
  Evento,
  MiembroEvento,
  ResultadoEvento,
} from '@core/types';
import { adminApiClient } from '@core/services/adminApiClient';

export interface SettingsTabProps {
  evento: Evento;
  miembros: MiembroEvento[];
  categorias: CategoriaConOpciones[];
  resultados: ResultadoEvento | null;
  onRefresh: () => Promise<void>;
  onDeleted: () => Promise<void>;
}

type DangerModal = 'reset' | 'delete' | null;

export function SettingsTab({
  evento,
  miembros,
  categorias,
  resultados,
  onRefresh,
  onDeleted,
}: SettingsTabProps) {
  const [titulo, setTitulo] = useState(evento.titulo);
  const [descripcion, setDescripcion] = useState(evento.descripcion ?? '');
  const [savingMeta, setSavingMeta] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Zona de peligro
  const [modal, setModal] = useState<DangerModal>(null);
  const [confirmSlug, setConfirmSlug] = useState('');
  const [ocultarResultados, setOcultarResultados] = useState(true);
  const [reiniciarWhatsapp, setReiniciarWhatsapp] = useState(false);
  const [dangerBusy, setDangerBusy] = useState(false);
  const [dangerError, setDangerError] = useState<string | null>(null);

  useEffect(() => {
    setTitulo(evento.titulo);
    setDescripcion(evento.descripcion ?? '');
  }, [evento.id, evento.titulo, evento.descripcion]);

  const impact = useMemo(() => {
    const totalVotos = (resultados?.categorias ?? []).reduce(
      (sum, c) => sum + c.total_votos,
      0,
    );
    const totalVotaron = miembros.filter((m) => m.ha_votado).length;
    const urls = new Set<string>();
    for (const m of miembros) {
      if (m.foto_url) urls.add(m.foto_url);
      for (const f of m.galeria_fotos ?? []) if (f?.url) urls.add(f.url);
    }
    for (const cat of categorias) {
      for (const op of cat.opciones) {
        if (op.foto_url) urls.add(op.foto_url);
        for (const f of op.galeria_fotos ?? []) if (f?.url) urls.add(f.url);
      }
    }
    return {
      totalVotos,
      totalVotaron,
      totalMiembros: miembros.length,
      totalCategorias: categorias.length,
      totalFotos: urls.size,
    };
  }, [categorias, miembros, resultados]);

  const closeModal = () => {
    if (dangerBusy) return;
    setModal(null);
    setConfirmSlug('');
    setDangerError(null);
    setOcultarResultados(true);
    setReiniciarWhatsapp(false);
  };

  const handleSaveMeta = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!titulo.trim()) return;
    setSavingMeta(true);
    setError(null);
    setNotice(null);

    try {
      await adminApiClient.updateEvento(evento.id, {
        titulo: titulo.trim(),
        descripcion: descripcion.trim() || null,
      });
      setNotice('Datos del evento actualizados.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando cambios.');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleToggle = async (field: 'activo' | 'resultados_publicos') => {
    setError(null);
    setNotice(null);
    try {
      await adminApiClient.updateEvento(evento.id, { [field]: !evento[field] });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando estado.');
    }
  };

  const handleConfirmReset = async () => {
    if (confirmSlug.trim() !== evento.slug) return;
    setDangerBusy(true);
    setDangerError(null);
    try {
      const res = await adminApiClient.resetEventoUrna(evento.id, confirmSlug.trim(), {
        ocultar_resultados: ocultarResultados,
        reiniciar_whatsapp: reiniciarWhatsapp,
      });
      closeModal();
      setNotice(
        `Urna reiniciada: ${res.votos_eliminados} votos eliminados y ${res.miembros_reiniciados} miembros restablecidos (${res.modo.toUpperCase()}).`,
      );
      await onRefresh();
    } catch (err) {
      setDangerError(err instanceof Error ? err.message : 'Error reiniciando la urna.');
    } finally {
      setDangerBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (confirmSlug.trim() !== evento.slug) return;
    setDangerBusy(true);
    setDangerError(null);
    try {
      await adminApiClient.deleteEvento(evento.id, confirmSlug.trim());
      setModal(null);
      await onDeleted();
    } catch (err) {
      setDangerError(err instanceof Error ? err.message : 'Error eliminando el evento.');
      setDangerBusy(false);
    }
  };

  const slugMatches = confirmSlug.trim() === evento.slug;

  return (
    <div className="space-y-8 max-w-4xl">
      {notice && (
        <div className="p-4 border border-[var(--accent)] bg-[var(--accent)]/10 font-mono-tech text-xs text-[var(--accent)]">
          {notice}
        </div>
      )}

      {error && (
        <div className="p-4 border border-[var(--accent-alt)] bg-[var(--accent-alt)]/10 font-mono-tech text-xs text-[var(--accent-alt)]">
          {error}
        </div>
      )}

      {/* Bloque 1: Datos generales del evento */}
      <form
        onSubmit={(e) => void handleSaveMeta(e)}
        className="hairline-strong bg-[var(--bg-surface)] p-5 md:p-6 space-y-5"
      >
        <div>
          <p className="font-mono-tech text-[10px] text-[var(--accent)]">
            CONFIGURACIÓN GENERAL // /{evento.slug}
          </p>
          <h2 className="font-display text-3xl leading-none mt-1">
            DATOS DEL EVENTO
          </h2>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="ev-titulo"
              className="block font-mono-tech text-[10px] text-[var(--text-muted)]"
            >
              TÍTULO PÚBLICO
            </label>
            <input
              id="ev-titulo"
              type="text"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              required
              className="w-full bg-[var(--bg-primary)] hairline-strong px-4 py-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ev-desc"
              className="block font-mono-tech text-[10px] text-[var(--text-muted)]"
            >
              DESCRIPCIÓN (PORTADA Y VISTA PREVIA WHATSAPP)
            </label>
            <textarea
              id="ev-desc"
              rows={3}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              className="w-full bg-[var(--bg-primary)] hairline-strong p-3.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleToggle('activo')}
              className={`px-4 py-3 font-mono-tech text-[11px] font-bold transition-colors ${
                evento.activo
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'hairline-strong text-[var(--text-muted)]'
              }`}
            >
              VOTACIÓN: {evento.activo ? 'ACTIVA' : 'CERRADA'}
            </button>
            <button
              type="button"
              onClick={() => void handleToggle('resultados_publicos')}
              className={`px-4 py-3 font-mono-tech text-[11px] font-bold transition-colors ${
                evento.resultados_publicos
                  ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]'
                  : 'hairline-strong text-[var(--text-muted)]'
              }`}
            >
              RESULTADOS PÚBLICOS: {evento.resultados_publicos ? 'SÍ' : 'NO'}
            </button>
          </div>
        </div>

        <div className="flex justify-end pt-2 hairline-t">
          <button
            type="submit"
            disabled={savingMeta || !titulo.trim()}
            className="inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] px-6 py-3 font-mono-tech text-xs font-bold hover:opacity-90 disabled:opacity-45"
          >
            <Save className="size-4" />
            {savingMeta ? 'GUARDANDO...' : 'GUARDAR CAMBIOS'}
          </button>
        </div>
      </form>

      {/* Bloque 2: Zona de Peligro */}
      <section className="border-2 border-[var(--accent-alt)] bg-[var(--bg-surface)]">
        <div className="px-5 py-4 md:px-6 hairline-b border-[var(--accent-alt)]/40 bg-[var(--accent-alt)]/10 flex items-center gap-3">
          <AlertTriangle className="size-5 text-[var(--accent-alt)] shrink-0" />
          <div>
            <p className="font-mono-tech text-[10px] text-[var(--accent-alt)] font-bold">
              ACCIONES IRREVERSIBLES
            </p>
            <h2 className="font-display text-3xl leading-none mt-0.5">
              ZONA DE PELIGRO
            </h2>
          </div>
        </div>

        <div className="divide-y divide-[var(--border-rigid)]">
          {/* Acción 1: Reiniciar Urna */}
          <div className="p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-2xl leading-none">
                REINICIAR URNA (BORRAR VOTOS DE PRUEBA)
              </h3>
              <p className="text-sm text-[var(--text-muted)] max-w-xl">
                Elimina todos los registros de votos ({impact.totalVotos}) y restablece{' '}
                `ha_votado = false` en los miembros ({impact.totalVotaron} votaron),
                conservando intactos el censo, las fotos y los cargos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModal('reset')}
              className="inline-flex items-center justify-center gap-2 border border-[var(--accent-alt)] text-[var(--accent-alt)] px-5 py-3 font-mono-tech text-xs font-bold hover:bg-[var(--accent-alt)] hover:text-white transition-colors shrink-0"
            >
              <RotateCcw className="size-4" />
              REINICIAR URNA
            </button>
          </div>

          {/* Acción 2: Eliminar Evento Completo */}
          <div className="p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-2xl leading-none text-[var(--accent-alt)]">
                ELIMINAR EVENTO COMPLETO
              </h3>
              <p className="text-sm text-[var(--text-muted)] max-w-xl">
                Borra permanentemente el evento, sus {impact.totalCategorias} categorías,{' '}
                {impact.totalMiembros} miembros, {impact.totalVotos} votos y limpia las{' '}
                {impact.totalFotos} fotos asociadas en Storage (salvo las compartidas con otros eventos).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModal('delete')}
              className="inline-flex items-center justify-center gap-2 bg-[var(--accent-alt)] text-white px-5 py-3 font-mono-tech text-xs font-bold hover:opacity-90 transition-opacity shrink-0"
            >
              <Trash2 className="size-4" />
              ELIMINAR EVENTO
            </button>
          </div>
        </div>
      </section>

      {/* Modal de confirmación explícita con slug */}
      {modal && (
        <div
          className="fixed inset-0 z-50 bg-black/82 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-[var(--bg-primary)] border-2 border-[var(--accent-alt)] overflow-hidden">
            <div className="px-5 py-4 hairline-b bg-[var(--accent-alt)]/12 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[var(--accent-alt)]">
                <AlertTriangle className="size-5 shrink-0" />
                <h3 className="font-display text-2xl leading-none">
                  {modal === 'reset' ? 'CONFIRMAR REINICIO DE URNA' : 'ELIMINAR EVENTO'}
                </h3>
              </div>
              <button
                type="button"
                disabled={dangerBusy}
                onClick={closeModal}
                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 hairline-all bg-[var(--bg-surface)] text-xs text-[var(--text-muted)] space-y-1.5">
                {modal === 'reset' ? (
                  <>
                    <p>
                      Se eliminarán{' '}
                      <strong className="text-[var(--text-primary)]">
                        {impact.totalVotos} votos
                      </strong>{' '}
                      y se reiniciará el estado `ha_votado` de{' '}
                      <strong className="text-[var(--text-primary)]">
                        {impact.totalMiembros} miembros
                      </strong>
                      .
                    </p>
                    <p>
                      El censo, las fotos, los códigos y los cargos permanecerán intactos.
                    </p>
                  </>
                ) : (
                  <p>
                    Se borrarán permanentemente{' '}
                    <strong className="text-[var(--text-primary)]">
                      {evento.titulo}
                    </strong>
                    , {impact.totalCategorias} categorías, {impact.totalMiembros} miembros,{' '}
                    {impact.totalVotos} votos y hasta {impact.totalFotos} archivos en Storage.
                  </p>
                )}
                {impact.totalVotos > 0 && (
                  <p className="text-[var(--accent)]">
                    Sugerencia: exporta el CSV en la pestaña Quórum si deseas conservar un respaldo.
                  </p>
                )}
              </div>

              {modal === 'reset' && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 text-xs text-[var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ocultarResultados}
                      onChange={(e) => setOcultarResultados(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    Ocultar resultados públicos (`resultados_publicos = false`)
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-[var(--text-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reiniciarWhatsapp}
                      onChange={(e) => setReiniciarWhatsapp(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    Reiniciar también la marca de WhatsApp enviado (`whatsapp_enviado = false`)
                  </label>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <label
                  htmlFor="confirm-slug-input"
                  className="block font-mono-tech text-[10px] text-[var(--text-muted)]"
                >
                  ESCRIBE <strong className="text-[var(--text-primary)]">{evento.slug}</strong>{' '}
                  PARA CONFIRMAR
                </label>
                <input
                  id="confirm-slug-input"
                  type="text"
                  value={confirmSlug}
                  onChange={(e) => setConfirmSlug(e.target.value)}
                  placeholder={evento.slug}
                  autoFocus
                  autoComplete="off"
                  className="w-full bg-[var(--bg-surface)] hairline-strong px-4 py-3 font-mono text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-alt)]"
                />
              </div>

              {dangerError && (
                <div className="p-3 border border-[var(--accent-alt)] bg-[var(--accent-alt)]/10 font-mono-tech text-xs text-[var(--accent-alt)]">
                  {dangerError}
                </div>
              )}
            </div>

            <div className="px-5 py-4 hairline-t bg-[var(--bg-surface)] flex justify-end gap-2">
              <button
                type="button"
                disabled={dangerBusy}
                onClick={closeModal}
                className="px-4 py-2.5 hairline-strong font-mono-tech text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                CANCELAR
              </button>
              <button
                type="button"
                disabled={dangerBusy || !slugMatches}
                onClick={() =>
                  void (modal === 'reset' ? handleConfirmReset() : handleConfirmDelete())
                }
                className="px-5 py-2.5 bg-[var(--accent-alt)] text-white font-mono-tech text-[11px] font-bold hover:opacity-90 disabled:opacity-35 disabled:cursor-not-allowed"
              >
                {dangerBusy
                  ? 'EJECUTANDO...'
                  : modal === 'reset'
                    ? 'SÍ, REINICIAR URNA'
                    : 'SÍ, ELIMINAR DEFINITIVAMENTE'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

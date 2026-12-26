/**
 * Pestaña 01: Censo de miembros, importación masiva, switches rápidos,
 * gestor visual de `galeria_fotos` y enlaces directos `https://wa.me...`.
 */

import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Image,
  MessageCircle,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Evento, FotoGaleriaItem, MiembroEvento } from '@core/types';
import { adminApiClient } from '@core/services/adminApiClient';
import {
  downloadCsvFile,
  exportCensusToCsv,
  parseBulkMembers,
} from '@core/utils/csv';
import { getMonogram, getPrincipalPhoto } from '@core/utils/photos';
import { buildVotingLink, buildWhatsAppUrl } from '@core/utils/whatsapp';
import { PhotoGalleryManager } from './PhotoGalleryManager';

export interface CensusTabProps {
  evento: Evento;
  eventos: Evento[];
  miembros: MiembroEvento[];
  siteUrl: string;
  onRefresh: () => Promise<void>;
}

export function CensusTab({
  evento,
  eventos,
  miembros,
  siteUrl,
  onRefresh,
}: CensusTabProps) {
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [bulkText, setBulkText] = useState('');
  const [importing, setImporting] = useState(false);
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [photoTarget, setPhotoTarget] = useState<MiembroEvento | null>(null);

  // Reutilizar censo de otro evento
  const otherEvents = useMemo(
    () => eventos.filter((e) => e.id !== evento.id),
    [eventos, evento.id],
  );
  const [sourceEventId, setSourceEventId] = useState<string>(
    () => otherEvents[0]?.id ?? '',
  );
  const [includePhotosOnCopy, setIncludePhotosOnCopy] = useState(true);
  const [copyingCensus, setCopyingCensus] = useState(false);

  const previewRows = useMemo(() => parseBulkMembers(bulkText), [bulkText]);

  const filteredMiembros = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return miembros;
    return miembros.filter(
      (m) =>
        m.nombre.toLowerCase().includes(q) ||
        m.codigo.toLowerCase().includes(q) ||
        (m.telefono?.includes(q) ?? false),
    );
  }, [miembros, search]);

  const handleImport = async () => {
    if (previewRows.length === 0) return;
    setImporting(true);
    setError(null);
    setNotice(null);

    try {
      const inserted = await adminApiClient.importMiembros(evento.id, previewRows);
      setBulkText('');
      setNotice(`Se importaron ${inserted.length} miembros al censo.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error importando miembros.');
    } finally {
      setImporting(false);
    }
  };

  const handleCsvFileSelected = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setBulkText(content);
      setError(null);
    } catch {
      setError('No se pudo leer el archivo CSV.');
    } finally {
      if (csvInputRef.current) csvInputRef.current.value = '';
    }
  };

  const handleExportCensus = () => {
    if (miembros.length === 0) return;
    const csv = exportCensusToCsv(miembros);
    downloadCsvFile(`censo-${evento.slug}.csv`, csv);
  };

  const handleCopyFromEvent = async () => {
    const chosenId = sourceEventId || otherEvents[0]?.id;
    if (!chosenId) return;
    setCopyingCensus(true);
    setError(null);
    setNotice(null);

    try {
      const res = await adminApiClient.copyCensusFromEvent(
        chosenId,
        evento.id,
        includePhotosOnCopy,
      );
      setNotice(
        `Censo reutilizado: ${res.importados} importados${
          res.omitidos_duplicados > 0
            ? `, ${res.omitidos_duplicados} duplicados omitidos`
            : ''
        }.`,
      );
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error copiando el censo del otro evento.',
      );
    } finally {
      setCopyingCensus(false);
    }
  };

  const handleToggle = async (
    miembro: MiembroEvento,
    field: 'puede_votar' | 'es_elegible' | 'whatsapp_enviado',
  ) => {
    setBusyId(miembro.id);
    setError(null);
    try {
      await adminApiClient.updateMiembro(miembro.id, {
        [field]: !miembro[field],
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando miembro.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyLink = async (miembro: MiembroEvento) => {
    const link = buildVotingLink(siteUrl, evento.slug, miembro.codigo);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(miembro.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      window.prompt('Copia el enlace personal:', link);
    }
  };

  const handleWhatsAppClick = async (miembro: MiembroEvento) => {
    if (!miembro.whatsapp_enviado) {
      try {
        await adminApiClient.updateMiembro(miembro.id, { whatsapp_enviado: true });
        await onRefresh();
      } catch {
        // El enlace ya se abre igualmente
      }
    }
  };

  const handleDelete = async (miembro: MiembroEvento) => {
    if (!window.confirm(`¿Eliminar a ${miembro.nombre} del censo?`)) return;
    setBusyId(miembro.id);
    setError(null);
    try {
      await adminApiClient.deleteMiembro(miembro.id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando miembro.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePhotos = async (
    miembroId: string,
    photos: FotoGaleriaItem[],
    principalUrl: string | null,
  ) => {
    await adminApiClient.updateMiembro(miembroId, {
      galeria_fotos: photos,
      foto_url: principalUrl,
    });
    await onRefresh();
  };

  return (
    <div className="space-y-8">
      {/* Importación masiva */}
      <div className="hairline-all bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono-tech text-[10px] text-[var(--accent)]">
              IMPORTACIÓN MASIVA // CSV O LISTA
            </p>
            <h2 className="font-display text-2xl leading-none mt-1">
              AGREGAR MIEMBROS AL CENSO
            </h2>
          </div>
          <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
            DETECTADOS: <strong className="text-[var(--accent)]">{previewRows.length}</strong>
          </span>
        </div>

        <textarea
          rows={4}
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          placeholder={'Camila Mendoza, 573001110001\nMateo Ríos, 573001110002'}
          className="w-full bg-[var(--bg-primary)] hairline-strong p-3.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              onChange={(e) => void handleCsvFileSelected(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 hairline-strong px-3.5 py-2.5 font-mono-tech text-[10px] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Upload className="size-3.5" />
              CARGAR CSV
            </button>
            <button
              type="button"
              disabled={miembros.length === 0}
              onClick={handleExportCensus}
              className="inline-flex items-center gap-1.5 hairline-strong px-3.5 py-2.5 font-mono-tech text-[10px] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-40"
            >
              <Download className="size-3.5" />
              EXPORTAR CENSO CSV
            </button>
            <span className="text-xs text-[var(--text-muted)]">
              Formato: `Nombre, Telefono` (+ opcional `PuedeVotar, EsElegible`).
            </span>
          </div>
          <button
            type="button"
            disabled={importing || previewRows.length === 0}
            onClick={() => void handleImport()}
            className="inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] px-5 py-3 font-mono-tech text-xs font-bold hover:opacity-90 disabled:opacity-40"
          >
            <UserPlus className="size-4" />
            {importing ? 'IMPORTANDO...' : `IMPORTAR (${previewRows.length})`}
          </button>
        </div>
      </div>

      {/* Reutilizar censo de otro evento */}
      {otherEvents.length > 0 && (
        <div className="hairline-all bg-[var(--bg-surface)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono-tech text-[10px] text-[var(--accent)]">
              <Users className="size-3.5" />
              REUTILIZAR CENSO ENTRE EVENTOS
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Copia los miembros de otro evento omitiendo duplicados y generando nuevos
              códigos únicos de 6 caracteres.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={sourceEventId || otherEvents[0]?.id || ''}
              onChange={(e) => setSourceEventId(e.target.value)}
              className="bg-[var(--bg-primary)] hairline-strong px-3 py-2.5 font-mono-tech text-[11px] text-[var(--text-primary)]"
            >
              {otherEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.titulo} ({ev.slug})
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={includePhotosOnCopy}
                onChange={(e) => setIncludePhotosOnCopy(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Incluir fotos y bio
            </label>

            <button
              type="button"
              disabled={copyingCensus}
              onClick={() => void handleCopyFromEvent()}
              className="inline-flex items-center gap-2 hairline-strong border-[var(--accent)] text-[var(--accent)] px-4 py-2.5 font-mono-tech text-[11px] font-bold hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] transition-colors disabled:opacity-45"
            >
              {copyingCensus ? 'COPIANDO...' : 'COPIAR MIEMBROS'}
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="p-3 border border-[var(--accent)] bg-[var(--accent)]/10 font-mono-tech text-xs text-[var(--accent)]">
          {notice}
        </div>
      )}

      {error && (
        <div className="p-3 border border-[var(--accent-alt)] bg-[var(--accent-alt)]/10 font-mono-tech text-xs text-[var(--accent-alt)]">
          {error}
        </div>
      )}

      {/* Buscador y listado */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por nombre, código o teléfono..."
            className="sm:max-w-sm w-full bg-[var(--bg-surface)] hairline-strong px-4 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
          />
          <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
            {filteredMiembros.length} DE {miembros.length} REGISTROS
          </span>
        </div>

        <div className="border-t border-l border-[var(--border-rigid)] overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[var(--bg-surface)] font-mono-tech text-[10px] text-[var(--text-muted)]">
                <th className="p-3 hairline-r hairline-b">MIEMBRO</th>
                <th className="p-3 hairline-r hairline-b">CÓDIGO</th>
                <th className="p-3 hairline-r hairline-b">PUEDE VOTAR</th>
                <th className="p-3 hairline-r hairline-b">ES ELEGIBLE</th>
                <th className="p-3 hairline-r hairline-b">ESTADO</th>
                <th className="p-3 hairline-r hairline-b text-right">ACCIONES</th>
              </tr>
            </thead>
            <tbody>
              {filteredMiembros.map((m) => {
                const thumbUrl = getPrincipalPhoto(m.galeria_fotos, m.foto_url);
                const photoCount = m.galeria_fotos?.length ?? 0;
                const waUrl = buildWhatsAppUrl({
                  telefono: m.telefono,
                  nombre: m.nombre,
                  eventoTitulo: evento.titulo,
                  slug: evento.slug,
                  codigo: m.codigo,
                  baseUrl: siteUrl,
                });

                return (
                  <tr
                    key={m.id}
                    className={`bg-[var(--bg-primary)] hover:bg-[var(--bg-surface)] transition-colors ${
                      busyId === m.id ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="p-3 hairline-r hairline-b">
                      <div className="flex items-center gap-3">
                        <div className="size-10 hairline-all overflow-hidden bg-[var(--bg-elevated)] shrink-0 flex items-center justify-center">
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={m.nombre}
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <span className="font-display text-sm">{getMonogram(m.nombre)}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-sm text-[var(--text-primary)] truncate">
                            {m.nombre}
                          </p>
                          <p className="font-mono text-[11px] text-[var(--text-muted)]">
                            {m.telefono || 'Sin teléfono'}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="p-3 hairline-r hairline-b">
                      <span className="font-mono-tech text-xs font-bold text-[var(--accent)]">
                        {m.codigo}
                      </span>
                    </td>

                    <td className="p-3 hairline-r hairline-b">
                      <button
                        type="button"
                        onClick={() => void handleToggle(m, 'puede_votar')}
                        className={`px-2.5 py-1 font-mono-tech text-[10px] font-bold transition-colors ${
                          m.puede_votar
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'hairline-all text-[var(--text-muted)]'
                        }`}
                      >
                        {m.puede_votar ? 'SÍ' : 'NO'}
                      </button>
                    </td>

                    <td className="p-3 hairline-r hairline-b">
                      <button
                        type="button"
                        onClick={() => void handleToggle(m, 'es_elegible')}
                        className={`px-2.5 py-1 font-mono-tech text-[10px] font-bold transition-colors ${
                          m.es_elegible
                            ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]'
                            : 'hairline-all text-[var(--text-muted)]'
                        }`}
                      >
                        {m.es_elegible ? 'SÍ' : 'NO'}
                      </button>
                    </td>

                    <td className="p-3 hairline-r hairline-b">
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={`px-2 py-0.5 font-mono-tech text-[9px] font-bold ${
                            m.ha_votado
                              ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                              : 'hairline-all text-[var(--text-muted)]'
                          }`}
                        >
                          {m.ha_votado ? 'YA VOTÓ' : 'PENDIENTE'}
                        </span>
                        {m.whatsapp_enviado && (
                          <span className="px-2 py-0.5 font-mono-tech text-[9px] border border-[var(--accent)] text-[var(--accent)]">
                            WA OK
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="p-3 hairline-r hairline-b">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPhotoTarget(m)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 hairline-strong font-mono-tech text-[10px] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                          title="Gestionar fotos"
                        >
                          <Image className="size-3" />
                          {photoCount}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleCopyLink(m)}
                          className="p-1.5 hairline-strong text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]"
                          title="Copiar enlace personal"
                        >
                          {copiedId === m.id ? (
                            <Check className="size-3.5 text-[var(--accent)]" />
                          ) : (
                            <Copy className="size-3.5" />
                          )}
                        </button>

                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => void handleWhatsAppClick(m)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-mono-tech text-[10px] font-bold ${
                            m.whatsapp_enviado
                              ? 'hairline-strong text-[var(--accent)]'
                              : 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          }`}
                          title="Enviar pase por WhatsApp"
                        >
                          <MessageCircle className="size-3" />
                          WA
                        </a>

                        <button
                          type="button"
                          onClick={() => void handleDelete(m)}
                          className="p-1.5 hairline-all text-[var(--text-muted)] hover:text-[var(--accent-alt)] hover:border-[var(--accent-alt)]"
                          title="Eliminar miembro"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredMiembros.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="p-8 hairline-r hairline-b text-center font-mono-tech text-xs text-[var(--text-muted)]"
                  >
                    NO HAY MIEMBROS EN EL CENSO PARA MOSTRAR.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {photoTarget && (
        <PhotoGalleryManager
          title={photoTarget.nombre}
          folder={`miembros/${photoTarget.id}`}
          initialPhotos={photoTarget.galeria_fotos ?? []}
          onSave={(photos, principalUrl) =>
            handleSavePhotos(photoTarget.id, photos, principalUrl)
          }
          onClose={() => setPhotoTarget(null)}
        />
      )}
    </div>
  );
}

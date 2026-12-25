/**
 * Pestaña 02: Gestión de cargos oficiales, encuestas consultivas,
 * candidatos vinculados a miembros con `es_elegible = true`, perfiles extendidos
 * y gestor visual de `galeria_fotos` por candidato.
 */

import { useState, type SubmitEvent } from 'react';
import { Image, Plus, Save, Trash2, UserPlus } from 'lucide-react';
import type {
  CategoriaConOpciones,
  Evento,
  FotoGaleriaItem,
  MiembroEvento,
  ModoVotacion,
  Opcion,
} from '@core/types';
import { adminApiClient } from '@core/services/adminApiClient';
import { getPrincipalPhoto } from '@core/utils/photos';
import { PhotoGalleryManager } from './PhotoGalleryManager';

export interface CategoriesTabProps {
  evento: Evento;
  miembros: MiembroEvento[];
  categorias: CategoriaConOpciones[];
  onRefresh: () => Promise<void>;
}

export function CategoriesTab({
  evento,
  miembros,
  categorias,
  onRefresh,
}: CategoriesTabProps) {
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Nueva categoría
  const [newModo, setNewModo] = useState<ModoVotacion>('oficial');
  const [newTitulo, setNewTitulo] = useState('');
  const [newEtiqueta, setNewEtiqueta] = useState('ELECCIÓN OFICIAL');
  const [newDesc, setNewDesc] = useState('');
  const [newFunciones, setNewFunciones] = useState('');
  const [newBlanco, setNewBlanco] = useState(true);

  // Edición de categoría inline
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catFuncionesDraft, setCatFuncionesDraft] = useState('');
  const [catDescDraft, setCatDescDraft] = useState('');

  // Nuevo candidato
  const [addingCatId, setAddingCatId] = useState<string | null>(null);
  const [selectedMiembroId, setSelectedMiembroId] = useState('');
  const [candNombre, setCandNombre] = useState('');
  const [candDetalle, setCandDetalle] = useState('');
  const [candBio, setCandBio] = useState('');
  const [candPropuestas, setCandPropuestas] = useState('');

  // Edición de candidato
  const [editingOp, setEditingOp] = useState<Opcion | null>(null);
  const [opDetalle, setOpDetalle] = useState('');
  const [opBio, setOpBio] = useState('');
  const [opPropuestas, setOpPropuestas] = useState('');

  // Gestor de galería de candidato
  const [photoOption, setPhotoOption] = useState<Opcion | null>(null);

  const elegibles = miembros.filter((m) => m.es_elegible);

  const handleCreateCategoria = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newTitulo.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await adminApiClient.createCategoria({
        evento_id: evento.id,
        orden: categorias.length + 1,
        modo_votacion: newModo,
        etiqueta_tipo:
          newEtiqueta.trim() ||
          (newModo === 'oficial' ? 'ELECCIÓN OFICIAL' : 'ENCUESTA CONSULTIVA'),
        titulo: newTitulo,
        descripcion: newDesc || null,
        funciones_detalladas: newFunciones || null,
        permite_voto_blanco: newBlanco,
      });
      setNewTitulo('');
      setNewDesc('');
      setNewFunciones('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando categoría.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCategoriaEdit = async (categoriaId: string) => {
    setSaving(true);
    setError(null);
    try {
      await adminApiClient.updateCategoria(categoriaId, {
        descripcion: catDescDraft || null,
        funciones_detalladas: catFuncionesDraft || null,
      });
      setEditingCatId(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando categoría.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBlanco = async (cat: CategoriaConOpciones) => {
    setSaving(true);
    setError(null);
    try {
      await adminApiClient.updateCategoria(cat.id, {
        permite_voto_blanco: !cat.permite_voto_blanco,
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando voto en blanco.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategoria = async (cat: CategoriaConOpciones) => {
    if (!window.confirm(`¿Eliminar "${cat.titulo}" y sus opciones/votos?`)) return;
    setSaving(true);
    setError(null);
    try {
      await adminApiClient.deleteCategoria(cat.id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando categoría.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCandidate = async (cat: CategoriaConOpciones) => {
    if (!selectedMiembroId && !candNombre.trim()) return;
    setSaving(true);
    setError(null);

    try {
      const miembro = elegibles.find((m) => m.id === selectedMiembroId);
      const nonBlankCount = cat.opciones.filter((o) => !o.es_voto_blanco).length;

      await adminApiClient.createOpcion({
        categoria_id: cat.id,
        miembro_id: miembro?.id ?? null,
        nombre: candNombre.trim() || miembro?.nombre || '',
        detalle: candDetalle.trim() || null,
        bio_extendida: candBio.trim() || miembro?.bio_base || null,
        propuestas: candPropuestas
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean),
        galeria_fotos: miembro?.galeria_fotos ?? [],
        es_voto_blanco: false,
        orden: nonBlankCount + 1,
      });

      setAddingCatId(null);
      setSelectedMiembroId('');
      setCandNombre('');
      setCandDetalle('');
      setCandBio('');
      setCandPropuestas('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error agregando candidato.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOptionEdit = async () => {
    if (!editingOp) return;
    setSaving(true);
    setError(null);
    try {
      await adminApiClient.updateOpcion(editingOp.id, {
        detalle: opDetalle.trim() || null,
        bio_extendida: opBio.trim() || null,
        propuestas: opPropuestas
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean),
      });
      setEditingOp(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando candidato.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOption = async (op: Opcion) => {
    if (!window.confirm(`¿Eliminar la opción "${op.nombre}"?`)) return;
    setSaving(true);
    setError(null);
    try {
      await adminApiClient.deleteOpcion(op.id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando opción.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOptionPhotos = async (
    opId: string,
    photos: FotoGaleriaItem[],
    principalUrl: string | null,
  ) => {
    await adminApiClient.updateOpcion(opId, {
      galeria_fotos: photos,
      foto_url: principalUrl,
    });
    await onRefresh();
  };

  return (
    <div className="space-y-8">
      {/* Crear nueva categoría */}
      <form
        onSubmit={(e) => void handleCreateCategoria(e)}
        className="hairline-all bg-[var(--bg-surface)] p-5 space-y-4"
      >
        <p className="font-mono-tech text-[10px] text-[var(--accent)]">
          NUEVA CATEGORÍA O ENCUESTA
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <select
            value={newModo}
            onChange={(e) => {
              const mode = e.target.value as ModoVotacion;
              setNewModo(mode);
              setNewEtiqueta(
                mode === 'oficial' ? 'ELECCIÓN OFICIAL' : 'ENCUESTA CONSULTIVA',
              );
            }}
            className="bg-[var(--bg-primary)] hairline-strong px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
          >
            <option value="oficial">Oficial (Stage + Roster)</option>
            <option value="encuesta_nominacion">Encuesta Consultiva (Censo elegible)</option>
          </select>

          <input
            type="text"
            value={newTitulo}
            onChange={(e) => setNewTitulo(e.target.value)}
            placeholder="Título (ej. Secretario/a)"
            required
            className="bg-[var(--bg-primary)] hairline-strong px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
          />

          <input
            type="text"
            value={newEtiqueta}
            onChange={(e) => setNewEtiqueta(e.target.value)}
            placeholder="Etiqueta técnica"
            className="bg-[var(--bg-primary)] hairline-strong px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea
            rows={2}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Descripción breve (opcional)"
            className="bg-[var(--bg-primary)] hairline-strong p-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
          />
          <textarea
            rows={2}
            value={newFunciones}
            onChange={(e) => setNewFunciones(e.target.value)}
            placeholder="Funciones detalladas del cargo (opcional — activa Drawer y guía)"
            className="bg-[var(--bg-primary)] hairline-strong p-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 font-mono-tech text-[11px] text-[var(--text-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={newBlanco}
              onChange={(e) => setNewBlanco(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            PERMITIR VOTO EN BLANCO / SIN SUGERENCIA
          </label>

          <button
            type="submit"
            disabled={saving || !newTitulo.trim()}
            className="inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--accent-ink)] px-5 py-3 font-mono-tech text-xs font-bold hover:opacity-90 disabled:opacity-45"
          >
            <Plus className="size-4" />
            CREAR CATEGORÍA
          </button>
        </div>
      </form>

      {error && (
        <div className="p-3 border border-[var(--accent-alt)] bg-[var(--accent-alt)]/10 font-mono-tech text-xs text-[var(--accent-alt)]">
          {error}
        </div>
      )}

      {/* Listado de categorías */}
      <div className="space-y-6">
        {categorias.map((cat) => (
          <div key={cat.id} className="hairline-strong bg-[var(--bg-surface)]">
            <div className="p-5 hairline-b flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="font-mono-tech text-[10px] px-2 py-0.5 bg-[var(--accent)] text-[var(--accent-ink)] font-bold">
                    {cat.modo_votacion === 'oficial' ? 'OFICIAL' : 'CONSULTIVA'}
                  </span>
                  <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                    {cat.etiqueta_tipo}
                  </span>
                </div>
                <h3 className="font-display text-3xl leading-none">{cat.titulo}</h3>
                {cat.descripcion && (
                  <p className="mt-1.5 text-sm text-[var(--text-muted)]">{cat.descripcion}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleBlanco(cat)}
                  className={`px-3 py-2 font-mono-tech text-[10px] font-bold ${
                    cat.permite_voto_blanco
                      ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]'
                      : 'hairline-all text-[var(--text-muted)]'
                  }`}
                >
                  BLANCO: {cat.permite_voto_blanco ? 'SÍ' : 'NO'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (editingCatId === cat.id) {
                      setEditingCatId(null);
                    } else {
                      setEditingCatId(cat.id);
                      setCatDescDraft(cat.descripcion ?? '');
                      setCatFuncionesDraft(cat.funciones_detalladas ?? '');
                    }
                  }}
                  className="px-3 py-2 hairline-strong font-mono-tech text-[10px] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  EDITAR FUNCIONES
                </button>

                {cat.modo_votacion === 'oficial' && (
                  <button
                    type="button"
                    onClick={() =>
                      setAddingCatId(addingCatId === cat.id ? null : cat.id)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-[10px] font-bold"
                  >
                    <UserPlus className="size-3.5" />
                    CANDIDATO
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleDeleteCategoria(cat)}
                  className="p-2 hairline-all text-[var(--text-muted)] hover:text-[var(--accent-alt)] hover:border-[var(--accent-alt)]"
                  title="Eliminar categoría"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Editor de funciones */}
            {editingCatId === cat.id && (
              <div className="p-5 hairline-b bg-[var(--bg-primary)] space-y-3">
                <textarea
                  rows={2}
                  value={catDescDraft}
                  onChange={(e) => setCatDescDraft(e.target.value)}
                  placeholder="Descripción breve"
                  className="w-full bg-[var(--bg-surface)] hairline-strong p-3 text-sm"
                />
                <textarea
                  rows={4}
                  value={catFuncionesDraft}
                  onChange={(e) => setCatFuncionesDraft(e.target.value)}
                  placeholder="Funciones detalladas del cargo..."
                  className="w-full bg-[var(--bg-surface)] hairline-strong p-3 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCatId(null)}
                    className="px-4 py-2 hairline-strong font-mono-tech text-[10px]"
                  >
                    CANCELAR
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveCategoriaEdit(cat.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-[10px] font-bold"
                  >
                    <Save className="size-3.5" />
                    GUARDAR
                  </button>
                </div>
              </div>
            )}

            {/* Formulario agregar candidato */}
            {cat.modo_votacion === 'oficial' && addingCatId === cat.id && (
              <div className="p-5 hairline-b bg-[var(--bg-primary)] space-y-3">
                <p className="font-mono-tech text-[10px] text-[var(--accent)]">
                  POSTULAR CANDIDATO EN {cat.titulo.toUpperCase()}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <select
                    value={selectedMiembroId}
                    onChange={(e) => {
                      setSelectedMiembroId(e.target.value);
                      const m = elegibles.find((x) => x.id === e.target.value);
                      if (m) {
                        setCandNombre(m.nombre);
                        setCandBio(m.bio_base ?? '');
                      }
                    }}
                    className="bg-[var(--bg-surface)] hairline-strong px-3.5 py-2.5 text-sm"
                  >
                    <option value="">— Seleccionar desde elegibles (hereda fotos) —</option>
                    {elegibles.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={candNombre}
                    onChange={(e) => setCandNombre(e.target.value)}
                    placeholder="Nombre visible del candidato"
                    className="bg-[var(--bg-surface)] hairline-strong px-3.5 py-2.5 text-sm"
                  />
                </div>
                <input
                  type="text"
                  value={candDetalle}
                  onChange={(e) => setCandDetalle(e.target.value)}
                  placeholder="Resumen corto / lema de propuesta (opcional)"
                  className="w-full bg-[var(--bg-surface)] hairline-strong px-3.5 py-2.5 text-sm"
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <textarea
                    rows={3}
                    value={candBio}
                    onChange={(e) => setCandBio(e.target.value)}
                    placeholder="Biografía extendida (opcional)"
                    className="bg-[var(--bg-surface)] hairline-strong p-3 text-sm"
                  />
                  <textarea
                    rows={3}
                    value={candPropuestas}
                    onChange={(e) => setCandPropuestas(e.target.value)}
                    placeholder="Propuestas (una por línea, opcional)"
                    className="bg-[var(--bg-surface)] hairline-strong p-3 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddingCatId(null)}
                    className="px-4 py-2 hairline-strong font-mono-tech text-[10px]"
                  >
                    CANCELAR
                  </button>
                  <button
                    type="button"
                    disabled={saving || (!selectedMiembroId && !candNombre.trim())}
                    onClick={() => void handleAddCandidate(cat)}
                    className="px-5 py-2 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-[10px] font-bold disabled:opacity-45"
                  >
                    AGREGAR CANDIDATO
                  </button>
                </div>
              </div>
            )}

            {/* Lista de candidatos */}
            {cat.modo_votacion === 'oficial' ? (
              <div className="divide-y divide-[var(--border-rigid)]">
                {cat.opciones.map((op) => {
                  const thumb = getPrincipalPhoto(op.galeria_fotos, op.foto_url);
                  const countFotos = op.galeria_fotos?.length ?? 0;

                  return (
                    <div
                      key={op.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--bg-primary)]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {!op.es_voto_blanco && (
                          <div className="size-11 hairline-all overflow-hidden bg-[var(--bg-surface)] shrink-0">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={op.nombre}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : null}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-display text-xl leading-none truncate">
                            {op.nombre}
                          </p>
                          {op.detalle && (
                            <p className="text-xs text-[var(--text-muted)] mt-1 truncate">
                              {op.detalle}
                            </p>
                          )}
                        </div>
                      </div>

                      {!op.es_voto_blanco && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPhotoOption(op)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 hairline-strong font-mono-tech text-[10px] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                          >
                            <Image className="size-3.5" />
                            FOTOS ({countFotos})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOp(op);
                              setOpDetalle(op.detalle ?? '');
                              setOpBio(op.bio_extendida ?? '');
                              setOpPropuestas((op.propuestas ?? []).join('\n'));
                            }}
                            className="px-3 py-1.5 hairline-strong font-mono-tech text-[10px] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                          >
                            PERFIL
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteOption(op)}
                            className="p-1.5 hairline-all text-[var(--text-muted)] hover:text-[var(--accent-alt)] hover:border-[var(--accent-alt)]"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 bg-[var(--bg-primary)] font-mono-tech text-[11px] text-[var(--text-muted)]">
                ENCUESTA CONSULTIVA: ALIMENTADA AUTOMÁTICAMENTE CON {elegibles.length} MIEMBROS CON `ES_ELEGIBLE = TRUE`.
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Modal edición perfil de candidato */}
      {editingOp && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[var(--bg-primary)] hairline-strong p-6 space-y-4">
            <h3 className="font-display text-2xl leading-none">
              PERFIL // {editingOp.nombre}
            </h3>
            <input
              type="text"
              value={opDetalle}
              onChange={(e) => setOpDetalle(e.target.value)}
              placeholder="Resumen corto / lema"
              className="w-full bg-[var(--bg-surface)] hairline-strong px-3.5 py-2.5 text-sm"
            />
            <textarea
              rows={4}
              value={opBio}
              onChange={(e) => setOpBio(e.target.value)}
              placeholder="Biografía extendida"
              className="w-full bg-[var(--bg-surface)] hairline-strong p-3 text-sm"
            />
            <textarea
              rows={4}
              value={opPropuestas}
              onChange={(e) => setOpPropuestas(e.target.value)}
              placeholder="Una propuesta por línea"
              className="w-full bg-[var(--bg-surface)] hairline-strong p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingOp(null)}
                className="px-4 py-2.5 hairline-strong font-mono-tech text-[11px]"
              >
                CANCELAR
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveOptionEdit()}
                className="px-5 py-2.5 bg-[var(--accent)] text-[var(--accent-ink)] font-mono-tech text-[11px] font-bold"
              >
                GUARDAR PERFIL
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gestor visual de galería del candidato */}
      {photoOption && (
        <PhotoGalleryManager
          title={`Candidato: ${photoOption.nombre}`}
          folder={`opciones/${photoOption.id}`}
          initialPhotos={photoOption.galeria_fotos ?? []}
          onSave={(photos, principalUrl) =>
            handleSaveOptionPhotos(photoOption.id, photos, principalUrl)
          }
          onClose={() => setPhotoOption(null)}
        />
      )}
    </div>
  );
}

/**
 * Cliente HTTP puro para el panel `/admin`.
 * Llama únicamente a los endpoints SSR `/api/admin/*` — cero imports de Supabase.
 */

import type {
  ActualizarCategoriaInput,
  ActualizarEventoInput,
  ActualizarMiembroInput,
  ActualizarOpcionInput,
  AdminDashboardData,
  Categoria,
  CategoriaConOpciones,
  CopiarCensoResult,
  CrearCategoriaInput,
  CrearEventoInput,
  CrearOpcionInput,
  EliminarEventoResult,
  Evento,
  ImportacionMiembroInput,
  MiembroEvento,
  Opcion,
  OrdenPresentacionItem,
  PresentacionData,
  ReiniciarUrnaInput,
  ReiniciarUrnaResult,
} from '../types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      (payload as { error?: string; mensaje?: string }).error ||
      (payload as { mensaje?: string }).mensaje ||
      `Error HTTP ${response.status}`;
    throw new Error(message);
  }

  return payload as T;
}

export const adminApiClient = {
  async login(password: string): Promise<{ ok: boolean }> {
    return requestJson('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  async logout(): Promise<{ ok: boolean }> {
    return requestJson('/api/admin/logout', { method: 'POST' });
  },

  async getDashboard(eventoId?: string | null): Promise<AdminDashboardData> {
    const qs = eventoId ? `?eventoId=${encodeURIComponent(eventoId)}` : '';
    return requestJson(`/api/admin/dashboard${qs}`, { method: 'GET' });
  },

  async createEvento(input: CrearEventoInput): Promise<Evento> {
    const data = await requestJson<{ evento: Evento }>('/api/admin/eventos', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.evento;
  },

  async updateEvento(id: string, patch: ActualizarEventoInput): Promise<Evento> {
    const data = await requestJson<{ evento: Evento }>('/api/admin/eventos', {
      method: 'PATCH',
      body: JSON.stringify({ id, ...patch }),
    });
    return data.evento;
  },

  async importMiembros(
    eventoId: string,
    rows: ImportacionMiembroInput[],
  ): Promise<MiembroEvento[]> {
    const data = await requestJson<{ miembros: MiembroEvento[] }>('/api/admin/miembros', {
      method: 'POST',
      body: JSON.stringify({ evento_id: eventoId, rows }),
    });
    return data.miembros;
  },

  async updateMiembro(
    id: string,
    patch: ActualizarMiembroInput,
  ): Promise<MiembroEvento> {
    const data = await requestJson<{ miembro: MiembroEvento }>('/api/admin/miembros', {
      method: 'PATCH',
      body: JSON.stringify({ id, ...patch }),
    });
    return data.miembro;
  },

  async deleteMiembro(id: string): Promise<void> {
    await requestJson('/api/admin/miembros', {
      method: 'DELETE',
      body: JSON.stringify({ id }),
    });
  },

  async createCategoria(input: CrearCategoriaInput): Promise<CategoriaConOpciones> {
    const data = await requestJson<{ categoria: CategoriaConOpciones }>(
      '/api/admin/categorias',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
    return data.categoria;
  },

  async updateCategoria(
    id: string,
    patch: ActualizarCategoriaInput,
  ): Promise<Categoria> {
    const data = await requestJson<{ categoria: Categoria }>('/api/admin/categorias', {
      method: 'PATCH',
      body: JSON.stringify({ id, ...patch }),
    });
    return data.categoria;
  },

  async deleteCategoria(id: string): Promise<void> {
    await requestJson('/api/admin/categorias', {
      method: 'DELETE',
      body: JSON.stringify({ id }),
    });
  },

  async createOpcion(input: CrearOpcionInput): Promise<Opcion> {
    const data = await requestJson<{ opcion: Opcion }>('/api/admin/opciones', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.opcion;
  },

  async updateOpcion(id: string, patch: ActualizarOpcionInput): Promise<Opcion> {
    const data = await requestJson<{ opcion: Opcion }>('/api/admin/opciones', {
      method: 'PATCH',
      body: JSON.stringify({ id, ...patch }),
    });
    return data.opcion;
  },

  async deleteOpcion(id: string): Promise<void> {
    await requestJson('/api/admin/opciones', {
      method: 'DELETE',
      body: JSON.stringify({ id }),
    });
  },

  async uploadPhoto(file: File, folder: string): Promise<string> {
    const form = new FormData();
    form.append('file', file);
    form.append('folder', folder);
    const data = await requestJson<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      body: form,
    });
    return data.url;
  },

  async deletePhoto(url: string): Promise<{ ok: boolean; deleted: boolean }> {
    return requestJson('/api/admin/upload', {
      method: 'DELETE',
      body: JSON.stringify({ url }),
    });
  },

  async updatePresentationOrder(items: OrdenPresentacionItem[]): Promise<{ ok: boolean }> {
    return requestJson('/api/admin/presentacion', {
      method: 'PATCH',
      body: JSON.stringify({ items }),
    });
  },

  async getPresentationData(slug: string): Promise<PresentacionData> {
    return requestJson(
      `/api/admin/presentacion?slug=${encodeURIComponent(slug)}`,
      { method: 'GET' },
    );
  },

  async resetEventoUrna(
    id: string,
    confirmSlug: string,
    opts?: ReiniciarUrnaInput,
  ): Promise<ReiniciarUrnaResult> {
    return requestJson('/api/admin/eventos-reset', {
      method: 'POST',
      body: JSON.stringify({ id, confirmSlug, ...opts }),
    });
  },

  async deleteEvento(id: string, confirmSlug: string): Promise<EliminarEventoResult> {
    return requestJson('/api/admin/eventos', {
      method: 'DELETE',
      body: JSON.stringify({ id, confirmSlug }),
    });
  },

  async copyCensusFromEvent(
    origenEventoId: string,
    destinoEventoId: string,
    incluirFotos = true,
  ): Promise<CopiarCensoResult> {
    return requestJson('/api/admin/miembros', {
      method: 'POST',
      body: JSON.stringify({
        action: 'copy_from_event',
        origen_evento_id: origenEventoId,
        destino_evento_id: destinoEventoId,
        incluir_fotos: incluirFotos,
      }),
    });
  },
};

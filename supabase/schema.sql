-- ============================================================================
-- PLATAFORMA AGNÓSTICA DE VOTACIONES Y CONSULTAS DE LIDERAZGO EN TIEMPO REAL
-- Esquema completo, Storage, RLS, RPCs seguras y Realtime para Supabase
-- ============================================================================
-- Script idempotente: puede ejecutarse múltiples veces sin destruir datos.
-- Ejecutar completo en Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTENSIONES Y FUNCIONES UTILITARIAS
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions;

-- Mantiene updated_at actualizado automáticamente
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

-- Genera un código único de 6 caracteres alfanuméricos sin caracteres ambiguos
-- (sin 0, O, 1, I para evitar errores de lectura desde WhatsApp).
CREATE OR REPLACE FUNCTION public.generar_codigo_miembro()
RETURNS VARCHAR(6)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_alfabeto CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_len      CONSTANT INT  := length(v_alfabeto);
  v_bytes    BYTEA;
  v_codigo   TEXT;
  v_i        INT;
  v_intento  INT := 0;
BEGIN
  LOOP
    v_intento := v_intento + 1;
    IF v_intento > 100 THEN
      RAISE EXCEPTION 'No se pudo generar un código único de 6 caracteres tras 100 intentos.';
    END IF;

    v_bytes  := extensions.gen_random_bytes(6);
    v_codigo := '';

    FOR v_i IN 0..5 LOOP
      v_codigo := v_codigo || substr(v_alfabeto, (get_byte(v_bytes, v_i) % v_len) + 1, 1);
    END LOOP;

    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.miembros_evento m WHERE m.codigo = v_codigo
    );
  END LOOP;

  RETURN v_codigo::VARCHAR(6);
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. TABLAS DEL NÚCLEO AGNÓSTICO
-- ----------------------------------------------------------------------------

-- 2.1 Eventos
CREATE TABLE IF NOT EXISTS public.eventos (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                TEXT        NOT NULL UNIQUE
                                  CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  titulo              TEXT        NOT NULL CHECK (char_length(btrim(titulo)) > 0),
  descripcion         TEXT        NULL,
  activo              BOOLEAN     NOT NULL DEFAULT true,
  resultados_publicos BOOLEAN     NOT NULL DEFAULT false,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_eventos_updated_at ON public.eventos;
CREATE TRIGGER trg_eventos_updated_at
  BEFORE UPDATE ON public.eventos
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2.2 Censo unificado por evento (miembros_evento)
-- Nota de secreto: NO se almacena `votado_at` para evitar correlación temporal
-- entre quién marcó `ha_votado = true` y los registros anónimos de `votos`.
CREATE TABLE IF NOT EXISTS public.miembros_evento (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id        UUID        NOT NULL REFERENCES public.eventos(id) ON DELETE CASCADE,
  nombre           TEXT        NOT NULL CHECK (char_length(btrim(nombre)) > 0),
  telefono         TEXT        NULL,
  foto_url         TEXT        NULL,
  galeria_fotos    JSONB       NOT NULL DEFAULT '[]'::jsonb,
  bio_base         TEXT        NULL,
  puede_votar      BOOLEAN     NOT NULL DEFAULT true,
  es_elegible      BOOLEAN     NOT NULL DEFAULT true,
  codigo           VARCHAR(6)  NOT NULL UNIQUE
                               CHECK (codigo ~ '^[A-Z0-9]{6}$'),
  whatsapp_enviado BOOLEAN     NOT NULL DEFAULT false,
  ha_votado        BOOLEAN     NOT NULL DEFAULT false,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Asigna y normaliza el código de acceso antes de insertar/actualizar
CREATE OR REPLACE FUNCTION public.miembros_evento_asignar_codigo()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.codigo IS NULL OR btrim(NEW.codigo) = '' THEN
    NEW.codigo := public.generar_codigo_miembro();
  ELSE
    NEW.codigo := upper(btrim(NEW.codigo));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_miembros_evento_codigo ON public.miembros_evento;
CREATE TRIGGER trg_miembros_evento_codigo
  BEFORE INSERT OR UPDATE OF codigo ON public.miembros_evento
  FOR EACH ROW
  EXECUTE FUNCTION public.miembros_evento_asignar_codigo();

-- 2.3 Categorías (cargos oficiales y encuestas consultivas)
CREATE TABLE IF NOT EXISTS public.categorias (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id            UUID        NOT NULL REFERENCES public.eventos(id) ON DELETE CASCADE,
  orden                INTEGER     NOT NULL DEFAULT 1,
  modo_votacion        TEXT        NOT NULL
                                   CHECK (modo_votacion IN ('oficial', 'encuesta_nominacion')),
  etiqueta_tipo        TEXT        NOT NULL DEFAULT 'ELECCIÓN OFICIAL',
  titulo               TEXT        NOT NULL CHECK (char_length(btrim(titulo)) > 0),
  descripcion          TEXT        NULL,
  funciones_detalladas    TEXT        NULL,
  permite_voto_blanco     BOOLEAN     NOT NULL DEFAULT true,
  incluir_en_presentacion BOOLEAN     NOT NULL DEFAULT true,
  orden_presentacion      INTEGER     NOT NULL DEFAULT 1,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.4 Opciones (postulados en votación oficial + voto en blanco)
CREATE TABLE IF NOT EXISTS public.opciones (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  categoria_id   UUID        NOT NULL REFERENCES public.categorias(id) ON DELETE CASCADE,
  miembro_id     UUID        NULL REFERENCES public.miembros_evento(id) ON DELETE SET NULL,
  nombre         TEXT        NOT NULL CHECK (char_length(btrim(nombre)) > 0),
  detalle        TEXT        NULL,
  bio_extendida  TEXT        NULL,
  propuestas     TEXT[]      NULL,
  foto_url       TEXT        NULL,
  galeria_fotos  JSONB       NOT NULL DEFAULT '[]'::jsonb,
  es_voto_blanco BOOLEAN     NOT NULL DEFAULT false,
  orden          INTEGER     NOT NULL DEFAULT 1,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_opcion_blanca_sin_miembro
    CHECK (NOT (es_voto_blanco = true AND miembro_id IS NOT NULL))
);

-- 2.5 Votos (VOTO SECRETO ABSOLUTO)
-- Sin `votante_id` y sin `created_at` para impedir cualquier trazabilidad o
-- correlación temporal con el censo.
CREATE TABLE IF NOT EXISTS public.votos (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  categoria_id        UUID NOT NULL REFERENCES public.categorias(id) ON DELETE CASCADE,
  opcion_id           UUID NULL REFERENCES public.opciones(id) ON DELETE CASCADE,
  miembro_sugerido_id UUID NULL REFERENCES public.miembros_evento(id) ON DELETE CASCADE,
  CONSTRAINT chk_voto_exclusivo
    CHECK (NOT (opcion_id IS NOT NULL AND miembro_sugerido_id IS NOT NULL))
);

-- Migraciones idempotentes para bases existentes
ALTER TABLE public.miembros_evento
  ADD COLUMN IF NOT EXISTS galeria_fotos JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.opciones
  ADD COLUMN IF NOT EXISTS galeria_fotos JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.categorias
  ADD COLUMN IF NOT EXISTS incluir_en_presentacion BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.categorias
  ADD COLUMN IF NOT EXISTS orden_presentacion INTEGER;

UPDATE public.categorias
  SET orden_presentacion = orden
  WHERE orden_presentacion IS NULL;

ALTER TABLE public.categorias
  ALTER COLUMN orden_presentacion SET DEFAULT 1,
  ALTER COLUMN orden_presentacion SET NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. ÍNDICES Y RESTRICCIONES ÚNICAS PARCIALES
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_eventos_slug
  ON public.eventos (slug);

CREATE INDEX IF NOT EXISTS idx_miembros_evento_evento_id
  ON public.miembros_evento (evento_id);

CREATE INDEX IF NOT EXISTS idx_miembros_evento_codigo
  ON public.miembros_evento (codigo);

CREATE INDEX IF NOT EXISTS idx_miembros_evento_elegibles
  ON public.miembros_evento (evento_id)
  WHERE es_elegible = true;

CREATE INDEX IF NOT EXISTS idx_miembros_evento_votantes
  ON public.miembros_evento (evento_id, ha_votado)
  WHERE puede_votar = true;

CREATE INDEX IF NOT EXISTS idx_categorias_evento_orden
  ON public.categorias (evento_id, orden);

CREATE INDEX IF NOT EXISTS idx_categorias_evento_orden_presentacion
  ON public.categorias (evento_id, orden_presentacion);

CREATE INDEX IF NOT EXISTS idx_opciones_categoria_orden
  ON public.opciones (categoria_id, orden);

CREATE INDEX IF NOT EXISTS idx_opciones_miembro_id
  ON public.opciones (miembro_id)
  WHERE miembro_id IS NOT NULL;

-- Garantiza máximo un voto en blanco por categoría
CREATE UNIQUE INDEX IF NOT EXISTS idx_opciones_una_blanca_por_categoria
  ON public.opciones (categoria_id)
  WHERE es_voto_blanco = true;

-- Evita duplicar al mismo miembro como postulado en la misma categoría
CREATE UNIQUE INDEX IF NOT EXISTS idx_opciones_miembro_unico_por_categoria
  ON public.opciones (categoria_id, miembro_id)
  WHERE miembro_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_votos_categoria_id
  ON public.votos (categoria_id);

CREATE INDEX IF NOT EXISTS idx_votos_opcion_id
  ON public.votos (opcion_id)
  WHERE opcion_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_votos_miembro_sugerido_id
  ON public.votos (miembro_sugerido_id)
  WHERE miembro_sugerido_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 4. SUPABASE STORAGE: BUCKET `candidatos-fotos`
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'candidatos-fotos',
  'candidatos-fotos',
  true,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
ON CONFLICT (id) DO UPDATE SET
  public             = EXCLUDED.public,
  file_size_limit    = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "candidatos_fotos_lectura_publica" ON storage.objects;
CREATE POLICY "candidatos_fotos_lectura_publica"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'candidatos-fotos');

DROP POLICY IF EXISTS "candidatos_fotos_insert_service" ON storage.objects;
CREATE POLICY "candidatos_fotos_insert_service"
  ON storage.objects
  FOR INSERT
  TO service_role
  WITH CHECK (bucket_id = 'candidatos-fotos');

DROP POLICY IF EXISTS "candidatos_fotos_update_service" ON storage.objects;
CREATE POLICY "candidatos_fotos_update_service"
  ON storage.objects
  FOR UPDATE
  TO service_role
  USING (bucket_id = 'candidatos-fotos')
  WITH CHECK (bucket_id = 'candidatos-fotos');

DROP POLICY IF EXISTS "candidatos_fotos_delete_service" ON storage.objects;
CREATE POLICY "candidatos_fotos_delete_service"
  ON storage.objects
  FOR DELETE
  TO service_role
  USING (bucket_id = 'candidatos-fotos');

-- ----------------------------------------------------------------------------
-- 5. PERMISOS DE TABLA (GRANTS) Y POLÍTICAS RLS (ROW LEVEL SECURITY)
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Lectura controlada por RLS para clientes públicos (anon / authenticated)
GRANT SELECT ON TABLE public.eventos, public.categorias, public.opciones, public.votos
  TO anon, authenticated;

-- El censo nunca se expone por SELECT directo a clientes públicos
REVOKE ALL ON TABLE public.miembros_evento FROM anon, authenticated;

-- Acceso completo para el backend SSR (/admin vía service_role)
GRANT ALL ON TABLE
  public.eventos,
  public.miembros_evento,
  public.categorias,
  public.opciones,
  public.votos
  TO service_role;

ALTER TABLE public.eventos         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.miembros_evento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opciones        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votos           ENABLE ROW LEVEL SECURITY;

-- eventos: lectura pública solo si el evento está activo
DROP POLICY IF EXISTS "eventos_select_activos" ON public.eventos;
CREATE POLICY "eventos_select_activos"
  ON public.eventos
  FOR SELECT
  TO anon, authenticated
  USING (activo = true);

-- categorias: lectura pública solo si el evento padre está activo
DROP POLICY IF EXISTS "categorias_select_activas" ON public.categorias;
CREATE POLICY "categorias_select_activas"
  ON public.categorias
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.eventos e
      WHERE e.id = categorias.evento_id
        AND e.activo = true
    )
  );

-- opciones: lectura pública solo si el evento padre está activo
DROP POLICY IF EXISTS "opciones_select_activas" ON public.opciones;
CREATE POLICY "opciones_select_activas"
  ON public.opciones
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.categorias c
      JOIN public.eventos e ON e.id = c.evento_id
      WHERE c.id = opciones.categoria_id
        AND e.activo = true
    )
  );

-- miembros_evento: SIN políticas públicas directas.
-- Teléfonos, códigos y estado `ha_votado` solo son accesibles vía service_role
-- (panel /admin SSR) o proyecciones filtradas mediante RPC SECURITY DEFINER.

-- votos: SIN INSERT/UPDATE/DELETE directo desde clientes públicos.
-- SELECT público habilitado ÚNICAMENTE cuando `resultados_publicos = true`
-- (permite Supabase Realtime en la vista pública de escrutinio).
DROP POLICY IF EXISTS "votos_select_resultados_publicos" ON public.votos;
CREATE POLICY "votos_select_resultados_publicos"
  ON public.votos
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.categorias c
      JOIN public.eventos e ON e.id = c.evento_id
      WHERE c.id = votos.categoria_id
        AND e.resultados_publicos = true
    )
  );

-- ----------------------------------------------------------------------------
-- 6. FUNCIONES RPC (SECURITY DEFINER, ATOMICIDAD Y SECRETO)
-- ----------------------------------------------------------------------------

-- 6.1 Validar código de acceso (?k=) sin exponer el resto del censo
CREATE OR REPLACE FUNCTION public.validar_codigo_votante(
  p_slug   TEXT,
  p_codigo TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_evento  public.eventos%ROWTYPE;
  v_miembro public.miembros_evento%ROWTYPE;
  v_codigo  TEXT := upper(btrim(coalesce(p_codigo, '')));
BEGIN
  SELECT * INTO v_evento
  FROM public.eventos e
  WHERE e.slug = btrim(coalesce(p_slug, ''));

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'valido', false,
      'codigo_estado', 'EVENTO_NO_ENCONTRADO',
      'mensaje', 'El evento solicitado no existe.',
      'evento_id', NULL,
      'miembro', NULL
    );
  END IF;

  IF NOT v_evento.activo THEN
    RETURN jsonb_build_object(
      'valido', false,
      'codigo_estado', 'EVENTO_INACTIVO',
      'mensaje', 'La votación para este evento se encuentra cerrada o inactiva.',
      'evento_id', v_evento.id,
      'miembro', NULL
    );
  END IF;

  IF v_codigo = '' OR v_codigo !~ '^[A-Z0-9]{6}$' THEN
    RETURN jsonb_build_object(
      'valido', false,
      'codigo_estado', 'CODIGO_INVALIDO',
      'mensaje', 'El código de acceso no tiene un formato válido.',
      'evento_id', v_evento.id,
      'miembro', NULL
    );
  END IF;

  SELECT * INTO v_miembro
  FROM public.miembros_evento m
  WHERE m.evento_id = v_evento.id
    AND m.codigo = v_codigo;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'valido', false,
      'codigo_estado', 'CODIGO_INVALIDO',
      'mensaje', 'Código no reconocido para este evento.',
      'evento_id', v_evento.id,
      'miembro', NULL
    );
  END IF;

  IF NOT v_miembro.puede_votar THEN
    RETURN jsonb_build_object(
      'valido', false,
      'codigo_estado', 'SIN_PERMISO',
      'mensaje', 'Este registro no está habilitado para emitir voto.',
      'evento_id', v_evento.id,
      'miembro', jsonb_build_object(
        'id', v_miembro.id,
        'nombre', v_miembro.nombre,
        'foto_url', v_miembro.foto_url
      )
    );
  END IF;

  IF v_miembro.ha_votado THEN
    RETURN jsonb_build_object(
      'valido', false,
      'codigo_estado', 'YA_VOTO',
      'mensaje', 'Tu boleta ya fue registrada anteriormente. Gracias por participar.',
      'evento_id', v_evento.id,
      'miembro', jsonb_build_object(
        'id', v_miembro.id,
        'nombre', v_miembro.nombre,
        'foto_url', v_miembro.foto_url
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'valido', true,
    'codigo_estado', 'OK',
    'mensaje', 'Pase oficial validado correctamente.',
    'evento_id', v_evento.id,
    'miembro', jsonb_build_object(
      'id', v_miembro.id,
      'nombre', v_miembro.nombre,
      'foto_url', v_miembro.foto_url
    )
  );
END;
$$;

-- 6.2 Proyección pública segura de miembros elegibles (para encuestas consultivas)
CREATE OR REPLACE FUNCTION public.obtener_elegibles_evento(
  p_slug TEXT
)
RETURNS TABLE (
  id       UUID,
  nombre   TEXT,
  foto_url TEXT,
  bio_base TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    m.id,
    m.nombre,
    m.foto_url,
    m.bio_base
  FROM public.miembros_evento m
  JOIN public.eventos e ON e.id = m.evento_id
  WHERE e.slug = btrim(coalesce(p_slug, ''))
    AND e.activo = true
    AND m.es_elegible = true
  ORDER BY m.nombre ASC;
$$;

-- 6.3 Registro atómico y secreto de la boleta completa
-- Estructura esperada de p_votos_json:
-- [
--   { "categoria_id": "<uuid>", "opcion_id": "<uuid|null>", "miembro_sugerido_id": "<uuid|null>" },
--   ...
-- ]
CREATE OR REPLACE FUNCTION public.registrar_boleta_completa(
  p_codigo     TEXT,
  p_votos_json JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_codigo            TEXT := upper(btrim(coalesce(p_codigo, '')));
  v_miembro           public.miembros_evento%ROWTYPE;
  v_evento            public.eventos%ROWTYPE;
  v_total_categorias  INT;
  v_total_enviados    INT;
  v_total_unicos      INT;
  v_item              JSONB;
  v_cat               public.categorias%ROWTYPE;
  v_opcion            public.opciones%ROWTYPE;
  v_categoria_id      UUID;
  v_opcion_id         UUID;
  v_sugerido_id       UUID;
  v_elegible_valido   BOOLEAN;
  v_insertados        INT := 0;
BEGIN
  -- 1. Validar formato del código y bloquear fila del miembro (evita doble voto concurrente)
  IF v_codigo = '' OR v_codigo !~ '^[A-Z0-9]{6}$' THEN
    RAISE EXCEPTION 'Código de acceso inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_miembro
  FROM public.miembros_evento m
  WHERE m.codigo = v_codigo
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Código de acceso no encontrado.' USING ERRCODE = 'P0002';
  END IF;

  -- 2. Validar evento activo
  SELECT * INTO v_evento
  FROM public.eventos e
  WHERE e.id = v_miembro.evento_id;

  IF NOT FOUND OR NOT v_evento.activo THEN
    RAISE EXCEPTION 'La votación para este evento no está activa.' USING ERRCODE = 'P0001';
  END IF;

  -- 3. Validar elegibilidad para votar y que aún no haya votado
  IF NOT v_miembro.puede_votar THEN
    RAISE EXCEPTION 'Este código no tiene permiso para votar.' USING ERRCODE = '42501';
  END IF;

  IF v_miembro.ha_votado THEN
    RAISE EXCEPTION 'Esta boleta ya fue registrada anteriormente.' USING ERRCODE = '23505';
  END IF;

  -- 4. Validar estructura del arreglo JSON
  IF p_votos_json IS NULL OR jsonb_typeof(p_votos_json) <> 'array' THEN
    RAISE EXCEPTION 'La boleta debe enviarse como un arreglo JSON válido.' USING ERRCODE = '22023';
  END IF;

  SELECT count(*)::INT INTO v_total_categorias
  FROM public.categorias c
  WHERE c.evento_id = v_evento.id;

  IF v_total_categorias = 0 THEN
    RAISE EXCEPTION 'El evento no tiene categorías configuradas.' USING ERRCODE = 'P0001';
  END IF;

  v_total_enviados := jsonb_array_length(p_votos_json);

  SELECT count(DISTINCT (elem->>'categoria_id'))::INT INTO v_total_unicos
  FROM jsonb_array_elements(p_votos_json) AS elem
  WHERE elem->>'categoria_id' IS NOT NULL
    AND btrim(elem->>'categoria_id') <> '';

  IF v_total_enviados <> v_total_categorias OR v_total_unicos <> v_total_categorias THEN
    RAISE EXCEPTION 'Debes responder exactamente las % categorías del evento sin omisiones ni duplicados.', v_total_categorias
      USING ERRCODE = '22023';
  END IF;

  -- 5. Validar cada voto antes de insertar nada
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_votos_json)
  LOOP
    v_categoria_id := (v_item->>'categoria_id')::UUID;
    v_opcion_id    := NULLIF(btrim(coalesce(v_item->>'opcion_id', '')), '')::UUID;
    v_sugerido_id  := NULLIF(btrim(coalesce(v_item->>'miembro_sugerido_id', '')), '')::UUID;

    SELECT * INTO v_cat
    FROM public.categorias c
    WHERE c.id = v_categoria_id
      AND c.evento_id = v_evento.id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Categoría inválida o ajena al evento: %', v_categoria_id
        USING ERRCODE = '22023';
    END IF;

    IF v_cat.modo_votacion = 'oficial' THEN
      IF v_opcion_id IS NULL OR v_sugerido_id IS NOT NULL THEN
        RAISE EXCEPTION 'La categoría oficial "%" requiere seleccionar una opción válida.', v_cat.titulo
          USING ERRCODE = '22023';
      END IF;

      SELECT * INTO v_opcion
      FROM public.opciones o
      WHERE o.id = v_opcion_id
        AND o.categoria_id = v_cat.id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'La opción seleccionada no pertenece a la categoría "%".', v_cat.titulo
          USING ERRCODE = '22023';
      END IF;

      IF v_opcion.es_voto_blanco AND NOT v_cat.permite_voto_blanco THEN
        RAISE EXCEPTION 'El voto en blanco no está permitido en la categoría "%".', v_cat.titulo
          USING ERRCODE = '22023';
      END IF;

    ELSIF v_cat.modo_votacion = 'encuesta_nominacion' THEN
      IF v_opcion_id IS NOT NULL THEN
        RAISE EXCEPTION 'La encuesta "%" no acepta opcion_id de votación oficial.', v_cat.titulo
          USING ERRCODE = '22023';
      END IF;

      IF v_sugerido_id IS NULL THEN
        IF NOT v_cat.permite_voto_blanco THEN
          RAISE EXCEPTION 'Debes sugerir una persona elegible en "%".', v_cat.titulo
            USING ERRCODE = '22023';
        END IF;
      ELSE
        SELECT EXISTS (
          SELECT 1
          FROM public.miembros_evento m
          WHERE m.id = v_sugerido_id
            AND m.evento_id = v_evento.id
            AND m.es_elegible = true
        ) INTO v_elegible_valido;

        IF NOT v_elegible_valido THEN
          RAISE EXCEPTION 'La persona sugerida en "%" no pertenece a la lista de elegibles.', v_cat.titulo
            USING ERRCODE = '22023';
        END IF;
      END IF;
    END IF;
  END LOOP;

  -- 6. Insertar votos en orden aleatorio (refuerza secreto frente a inspección física)
  INSERT INTO public.votos (categoria_id, opcion_id, miembro_sugerido_id)
  SELECT
    (elem->>'categoria_id')::UUID,
    NULLIF(btrim(coalesce(elem->>'opcion_id', '')), '')::UUID,
    NULLIF(btrim(coalesce(elem->>'miembro_sugerido_id', '')), '')::UUID
  FROM jsonb_array_elements(p_votos_json) AS elem
  ORDER BY random();

  GET DIAGNOSTICS v_insertados = ROW_COUNT;

  -- 7. Marcar al votante como `ha_votado = true` en la misma transacción
  UPDATE public.miembros_evento
  SET ha_votado = true
  WHERE id = v_miembro.id;

  RETURN jsonb_build_object(
    'ok', true,
    'total_votos_registrados', v_insertados,
    'mensaje', 'Tu voto secreto ha sido registrado con éxito.'
  );
END;
$$;

-- 6.4 Escrutinio consolidado y quórum
CREATE OR REPLACE FUNCTION public.obtener_resultados_evento(
  p_slug             TEXT,
  p_incluir_privados BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_evento             public.eventos%ROWTYPE;
  v_es_service_role    BOOLEAN;
  v_total_habilitados  INT := 0;
  v_total_votaron      INT := 0;
  v_porcentaje_quorum  NUMERIC(5, 2) := 0;
  v_categorias_json    JSONB := '[]'::JSONB;
  v_cat                public.categorias%ROWTYPE;
  v_total_votos_cat    INT;
  v_votos_blanco_cat   INT;
  v_opciones_json      JSONB;
  v_nominaciones_json  JSONB;
BEGIN
  SELECT * INTO v_evento
  FROM public.eventos e
  WHERE e.slug = btrim(coalesce(p_slug, ''));

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El evento solicitado no existe.' USING ERRCODE = 'P0002';
  END IF;

  v_es_service_role := (
    coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    OR current_user IN ('postgres', 'service_role')
  );

  IF NOT v_evento.resultados_publicos AND NOT (p_incluir_privados AND v_es_service_role) THEN
    RAISE EXCEPTION 'Los resultados de este evento aún no son públicos.' USING ERRCODE = '42501';
  END IF;

  -- Quórum general del evento
  SELECT
    count(*) FILTER (WHERE m.puede_votar = true)::INT,
    count(*) FILTER (WHERE m.puede_votar = true AND m.ha_votado = true)::INT
  INTO v_total_habilitados, v_total_votaron
  FROM public.miembros_evento m
  WHERE m.evento_id = v_evento.id;

  IF v_total_habilitados > 0 THEN
    v_porcentaje_quorum := round((v_total_votaron::NUMERIC * 100.0) / v_total_habilitados::NUMERIC, 2);
  END IF;

  -- Desglose por categoría
  FOR v_cat IN
    SELECT *
    FROM public.categorias c
    WHERE c.evento_id = v_evento.id
    ORDER BY c.orden ASC, c.created_at ASC
  LOOP
    SELECT count(*)::INT INTO v_total_votos_cat
    FROM public.votos v
    WHERE v.categoria_id = v_cat.id;

    IF v_cat.modo_votacion = 'oficial' THEN
      SELECT count(*)::INT INTO v_votos_blanco_cat
      FROM public.votos v
      JOIN public.opciones o ON o.id = v.opcion_id
      WHERE v.categoria_id = v_cat.id
        AND o.es_voto_blanco = true;

      SELECT coalesce(jsonb_agg(row_json ORDER BY es_voto_blanco ASC, votos DESC, orden ASC, nombre ASC), '[]'::JSONB)
      INTO v_opciones_json
      FROM (
        SELECT
          o.es_voto_blanco,
          o.orden,
          o.nombre,
          count(v.id)::INT AS votos,
          jsonb_build_object(
            'opcion_id', o.id,
            'miembro_id', o.miembro_id,
            'nombre', o.nombre,
            'foto_url', o.foto_url,
            'es_voto_blanco', o.es_voto_blanco,
            'votos', count(v.id)::INT,
            'porcentaje', CASE
              WHEN v_total_votos_cat > 0
                THEN round((count(v.id)::NUMERIC * 100.0) / v_total_votos_cat::NUMERIC, 2)
              ELSE 0
            END
          ) AS row_json
        FROM public.opciones o
        LEFT JOIN public.votos v
          ON v.opcion_id = o.id
         AND v.categoria_id = v_cat.id
        WHERE o.categoria_id = v_cat.id
        GROUP BY o.id
      ) t;

      v_nominaciones_json := '[]'::JSONB;
    ELSE
      SELECT count(*)::INT INTO v_votos_blanco_cat
      FROM public.votos v
      WHERE v.categoria_id = v_cat.id
        AND v.miembro_sugerido_id IS NULL;

      SELECT coalesce(jsonb_agg(row_json ORDER BY votos DESC, nombre ASC), '[]'::JSONB)
      INTO v_nominaciones_json
      FROM (
        SELECT
          m.nombre,
          count(v.id)::INT AS votos,
          jsonb_build_object(
            'miembro_id', m.id,
            'nombre', m.nombre,
            'foto_url', m.foto_url,
            'votos', count(v.id)::INT,
            'porcentaje', CASE
              WHEN v_total_votos_cat > 0
                THEN round((count(v.id)::NUMERIC * 100.0) / v_total_votos_cat::NUMERIC, 2)
              ELSE 0
            END
          ) AS row_json
        FROM public.votos v
        JOIN public.miembros_evento m ON m.id = v.miembro_sugerido_id
        WHERE v.categoria_id = v_cat.id
          AND v.miembro_sugerido_id IS NOT NULL
        GROUP BY m.id, m.nombre, m.foto_url
      ) t;

      v_opciones_json := '[]'::JSONB;
    END IF;

    v_categorias_json := v_categorias_json || jsonb_build_array(
      jsonb_build_object(
        'categoria_id', v_cat.id,
        'orden', v_cat.orden,
        'modo_votacion', v_cat.modo_votacion,
        'etiqueta_tipo', v_cat.etiqueta_tipo,
        'titulo', v_cat.titulo,
        'total_votos', v_total_votos_cat,
        'votos_blanco', v_votos_blanco_cat,
        'opciones', v_opciones_json,
        'nominaciones', v_nominaciones_json
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'evento', jsonb_build_object(
      'id', v_evento.id,
      'slug', v_evento.slug,
      'titulo', v_evento.titulo,
      'activo', v_evento.activo,
      'resultados_publicos', v_evento.resultados_publicos
    ),
    'quorum', jsonb_build_object(
      'total_habilitados', v_total_habilitados,
      'total_votaron', v_total_votaron,
      'porcentaje_participacion', v_porcentaje_quorum
    ),
    'categorias', v_categorias_json
  );
END;
$$;

-- Permisos explícitos de ejecución sobre las RPCs
REVOKE ALL ON FUNCTION public.generar_codigo_miembro() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generar_codigo_miembro() TO service_role;

REVOKE ALL ON FUNCTION public.validar_codigo_votante(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validar_codigo_votante(TEXT, TEXT) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.obtener_elegibles_evento(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_elegibles_evento(TEXT) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.registrar_boleta_completa(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_boleta_completa(TEXT, JSONB) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.obtener_resultados_evento(TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_resultados_evento(TEXT, BOOLEAN) TO anon, authenticated, service_role;

-- 6.5 Reinicio atómico de urna (solo backend SSR / service_role)
-- Elimina votos del evento y restablece `ha_votado = false` conservando censo,
-- fotos y categorías configuradas.
CREATE OR REPLACE FUNCTION public.reiniciar_urna_evento(
  p_evento_id          UUID,
  p_ocultar_resultados BOOLEAN DEFAULT true,
  p_reiniciar_whatsapp BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_votos_eliminados     INT := 0;
  v_miembros_reiniciados INT := 0;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.eventos e WHERE e.id = p_evento_id) THEN
    RAISE EXCEPTION 'El evento solicitado no existe.' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.votos
  WHERE categoria_id IN (
    SELECT c.id FROM public.categorias c WHERE c.evento_id = p_evento_id
  );
  GET DIAGNOSTICS v_votos_eliminados = ROW_COUNT;

  UPDATE public.miembros_evento
  SET
    ha_votado = false,
    whatsapp_enviado = CASE WHEN p_reiniciar_whatsapp THEN false ELSE whatsapp_enviado END
  WHERE evento_id = p_evento_id;
  GET DIAGNOSTICS v_miembros_reiniciados = ROW_COUNT;

  IF p_ocultar_resultados THEN
    UPDATE public.eventos
    SET resultados_publicos = false
    WHERE id = p_evento_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'votos_eliminados', v_votos_eliminados,
    'miembros_reiniciados', v_miembros_reiniciados
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reiniciar_urna_evento(UUID, BOOLEAN, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reiniciar_urna_evento(UUID, BOOLEAN, BOOLEAN) TO service_role;

-- ----------------------------------------------------------------------------
-- 7. PUBLICACIÓN REALTIME (SUPABASE REALTIME)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.eventos;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN undefined_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.votos;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN undefined_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.miembros_evento;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN undefined_object THEN NULL;
  END;
END;
$$;

-- ============================================================================
-- 8. BLOQUE OPCIONAL DE DATOS DE PRUEBA (Elección del Equipo Líder 2027)
-- ============================================================================
-- Descomenta todo el bloque BEGIN ... COMMIT si deseas poblar un entorno de
-- desarrollo o pruebas. Es 100% idempotente (ON CONFLICT DO NOTHING).
--
-- Códigos de prueba incluidos: LED27A .. LED27H
-- ============================================================================
/*
BEGIN;

-- Evento inicial
INSERT INTO public.eventos (id, slug, titulo, descripcion, activo, resultados_publicos)
VALUES (
  '00000000-0000-4000-8000-000000002027',
  'lideres-2027',
  'Elección del Equipo Líder 2027',
  'Votación oficial para Secretario/a y Tesorero/a, más encuesta consultiva de sugerencias para Coordinación General.',
  true,
  false
)
ON CONFLICT (slug) DO NOTHING;

-- 8 miembros de prueba en el censo
INSERT INTO public.miembros_evento (
  id, evento_id, nombre, telefono, foto_url, bio_base, puede_votar, es_elegible, codigo
)
VALUES
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000002027', 'Camila Mendoza',   '573001110001', NULL, 'Relatora y organizadora de asambleas comunitarias desde 2024.', true,  true,  'LED27A'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000002027', 'Mateo Ríos',       '573001110002', NULL, 'Especialista en documentación digital y seguimiento de acuerdos.', true,  true,  'LED27B'),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000002027', 'Valeria Torres',   '573001110003', NULL, 'Comunicadora interna y facilitadora de reuniones estratégicas.', true,  true,  'LED27C'),
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000002027', 'Sebastián Paredes','573001110004', NULL, 'Experiencia en presupuestos anuales y rendición de cuentas.', true,  true,  'LED27D'),
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000002027', 'Lucía Herrera',    '573001110005', NULL, 'Analista financiera con enfoque en transparencia y control.', true,  true,  'LED27E'),
  ('10000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000002027', 'Daniel Morales',   '573001110006', NULL, 'Apoyo logístico y gestión de proveedores en eventos previos.', true,  true,  'LED27F'),
  ('10000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000002027', 'Sofía Castillo',   '573001110007', NULL, 'Coordinación de voluntariado y bienvenida de nuevos integrantes.', true,  true,  'LED27G'),
  ('10000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000002027', 'Andrés Navarro',   '573001110008', NULL, 'Miembro votante observador (no elegible en postulación).', true,  false, 'LED27H')
ON CONFLICT (id) DO NOTHING;

-- Categorías (2 oficiales + 1 encuesta consultiva)
INSERT INTO public.categorias (
  id, evento_id, orden, modo_votacion, etiqueta_tipo, titulo, descripcion, funciones_detalladas, permite_voto_blanco
)
VALUES
  (
    '20000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000002027',
    1,
    'oficial',
    'CARGO OFICIAL 01 // ELECCIÓN OFICIAL',
    'Secretario/a',
    'Custodia las actas, el calendario anual y la memoria oficial del equipo líder.',
    E'• Convocar y preparar el orden del día de cada reunión.\n• Redactar, publicar y archivar actas oficiales con compromisos claros.\n• Mantener actualizado el censo y el directorio de contactos.\n• Emitir comunicados oficiales y dar seguimiento a acuerdos.',
    true
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000002027',
    2,
    'oficial',
    'CARGO OFICIAL 02 // ELECCIÓN OFICIAL',
    'Tesorero/a',
    'Administra los recursos financieros con transparencia, control y reportes periódicos.',
    E'• Elaborar y dar seguimiento al presupuesto anual del período 2027.\n• Registrar ingresos, egresos y soportes contables verificables.\n• Presentar informes trimestrales de balance en asamblea.\n• Coordinar cobros, reembolsos y reservas para eventos oficiales.',
    true
  ),
  (
    '20000000-0000-4000-8000-000000000003',
    '00000000-0000-4000-8000-000000002027',
    3,
    'encuesta_nominacion',
    'CONSULTA BASE // LIDERAZGO 2027',
    'Sugerencia para Coordinación General',
    'Encuesta consultiva para sugerir a quién te gustaría ver apoyando la Coordinación General.',
    E'Esta consulta es orientativa y no vinculante. El equipo líder base revisará las sugerencias más respaldadas para designar roles complementarios de coordinación.',
    true
  )
ON CONFLICT (id) DO NOTHING;

-- Opciones para Secretario/a (3 candidatos + Voto en Blanco)
INSERT INTO public.opciones (
  id, categoria_id, miembro_id, nombre, detalle, bio_extendida, propuestas, foto_url, es_voto_blanco, orden
)
VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'Camila Mendoza',
    'Actas públicas en 24h y seguimiento mensual de acuerdos.',
    'Ha liderado la documentación de los últimos tres encuentros anuales con énfasis en claridad y trazabilidad.',
    ARRAY[
      'Publicar actas ejecutivas resumidas dentro de las 24 horas posteriores a cada sesión.',
      'Implementar un tablero público de compromisos con responsables y fechas límite.',
      'Establecer un canal único de convocatorias y recordatorios por WhatsApp.'
    ],
    NULL,
    false,
    1
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002',
    'Mateo Ríos',
    'Archivo digital centralizado y automatización de agendas.',
    'Experiencia ordenando repositorios documentales y flujos colaborativos para equipos distribuidos.',
    ARRAY[
      'Centralizar actas, reglamentos y plantillas en un archivo buscable.',
      'Automatizar encuestas previas para priorizar temas de cada reunión.',
      'Realizar un cierre trimestral de tareas pendientes.'
    ],
    NULL,
    false,
    2
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000003',
    'Valeria Torres',
    'Comunicación clara, cercana y calendario compartido 2027.',
    'Comunicadora con trayectoria conectando distintas áreas y facilitando acuerdos en plenarias.',
    ARRAY[
      'Mantener un calendario anual visible con hitos clave desde enero.',
      'Enviar boletín quincenal breve de novedades y decisiones tomadas.',
      'Documentar buenas prácticas para facilitar el relevo del equipo líder.'
    ],
    NULL,
    false,
    3
  ),
  (
    '30000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000001',
    NULL,
    'Voto en Blanco',
    'Expreso abstención activa para este cargo.',
    NULL,
    NULL,
    NULL,
    true,
    99
  )
ON CONFLICT (id) DO NOTHING;

-- Opciones para Tesorero/a (3 candidatos + Voto en Blanco)
INSERT INTO public.opciones (
  id, categoria_id, miembro_id, nombre, detalle, bio_extendida, propuestas, foto_url, es_voto_blanco, orden
)
VALUES
  (
    '30000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000004',
    'Sebastián Paredes',
    'Balance abierto trimestral y fondo de reserva 2027.',
    'Ha gestionado presupuestos de actividades y proyectos comunitarios manteniendo saldos auditables.',
    ARRAY[
      'Publicar balance trimestral con comprobantes digitales organizados.',
      'Crear un fondo de reserva para contingencias y eventos clave.',
      'Definir un flujo ágil de aprobación de gastos menores y reembolsos.'
    ],
    NULL,
    false,
    1
  ),
  (
    '30000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000005',
    'Lucía Herrera',
    'Presupuesto por metas y reportes visuales fáciles de leer.',
    'Analista financiera enfocada en traducir números complejos en reportes claros para todos los miembros.',
    ARRAY[
      'Diseñar reportes mensuales visuales de ingresos, egresos y saldo.',
      'Asignar techos presupuestales por actividad antes de cada trimestre.',
      'Comparar al menos tres cotizaciones en compras relevantes.'
    ],
    NULL,
    false,
    2
  ),
  (
    '30000000-0000-4000-8000-000000000007',
    '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000006',
    'Daniel Morales',
    'Optimización de costos en logística y alianzas con proveedores.',
    'Experiencia directa negociando servicios logísticos y cuidando el presupuesto en eventos masivos.',
    ARRAY[
      'Consolidar acuerdos con proveedores recurrentes para reducir costos.',
      'Digitalizar comprobantes de aportes y recibos automáticos.',
      'Auditar gastos por evento dentro de los 10 días posteriores.'
    ],
    NULL,
    false,
    3
  ),
  (
    '30000000-0000-4000-8000-000000000008',
    '20000000-0000-4000-8000-000000000002',
    NULL,
    'Voto en Blanco',
    'Expreso abstención activa para este cargo.',
    NULL,
    NULL,
    NULL,
    true,
    99
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
*/

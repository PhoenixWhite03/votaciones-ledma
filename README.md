# Plataforma de Votaciones y Consultas en Tiempo Real

Plataforma agnóstica y reutilizable para votaciones oficiales y encuestas consultivas con voto secreto, construida con **Astro (SSR + Vercel)**, **React + TypeScript**, **Tailwind CSS v4**, **GSAP (`@gsap/react` + `ScrollTrigger`)** y **Supabase**.

La configuración inicial incluye datos de ejemplo opcionales para la **Elección del Equipo Líder 2027** (`lideres-2027`), con cargos oficiales (**Secretario/a**, **Tesorero/a**) y encuesta consultiva sobre el censo elegible.

---

## Arquitectura Desacoplada

- `src/core/` — **Núcleo agnóstico** (intocable al rediseñar):
  - `types/`: Interfaces de dominio, sesión de votante y administración.
  - `services/`: Acceso exclusivo a Supabase (`votingService.ts`, `adminService.ts`, `supabaseClient.ts`), autenticación SSR (`adminAuth.ts`) y cliente HTTP del panel (`adminApiClient.ts`).
  - `hooks/`: Hooks headless (`useVotingSession`, `useBallotState`, `useRealtimeResults`).
  - `utils/`: Helpers puros (galería `galeria_fotos`, enlaces `wa.me`, limpieza de `?k=` con `history.replaceState`, parser y exportador CSV).
- `src/themes/velada-2027/` — **Capa visual y GSAP intercambiable** (cero imports directos a Supabase):
  - `theme.css`, `animations/` y `components/`.
- `src/components/admin/` — **Panel administrativo** (consume únicamente `/api/admin/*`).
- `src/pages/` — **Rutas SSR de Astro** (`/[slug]`, `/[slug]/cargos`, `/[slug]/candidato/[id]`, `/admin` y `/api/admin/*`).
- `supabase/schema.sql` — Esquema SQL completo, Storage, RLS, RPCs `SECURITY DEFINER` y Realtime.

---

## Setup Paso a Paso

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar la base de datos en Supabase

1. Crea un proyecto nuevo en [Supabase Dashboard](https://supabase.com/dashboard).
2. Ve a **SQL Editor → New query**.
3. Copia todo el contenido de `supabase/schema.sql` y ejecútalo.
   - Esto crea las 5 tablas (`eventos`, `miembros_evento`, `categorias`, `opciones`, `votos`), el bucket público `candidatos-fotos`, las políticas RLS, las RPCs seguras y la publicación de Realtime.
4. *(Opcional para pruebas)* Al final de `supabase/schema.sql` hay un bloque comentado (`8. BLOQUE OPCIONAL DE DATOS DE PRUEBA`). Si quieres cargar el evento `lideres-2027` con 8 miembros (`LED27A`..`LED27H`), descomenta ese bloque y ejecútalo en el SQL Editor.

### 3. Configurar variables de entorno (`.env`)

Crea un archivo `.env` en la raíz del proyecto a partir de `.env.example`:

```env
# Supabase (público — cliente navegador y SSR)
PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
PUBLIC_SUPABASE_ANON_KEY=tu-anon-key

# URL pública del sitio (usada para armar enlaces de WhatsApp)
PUBLIC_SITE_URL=http://localhost:4321

# Supabase (privado — SOLO SSR / servidor, nunca exponer al cliente)
SUPABASE_SERVICE_ROLE_KEY=tu-service-role-key

# Autenticación del panel /admin (SOLO SSR / servidor)
ADMIN_PASSWORD=cambia-esta-contrasena-segura
ADMIN_SESSION_SECRET=genera-un-secreto-aleatorio-largo-de-minimo-32-caracteres
```

#### ¿Dónde encontrar cada clave?

- **En Supabase (`Project Settings` → `API Keys` / `Data API`):**
  - `PUBLIC_SUPABASE_URL`: **Project URL** (ej. `https://xxxx.supabase.co`).
  - `PUBLIC_SUPABASE_ANON_KEY`: clave pública **`anon`** (o **Publishable key** `sb_publishable_...`).
  - `SUPABASE_SERVICE_ROLE_KEY`: clave privada **`service_role`** (o **Secret key** `sb_secret_...`). Nunca uses el prefijo `PUBLIC_` para esta clave.
- **Para el panel `/admin`:**
  - `ADMIN_PASSWORD`: la contraseña que usarás para entrar a `/admin`.
  - `ADMIN_SESSION_SECRET`: una cadena aleatoria larga que **solo vive en `.env` (y en las variables de entorno de Vercel)**. **No se guarda en la base de datos**, ya que el servidor firma y valida la cookie HTTP-only de sesión (`vl_admin_session`) de forma *stateless* con HMAC-SHA256.
  - Puedes generarla con Node.js:
    ```bash
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
    ```

### 4. Ejecutar en local y verificar

```bash
# Servidor de desarrollo
npm run dev

# Verificación de tipos y archivos Astro
npm run check

# Build SSR de producción (Vercel)
npm run build
```

---

## Despliegue en Vercel

1. Importa el repositorio en [Vercel](https://vercel.com/).
2. Vercel detectará Astro automáticamente con el adaptador `@astrojs/vercel` (`output: 'server'`).
3. En **Project Settings → Environment Variables**, agrega las mismas 6 variables del `.env`, actualizando `PUBLIC_SITE_URL` al dominio real de tu despliegue (ej. `https://tu-proyecto.vercel.app`).
4. Despliega el proyecto.

---

## Flujo de Uso

1. **Panel `/admin`:**
   - Inicia sesión con `ADMIN_PASSWORD`.
   - En **Censo**, pega el listado `Nombre, Telefono` para generar códigos únicos de 6 caracteres, sube fotos (`Principal`, `Hover`, `Galería`) y envía los pases personales (`?k=CODIGO`) por WhatsApp.
   - En **Cargos y Encuestas**, configura categorías oficiales y encuestas consultivas, funciones detalladas y candidatos.
   - En **Quórum y Escrutinio**, monitorea participación en tiempo real, activa `RESULTADOS PÚBLICOS` cuando corresponda y exporta a CSV.
2. **Votante (`/[slug]?k=CODIGO`):**
   - Al abrir su enlace personal, el código se valida vía RPC, se oculta inmediatamente de la URL con `history.replaceState` y la boleta se registra de forma atómica y secreta.

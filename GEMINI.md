# GEMINI.md — Contexto y Reglas de Arquitectura de UnefaPlace

## 1. Descripción del Proyecto
- **Nombre:** UnefaPlace (`https://unefaplace.pages.dev`)
- **Propósito:** Red social y marketplace mobile-first (PWA) para estudiantes de la UNEFA (en preparación para beta cerrada de 30 estudiantes).
- **Stack Tecnológico:**
  - **Frontend:** React + Vite + Tailwind CSS + React Router DOM + PWA.
  - **Backend / BaaS:** Supabase (PostgreSQL, Auth, Storage, Row Level Security).
  - **Despliegue:** Cloudflare Pages (despliegue continuo desde `main`).

---

## 2. Reglas Críticas de Seguridad (NO ROMPER)

### Base de Datos y Supabase RLS
1. **RLS obligatorio:** Todas las tablas (`profiles`, `posts`, `comments`, `likes`, `saved_posts`, `notifications`, `reports`) tienen `ROW LEVEL SECURITY` habilitado. Nunca deshabilitar RLS ni crear políticas duplicadas.
2. **Sin acceso anónimo de lectura:** Todas las políticas de lectura (`SELECT`) están restringidas a `TO authenticated`. **Prohibido** crear políticas `FOR SELECT TO public` o `TO anon`.
3. **Protección de `is_admin` (Escalada de privilegios bloqueada):**
  - El rol `authenticated` y `anon` tienen revocado el permiso `UPDATE (is_admin)` sobre `public.profiles`.
  - Existe el trigger `trg_prevent_is_admin_escalation` (`public.prevent_is_admin_escalation()`) que bloquea cualquier cambio en `is_admin` cuando `auth.role() IN ('authenticated', 'anon')`.
  - **Nunca** incluir `is_admin` en payloads de actualización desde el frontend ni modificar dicho trigger para usar `current_user` (dentro de `SECURITY DEFINER`, `current_user` es el owner de la función, no el rol del JWT).
4. **Trigger de registro (`handle_new_user`):**
  - Está blindado con `SET search_path = public`, normalización de `username` a minúsculas alfanuméricas/guion bajo, manejo de colisiones (`unique_violation`) y validación de `semester` (`1..10`). No reemplazarlo por inserciones manuales en `profiles` desde el frontend al registrarse.

### Capa de Servicios (`src/services/`)
1. **Allowlist en actualizaciones (`authService.js`):**
  - `updateProfile(userId, updates)` filtra estrictamente mediante `ALLOWED_PROFILE_UPDATES = ['full_name', 'career', 'semester', 'bio', 'avatar_url']`. No volver a usar spread abierto `{ ...updates }` directo a Supabase.
2. **Consultas públicas con columnas explícitas:**
  - Para perfiles públicos (`getProfileByUsername`, `searchProfiles`, `getRecentProfiles`), usar `PUBLIC_PROFILE_FIELDS` (`id, full_name, username, career, semester, avatar_url, bio`) en lugar de `select('*')`.
3. **Sanitización en filtros PostgREST:**
  - En `searchProfiles`, limpiar caracteres especiales de PostgREST (`, ( ) . % \ _`) antes de construir filtros `.or(...)`.

---

## 3. Convenciones de Arquitectura Frontend

### Autenticación (`src/context/AuthContext.jsx`)
- **Fuente única de sesión:** Usar exclusivamente `supabase.auth.onAuthStateChange` (que en Supabase v2 emite `INITIAL_SESSION` al montar). **No** combinarlo con `supabase.auth.getSession()` para evitar doble carga inicial.
- **Ignorar refresco silencioso:** Ignorar `event === 'TOKEN_REFRESHED'` para no recargar el perfil innecesariamente.
- **Resiliencia ante fallos de red:** Si `getProfile` falla temporalmente al cargar la sesión, **no** ejecutar `setUser(null)` (eso expulsa al usuario al `/login`); conservar el estado previo o un objeto mínimo derivado de `authUser` con `is_admin: false`.
- **Control de concurrencia:** Mantener `activeRequestRef` e `isMounted` para evitar *race conditions* al iniciar/cerrar sesión.

### Enrutamiento y Layout (`src/App.jsx`)
- **Limpieza al cerrar sesión:** Cuando `user` pasa a `null`, cerrar `CreatePostModal`, limpiar `newPost`, resetear `category` a `'Todos'` y limpiar `searchInput`.
- **Modal protegido:** Renderizar `<CreatePostModal />` únicamente cuando `user` exista (`{user && <CreatePostModal ... />}`).
- **Espaciado superior:** Mantener `pt-[4.5rem]` en `<main>` dentro de `AuthLayout` para compatibilidad consistente entre versiones de Tailwind con el `Navbar` móvil fijo.

---

## 4. Instrucciones para el Asistente / Agente (Antigravity)
- **No reescribir archivos completos sin necesidad:** Hacer cambios puntuales y conservar las validaciones de seguridad descritas arriba.
- **Validar siempre entrada de usuario:** Aplicar `.trim()`, normalización de minúsculas en correos/usernames y validación de tipos/rangos antes de llamar a Supabase.
- **Estado de auditoría (Ronda 2 — Completada):** Se auditaron y endurecieron los servicios de `posts`, `comments`, `likes`, `saved_posts`, `notifications`, `reports` y las políticas/rutas de Supabase Storage (`avatars`, `post-images`). Cualquier nueva modificación en esos módulos debe mantener las *allowlists*, columnas explícitas y validaciones de permisos.

---

## 5. Auditoría y Blindaje — Ronda 2 (Pre-Beta)

### Frontend y servicios
- **Identidad y sesión:** Las mutaciones en servicios (`postService.js`, `notificationService.js`) exigen sesión activa (`getSession()`) en vez de confiar en IDs pasados por parámetros; `AuthContext.jsx` preserva perfil previo o metadatos mínimos ante fallos transitorios de red/trigger, centraliza la carga en `onAuthStateChange` y protege `id`, `email` e `is_admin` en memoria.
- **Limpieza de estado en sesión:** `App.jsx` reinicia estados temporales (`showModal`, `newPost`, `category`, `searchInput`) al cerrar sesión y monta `CreatePostModal` solo con usuario autenticado.
- **Entradas, búsquedas y archivos:** En `postService.js` se sanitiza y acota la búsqueda (`sanitizeSearchTerm`, escapando `%`, `_` y `\`), se valida `.trim()`, longitudes máximas y categorías permitidas, y se restringe `image_url` al bucket oficial `post-images` (borrando en Storage solo rutas bajo `${userId}/`).
- **Concurrencia y notificaciones:** `PostCard.jsx` usa `useRef` (`likeInFlightRef`, `saveInFlightRef`, `lastLikeTimeRef`) junto con `touch-manipulation select-none` y protección en `useEffect` para frenar clics rápidos/rebotes táctiles y evitar que actualizaciones externas pisen el estado en vuelo; `toggleLike` y `toggleSavePost` tratan `23505` de forma idempotente; las notificaciones en `notificationService.js` toman `actor_id` de sesión, filtran por `user_id` autenticado, acotan límites y aíslan fallos en `try/catch` sin romper likes ni comentarios.

### Base de datos y Storage (Supabase)
- **Integridad:** Restricciones `UNIQUE` en `likes` y `saved_posts` para prevenir duplicados por concurrencia.
- **Notificaciones (`INSERT`):** Política para `authenticated` exigiendo `auth.uid() = actor_id`, `user_id <> actor_id`, `type IN ('like', 'comment')` y `post_id` perteneciente a `user_id`.
- **Storage (`avatars` y `post-images`):** Reglas en `storage.objects` restringidas a `authenticated` con aislamiento por carpeta `(storage.foldername(name))[1] = auth.uid()::text` en `INSERT`, `UPDATE` y `DELETE` (además de `auth.uid() = owner` en `UPDATE`/`DELETE`).

### Criterios de trabajo y cierre
- Aplicar y verificar cambios archivo por archivo y en local (`npm run dev`) antes de hacer `push` a `main` / despliegue en Cloudflare Pages.
- Mantener la consola limpia en producción (logs de depuración condicionados a `import.meta.env.DEV`) y completar pruebas de flujos clave (posts con imagen/PDF, notificaciones cruzadas, búsquedas/límites, sesión y build) antes de abrir la beta a los 30 compañeros.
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
- **Pendiente de auditar (Ronda 2):** Revisar y endurecer los servicios de `posts`, `comments`, `likes`, `saved_posts`, `notifications`, `reports` y políticas/rutas de Supabase Storage (`avatars`, `post-images`). Si se modifican esos módulos, aplicar el mismo estándar de *allowlists*, columnas explícitas y validación de permisos.
# GEMINI.md — Contexto y Reglas de Arquitectura de UnefaPlace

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
1. **RLS obligatorio:** Todas las tablas (`profiles`, `posts`, `comments`, `comment_likes`, `likes`, `saved_posts`, `notifications`, `reports`, `conversations`, `messages`) tienen `ROW LEVEL SECURITY` habilitado y privilegios `GRANT` explícitos para `authenticated`. Nunca deshabilitar RLS ni crear políticas duplicadas.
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
  - Para perfiles públicos (`getProfileByUsername`, `searchProfiles`, `getRecentProfiles` en `authService.js` y participantes de DM en `dmService.js`), usar `PUBLIC_PROFILE_FIELDS` (`id, full_name, username, career, semester, avatar_url, bio`) en lugar de `select('*')`.
3. **Sanitización en filtros PostgREST:**
  - En `searchProfiles`, limpiar caracteres especiales de PostgREST (`, ( ) . % \ _`) antes de construir filtros `.or(...)`.

---

## 3. Convenciones de Arquitectura Frontend

### Autenticación (`src/context/AuthContext.jsx`)
- **Fuente única de sesión:** Usar exclusivamente `supabase.auth.onAuthStateChange` (que en Supabase v2 emite `INITIAL_SESSION` al montar). **No** combinarlo con `supabase.auth.getSession()` para evitar doble carga inicial.
- **Ignorar refresco silencioso:** Ignorar `event === 'TOKEN_REFRESHED'` para no recargar el perfil innecesariamente.
- **Resiliencia ante fallos de red:** Si `getProfile` falla temporalmente al cargar la sesión, **no** ejecutar `setUser(null)` (eso expulsa al usuario al `/login`); conservar el estado previo o un objeto mínimo derivado de `authUser` con `is_admin: false`.
- **Control de concurrencia:** Mantener `activeRequestRef` e `isMounted` para evitar *race conditions* al iniciar/cerrar sesión.

### Enrutamiento, Componentes y UI/UX (`src/App.jsx`, `src/components/`, `src/index.css`)
- **Limpieza al cerrar sesión:** Cuando `user` pasa a `null`, cerrar `CreatePostModal`, limpiar `newPost`, resetear `category` a `'Todos'` y limpiar `searchInput`.
- **Modal protegido:** Renderizar `<CreatePostModal />` únicamente cuando `user` exista (`{user && <CreatePostModal ... />}`).
- **Espaciado superior:** Mantener `pt-[4.5rem]` en `<main>` dentro de `AuthLayout` para compatibilidad consistente entre versiones de Tailwind con el `Navbar` móvil fijo.
- **Contenedores `fixed` y transiciones de ruta:** Mantener `.animate-micro-fade` (solo `opacity`, sin `transform`) en el wrapper de ruta de `App.jsx` para que elementos con `position: fixed` (como la barra de comentarios de `PostDetail.jsx` y el input de `ChatView.jsx` en móvil) se anclen al *viewport* y no a un contenedor con `transform`.
- **Avatares con fallback (`src/components/Avatar.jsx`):** Usar siempre el componente reutilizable `<Avatar />` (con fallback automático a iniciales si `avatar_url` es nulo o falla al cargar) en tarjetas (`PostCard.jsx`), detalle (`PostDetail.jsx`), perfil (`Profile.jsx`) y DMs (`Messages.jsx`, `ChatView.jsx`), evitando etiquetas `<img>` directas sin manejo de error.
- **Identidad visual (`src/components/AppLogo.jsx` y `public/`):** Mantener el monograma `UP` limpio y espaciado en `AppLogo.jsx` (con soporte para `icon` / `full`, `light` / `dark` y `size`), y alinear los íconos de `public/` (`favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`) cuando se actualice el branding de la PWA.
- **Estética plana, escala táctil y micro-interacciones:** Mantener el diseño plano tipo hilo/editorial (sin burbujas en comentarios) en `PostCard.jsx` y `PostDetail.jsx`, conservar tamaños de íconos legibles en móvil (`>= 14px–16px` en acciones secundarias y `18px–20px` en acciones principales) con `touch-manipulation select-none`, y usar utilidades cortas (`animate-micro-pop` de `200ms`, `animate-micro-fade-up` de `180ms`, `animate-micro-fade` de `160ms`, `animate-dm-message-in` de `200ms` y `active:scale-*`) definidas en `src/index.css` respetando `@media (prefers-reduced-motion: reduce)` sin interferir con candados `useRef` ni suscripciones Realtime.
- **Contraste global y autofill en modo oscuro (`src/index.css`):** Mantener `:root.dark { color-scheme: dark; }`, los estilos base en `@layer base` encapsulados bajo `.dark` para `input`, `textarea`, `select`, `option` y `::placeholder`, y el fix de `:-webkit-autofill` en `.dark` para evitar fondos blancos/amarillos al autocompletar en Chrome/Edge. Al usar `focus:bg-white` en campos, acompañar siempre con `dark:focus:bg-zinc-800` o `dark:focus:bg-zinc-900`.

---

## 4. Instrucciones para el Asistente / Agente (Antigravity)
- **No reescribir archivos completos sin necesidad:** Hacer cambios puntuales y conservar las validaciones de seguridad descritas arriba.
- **Validar siempre entrada de usuario:** Aplicar `.trim()`, normalización de minúsculas en correos/usernames y validación de tipos/rangos antes de llamar a Supabase.
- **Estado de auditoría (Rondas 2 y 3 — Completadas):** Se auditaron y endurecieron los servicios de `posts`, `comments`, `comment_likes`, `likes`, `saved_posts`, `notifications`, `reports` y las políticas/rutas de Supabase Storage (`avatars`, `post-images`). Cualquier nueva modificación en esos módulos debe mantener las *allowlists*, columnas explícitas, privilegios `GRANT` y validaciones de permisos.

---

## 5. Auditoría y Blindaje — Rondas 2 y 3 (Pre-Beta)

### Frontend y servicios
- **Identidad y sesión:** Las mutaciones en servicios (`postService.js`, `notificationService.js`) exigen sesión activa (`getSession()`) en vez de confiar en IDs pasados por parámetros; `AuthContext.jsx` preserva perfil previo o metadatos mínimos ante fallos transitorios de red/trigger, centraliza la carga en `onAuthStateChange` y protege `id`, `email` e `is_admin` en memoria.
- **Limpieza de estado en sesión:** `App.jsx` reinicia estados temporales (`showModal`, `newPost`, `category`, `searchInput`) al cerrar sesión y monta `CreatePostModal` solo con usuario autenticado.
- **Entradas, búsquedas y archivos:** En `postService.js` se sanitiza y acota la búsqueda (`sanitizeSearchTerm`, escapando `%`, `_` y `\`), se valida `.trim()`, longitudes máximas y categorías permitidas, y se restringe `image_url` al bucket oficial `post-images` (borrando en Storage solo rutas bajo `${userId}/`).
- **Concurrencia y notificaciones:** `PostCard.jsx` y `PostDetail.jsx` usan candados con `useRef` (`likeInFlightRef`, `saveInFlightRef`, `postLikeInFlightRef`, `commentLikeInFlightRef`, `lastLikeTimeRef`) junto con `touch-manipulation select-none` para frenar clics rápidos/rebotes táctiles y evitar pisados de estado; `toggleLike`, `toggleCommentLike` y `toggleSavePost` tratan `23505` de forma idempotente; las notificaciones en `notificationService.js` toman `actor_id` de sesión, filtran por `user_id` autenticado, acotan límites y aíslan fallos en `try/catch` sin romper likes ni comentarios.
- **Hilos de comentarios y moderación (`PostDetail.jsx`):** Comentarios en estilo plano agrupados en hilos de 1 nivel (`parent_id`), respuestas apuntando siempre al comentario raíz, suscripción Realtime (`INSERT`/`DELETE`), reacciones por comentario y eliminación habilitada tanto para el autor como para administradores (`canDeleteComment = Boolean(isCommentOwner || user?.is_admin)`).

### Micro-interacciones, layout y branding (Ronda de UX)
- **Utilidades CSS (`src/index.css`):** Clases `.animate-micro-pop` (`200ms`), `.animate-micro-fade-up` (`180ms`) y `.animate-micro-fade` (`160ms`, sin `transform`) con respaldo en `@media (prefers-reduced-motion: reduce)` y `touch-manipulation select-none` en controles interactivos.
- **Navegación y transiciones (`App.jsx`, `Navbar.jsx`, `BottomNav.jsx`, `Sidebar.jsx`):** Transición suave por opacidad en el wrapper de ruta (`AuthLayout`) para no romper `position: fixed` de la barra de comentarios de `PostDetail.jsx` respecto a `BottomNav`, feedback táctil en botones/enlaces, pulso en cambio de tema, activación de pestañas y contador de notificaciones sin alterar la lógica de sesión ni las suscripciones Realtime.
- **Feed, detalle, creación y logo (`Home.jsx`, `PostCard.jsx`, `PostDetail.jsx`, `CreatePostModal.jsx`, `AppLogo.jsx`):** Pulso al activar likes/guardados en posts y comentarios, entrada suave de comentarios y paneles, respuesta táctil sin tocar candados `useRef` ni Optimistic UI, y monograma `UP` aireado con tipografía espaciada y soporte claro/oscuro en `AppLogo.jsx` (dejando pendiente alinear los íconos de `public/` cuando se cierre el trazo final).

### Base de datos y Storage (Supabase)
- **Integridad:** Restricciones `UNIQUE` en `likes`, `saved_posts` y `comment_likes (comment_id, user_id)` para prevenir duplicados por concurrencia; trigger de validación de 1 nivel en `comments.parent_id`.
- **Moderación en comentarios (`DELETE`):** Políticas RLS en `public.comments` que permiten borrar al dueño (`auth.uid() = user_id`) y a administradores (`is_admin = true` en `profiles`), junto con privilegios `GRANT` explícitos para `authenticated` en `comments` y `comment_likes`.
- **Notificaciones (`INSERT`):** Política para `authenticated` exigiendo `auth.uid() = actor_id`, `user_id <> actor_id`, `type IN ('like', 'comment')` y `post_id` perteneciente a `user_id`.
- **Storage (`avatars` y `post-images`):** Reglas en `storage.objects` restringidas a `authenticated` con aislamiento por carpeta `(storage.foldername(name))[1] = auth.uid()::text` en `INSERT`, `UPDATE` y `DELETE` (además de `auth.uid() = owner` en `UPDATE`/`DELETE`).

### Módulo de Mensajes Directos (DM)
- **Base de datos y Realtime (`conversations` y `messages`):** RLS y `GRANT` para `authenticated`, orden canónico `user1_id < user2_id` con `UNIQUE (user1_id, user2_id)`, `messages.content` de 1 a 1000 caracteres, trigger `on_dm_message_inserted` (actualiza `last_message_at` y `last_message_preview`) y Supabase Realtime habilitado en ambas tablas.
- **Servicio (`src/services/dmService.js`):** Usa exclusivamente `supabase.auth.getSession()` (sin aceptar `sender_id` externo) y `PUBLIC_PROFILE_FIELDS` exportado desde `src/services/authService.js`. `getOrCreateConversation` bloquea auto-chat, ordena `[currentUserId, otherUserId].sort()`, hace `SELECT` previo y solo inserta si no existe capturando `23505`; `sendMessage` valida `.trim()` y `<= 1000` chars; `markConversationAsRead` actualiza `read_at` solo en mensajes recibidos no leídos y emite `dm-updated`; `subscribeToConversation` y `subscribeToInbox` devuelven limpieza con `supabase.removeChannel`.
- **Rutas, navegación y accesos:** Rutas protegidas `/messages` (`src/pages/Messages.jsx`) y `/messages/:conversationId` (`src/pages/ChatView.jsx`) en `src/App.jsx`; acceso **Mensajes** con badge de no leídos en tiempo real en `Sidebar.jsx` y `BottomNav.jsx`; botón **Enviar mensaje** en `Profile.jsx` (perfiles ajenos) y `PostDetail.jsx` (destacado en `Mercado`).
- **UX de chat (`src/pages/ChatView.jsx`):** Auto-scroll al último mensaje, candado de concurrencia (`sending` + `sendingRef`), `<textarea>` `rounded-2xl` con contraste oscuro explícito y scrollbar vertical oculto, burbujas espaciosas (`px-4 py-2.5`) y animación `.animate-dm-message-in` (`translateY(8px) scale(0.98)` → `translateY(0) scale(1)`, `200ms`) aplicada solo a burbujas recién llegadas/enviadas sin afectar contenedores con hijos `fixed`.

### Criterios de trabajo y cierre
- Aplicar y verificar cambios archivo por archivo, probar build de producción (`npm run build`) y validar en local (`npm run dev`, limpiando caché o *service worker* del navegador/PWA si se ven versiones anteriores) antes de hacer `push` a `main` / despliegue en Cloudflare Pages.
- **Worktrees y `.env`:** Al trabajar en un Git worktree nuevo, copiar el archivo `.env` desde la raíz principal antes de levantar `npm run dev` o validar contra Supabase (`.env` no está versionado en Git).
- Mantener la consola limpia en producción (logs de depuración condicionados a `import.meta.env.DEV`) y completar pruebas de flujos clave (posts con imagen/PDF, hilos y likes en comentarios, notificaciones cruzadas, DMs en tiempo real, moderación de admin, sesión y build) antes de abrir la beta a los 30 compañeros.
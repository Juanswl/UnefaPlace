# Contexto y Reglas de Arquitectura - UnefaPlace

## 1. Stack Tecnológico y Estructura
- **Frontend:** React + Vite + Tailwind CSS (diseño mobile-first PWA).
- **Backend / BaaS:** Supabase (Auth, PostgreSQL con RLS, Storage).
- **Hosting y CI/CD:** Netlify conectado a la rama `main` de GitHub (`Juanswl/UnefaPlace`).

## 2. Archivos Críticos Intocables (NO modificar ni eliminar)
- **`public/_redirects`**: Contiene `/* /index.html 200` para el enrutamiento SPA en Netlify. Prohibido borrarlo.
- **`index.html`**: Contiene el script de limpieza (`MutationObserver`) que remueve nodos inyectados externos/badges en el `<body>`. No eliminar ni alterar ese `<script>`.
- **`src/index.css`**: Contiene reglas CSS de respaldo para ocultar elementos de atribución de Netlify. Mantener intactas.
- **Variables de entorno**: El proyecto depende estrictamente de `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. No renombrar ni hardcodear claves en el código fuente.

## 3. Reglas de Base de Datos (Supabase)
- **Esquema existente:** Respetar las tablas, relaciones y políticas RLS configuradas (`profiles`, `posts`, `comments`, `likes`, `saved_posts`, `reports`, y el rol `is_admin`).
- **Prohibido inventar columnas:** Antes de escribir o alterar cualquier consulta en `src/services/`, verificar los nombres exactos de columnas y tablas que ya se usan en el proyecto.
- **Storage:** Al eliminar una publicación con archivo multimedia adjunto, mantener la limpieza correspondiente en el bucket de Supabase Storage.

## 4. Convenciones de Código y Alcance
- **Ediciones quirúrgicas:** Modificar únicamente los archivos estrictamente necesarios para la tarea solicitada. No refactorizar ni reescribir componentes funcionales existentes si no se pide de forma explícita.
- **Funcionalidades core protegidas:** Preservar intactos el sistema de paginación del feed, el filtrado por carrera, el guardado de publicaciones, el sistema de reportes/moderación admin y el cooldown anti-spam de 15 segundos al publicar.
- **Planificación previa:** Antes de aplicar cambios en múltiples archivos, presentar un breve resumen de qué archivos se van a tocar y por qué.
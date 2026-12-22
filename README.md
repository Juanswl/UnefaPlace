# UnefaPlace


UnefaPlace es una plataforma social diseñada para la comunidad estudiantil de la **UNEFA**, permitiendo el intercambio de información, apuntes, noticias y un mercado interno, todo en un entorno moderno y responsivo.

---

## Características Principales

-   **Autenticación Completa:** Registro e inicio de sesión gestionado por Supabase Auth.
-   **Feed de Publicaciones:** Los estudiantes pueden compartir textos, imágenes y documentos PDF.
-   **Sistema de Interacción:** Likes y marcadores (guardados) con **Optimistic UI** para una experiencia fluida.
-   **Perfiles de Usuario:** Información detallada (carrera, semestre, biografía) y gestión de perfiles propios.
-   **Mensajes Directos (DM):** Bandeja de entrada (`/messages`) y chat 1-a-1 en tiempo real (`/messages/:conversationId`) sobre las tablas `conversations` y `messages` con RLS y Supabase Realtime, badge de no leídos en `Sidebar` y `BottomNav`, y botón *Enviar mensaje* en `Profile` y `PostDetail`.
-   **Mercado Estudiantil:** Categoría especial para compra/venta con contacto directo por DM o WhatsApp.
-   **Presencia en Tiempo Real:** Indicador de usuarios conectados.
-   **Buscador Global:** Filtrado de publicaciones por categorías y búsqueda de estudiantes.
-   **Diseño Responsive y Tema Oscuro:** Optimizado para móviles (Mobile-First) y vista de tres columnas en escritorio, con contraste global y soporte de autofill en modo oscuro (`src/index.css`).

---

## Stack Tecnológico

-   **Frontend:** React 19 + Vite.
-   **Estilos:** Tailwind CSS v4.
-   **Backend (BaaS):** Supabase (Base de datos PostgreSQL, Auth, Storage y Realtime).
-   **Iconografía:** Lucide React.
-   **Enrutado:** React Router DOM v7.

---

## Estructura del Proyecto

```text
src/
├── assets/         # Recursos estáticos (logos, imágenes).
├── components/     # Componentes reutilizables (Navbar, Sidebar, BottomNav, PostCard, Avatar, etc.).
├── context/        # Contextos globales (AuthContext, PresenceContext y ThemeContext).
├── lib/            # Clientes de servicios y constantes (Supabase client).
├── pages/          # Vistas principales (Home, Profile, PostDetail, Notifications, Messages, ChatView, Login, Register).
├── services/       # Lógica de comunicación con Supabase (authService, postService, notificationService, dmService, storageService).
└── utils/          # Funciones de ayuda y optimizadores.
```

---

## Configuración e Instalación

### Requisitos Previos
-   [Node.js](https://nodejs.org/) (versión 18 o superior recomendada).
-   Una cuenta en [Supabase](https://supabase.com/).

### Pasos

1.  **Clonar el repositorio:**
    ```bash
    git clone <url-del-repositorio>
    cd unefaplace
    ```

2.  **Instalar dependencias:**
    ```bash
    npm install
    ```

3.  **Configurar variables de entorno:**
    Crea un archivo `.env` en la raíz del proyecto y añade tus credenciales de Supabase:
    ```env
    VITE_SUPABASE_URL=tu_url_de_supabase
    VITE_SUPABASE_ANON_KEY=tu_clave_anon_de_supabase
    ```
    > **Nota para Git worktrees:** Como `.env` no se rastrea en Git, recuerda copiarlo manualmente en la raíz de cada worktree nuevo antes de ejecutar `npm run dev` o `npm run build`.

4.  **Iniciar el servidor de desarrollo:**
    ```bash
    npm run dev
    ```

---

## Moderación y Comunidad

El proyecto incluye un sistema de reportes comunitario donde los usuarios pueden reportar contenido inapropiado. Además, cuenta con roles básicos de administrador para la gestión y eliminación de publicaciones que incumplan las normas.

---

## Notas de Desarrollo

-   **Optimistic UI:** Se implementó en las interacciones de *likes* y *guardados* para asegurar que la interfaz responda instantáneamente mientras se procesa la solicitud en segundo plano.
-   **Manejo de Archivos:** Soporta la subida y visualización de imágenes y archivos PDF (ideal para guías y apuntes).
-   **Mensajes Directos y UX:** La capa de mensajería vive en `src/services/dmService.js` y las vistas en `src/pages/Messages.jsx` y `src/pages/ChatView.jsx` (con auto-scroll, lectura automática, bloqueo de doble envío y animaciones suaves en burbujas nuevas). Los ajustes globales de contraste en formularios y `:-webkit-autofill` en tema oscuro están centralizados en `src/index.css`.

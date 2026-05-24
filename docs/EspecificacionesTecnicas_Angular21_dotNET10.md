# Especificaciones Técnicas
## Aplicación Lector de Libros Digitales
### Angular 21 + .NET 10 | Estilo Kindle

> **Frontend:** Angular 21 (TypeScript) | **Backend:** ASP.NET Core Minimal APIs (.NET 10)

---

## 1. Visión General del Proyecto

Este documento define los aspectos técnicos para construir una aplicación web lectora de libros digitales similar a Kindle. Se adopta una arquitectura de dos capas bien separadas: Angular 21 como frontend SPA y ASP.NET Core (.NET 10) como backend API REST.

**Objetivo del Producto:** Permitir a los usuarios subir, organizar y leer libros digitales en formatos EPUB y PDF desde el navegador, con soporte para marcadores, resaltado de texto, progreso de lectura y configuración personalizada de visualización.

### 1.1 Por qué Angular 21 + .NET 10 y no todo en .NET

La decisión clave fue el módulo de lectura. Renderizar EPUB/PDF, capturar selecciones de texto para resaltados y controlar el scroll son operaciones que dependen directamente del DOM del navegador. TypeScript en Angular accede a estas APIs de forma nativa y directa. Blazor WebAssembly requeriría pasar por JSInterop para cada operación de este tipo, agregando latencia perceptible en la experiencia de lectura. El backend .NET 10 sigue siendo el motor de procesamiento, autenticación y persistencia.

### 1.2 Stack Tecnológico

| Capa | Tecnología | Responsabilidad principal |
|---|---|---|
| Frontend | Angular 21 (TypeScript) | Visor EPUB/PDF, UI de lectura, gestión de estado |
| Backend API | ASP.NET Core Minimal APIs (.NET 10) | Autenticación, parseo de libros, lógica de negocio |
| Base de datos | PostgreSQL + EF Core 10 | Usuarios, libros, marcadores, progreso, resaltados |
| Cache | Redis | Sesiones de lectura, posiciones, rendimiento de API |
| Almacenamiento | Azure Blob Storage / S3 | Archivos EPUB y PDF originales, portadas |
| Comunicación RT | SignalR (.NET) + WebSocket (Angular) | Sincronización de posición entre dispositivos |
| Contenedor | Docker + docker-compose | Despliegue consistente en todos los entornos |

---

## 2. Arquitectura de la Aplicación

### 2.1 Estructura de Proyectos

```
lector-libros/
  frontend/              ← Proyecto Angular 21
    src/app/
      core/              ← Servicios singleton: auth, api, storage
      features/          ← Módulos por funcionalidad: library, reader, auth
      shared/            ← Componentes y pipes reutilizables
  backend/               ← Solución .NET 10
    BookReader.Api          ← ASP.NET Core Minimal APIs
    BookReader.Domain       ← Entidades e interfaces
    BookReader.Application  ← Casos de uso y servicios
    BookReader.Infrastructure ← EF Core, storage, repositorios
```

### 2.2 Comunicación Frontend-Backend

| Mecanismo | Uso en la aplicación |
|---|---|
| HTTP REST (Angular HttpClient) | CRUD de libros, usuarios, marcadores, progreso, resaltados |
| SignalR Client (Angular) | Sincronización en tiempo real de posición entre dispositivos |
| HTTP Streaming | Carga progresiva del contenido HTML de capítulos EPUB |
| Multipart Form | Subida de archivos EPUB y PDF al servidor |

### 2.3 Contrato de API: OpenAPI / Swagger

El backend .NET 10 genera automáticamente la documentación OpenAPI gracias a `TypedResults` en Minimal APIs. A partir de ese contrato, el equipo de Angular puede:

- Generar tipos TypeScript automáticamente con herramientas como `openapi-generator` o `nswag`
- Mantener sincronizados los modelos de datos entre ambas capas sin duplicar código manualmente
- Usar el contrato como fuente de verdad en el proceso de CI/CD

---

## 3. Frontend con Angular 21

### 3.1 Arquitectura del Frontend

Se adopta la arquitectura moderna de Angular 21: standalone components, Signals para estado reactivo, y zoneless change detection. Se evita NgModules completamente en el proyecto nuevo.

**Principios de arquitectura Angular 21:**
- Sin NgModules: todos los componentes, directivas y pipes son standalone
- Signals como fuente de verdad del estado: `input()`, `output()`, `signal()`, `computed()`, `effect()`
- Zoneless: `ChangeDetectionStrategy.OnPush` en todos los componentes, sin Zone.js
- Nueva sintaxis de templates: `@if`, `@for`, `@switch`, `@defer` para carga lazy declarativa

### 3.2 Módulos Funcionales (Feature Modules)

| Feature | Ruta | Componentes principales |
|---|---|---|
| Auth | /login, /register | LoginComponent, RegisterComponent, AuthGuard |
| Library | /library | BookGridComponent, BookCardComponent, SearchBarComponent, UploadModalComponent |
| Reader | /read/:id | ReaderShellComponent, ChapterViewerComponent, TableOfContentsComponent, ToolbarComponent |
| Settings | /settings | ProfileComponent, PreferencesComponent |

### 3.3 Gestión de Estado con Signals

Angular 21 usa Signals como sistema reactivo principal. Se definen stores por dominio:

```typescript
// reader.store.ts — estado de la sesión de lectura
export class ReaderStore {
  currentBook    = signal<Book | null>(null);
  currentChapter = signal<number>(0);
  position       = signal<number>(0);
  highlights     = signal<Highlight[]>([]);
  settings       = signal<ReaderSettings>(defaultSettings);
  progress       = computed(() => calcProgress(this.currentChapter(), this.position()));
}
```

### 3.4 Lazy Loading con @defer

El módulo de lectura es el más pesado (incluye PDF.js). Se carga solo cuando el usuario abre un libro:

```html
@defer (when bookSelected()) {
  <app-reader [book]="book" />
} @placeholder {
  <app-book-skeleton />
} @loading (minimum 300ms) {
  <app-loading-spinner />
}
```

---

## 4. Módulo Central: Motor de Lectura

El motor de lectura es el componente más crítico del proyecto.

### 4.1 Arquitectura del Visor

El componente `ReaderShellComponent` actúa como contenedor que elige el visor correcto según el formato del libro:

```html
@if (book().format === 'epub') {
  <app-epub-viewer [book]="book()" />
} @else if (book().format === 'pdf') {
  <app-pdf-viewer [book]="book()" />
}
```

### 4.2 Visor EPUB

| Aspecto | Implementación recomendada |
|---|---|
| Renderizado de capítulos | El backend devuelve el HTML del capítulo. Angular lo inyecta en un `iframe` aislado para que el CSS del libro no afecte la app. |
| Paginación MVP | Scroll continuo por capítulos. El usuario navega via tabla de contenidos o flechas. |
| Selección de texto | `window.getSelection()` en TypeScript, listener en el iframe para capturar rangos de selección. |
| Resaltado persistente | Guardar `startOffset`, `endOffset` y `chapterId`. Al recargar, recrear el highlight via Range API. |
| CSS del libro | Sanitizar con DOMPurify antes de inyectar. Prefijar selectores del CSS del libro para que no escapen al iframe. |

### 4.3 Visor PDF

Para PDF se usa PDF.js, la librería estándar de Mozilla, integrada en el componente Angular:

- Instalar con: `npm install pdfjs-dist`
- Inicializar el worker de PDF.js apuntando al archivo del worker en assets
- Renderizar cada página en un elemento `canvas` dentro del componente Angular
- Implementar virtualización: solo renderizar las páginas visibles en pantalla más 1-2 de buffer
- La selección de texto en PDF usa la capa de texto que PDF.js genera sobre el canvas

### 4.4 Configuración de Lectura (ReaderSettings)

| Configuración | Implementación |
|---|---|
| Tamaño de fuente | CSS custom property `--reader-font-size` en el iframe. Signal en el store. |
| Familia de fuente | Listado de fuentes seguras: Georgia, Merriweather, Arial, OpenDyslexic. |
| Ancho de columna | `max-width` en el contenedor de texto: estrecho / medio / ancho. |
| Modo noche | Clase `.dark` en el host del iframe, variables CSS para fondo y texto. |
| Interlineado | CSS `line-height`: 1.4 / 1.6 / 1.8 controlado por variable CSS. |

---

## 5. Backend con ASP.NET Core (.NET 10)

### 5.1 Estructura del Backend

El backend sigue Clean Architecture. Los endpoints se definen con Minimal APIs agrupados por dominio:

```csharp
// Program.cs
var auth   = app.MapGroup("/api/auth");
var books  = app.MapGroup("/api/books").RequireAuthorization();
var reader = app.MapGroup("/api/reader").RequireAuthorization();

books.MapPost("/upload",             BooksHandlers.Upload);
books.MapGet("/{id}",                BooksHandlers.GetById);
reader.MapGet("/{id}/chapters/{n}",  ReaderHandlers.GetChapter);
reader.MapPut("/{id}/progress",      ReaderHandlers.SaveProgress);
```

### 5.2 CORS para Angular

Es obligatorio configurar CORS correctamente en el backend para que Angular pueda hacer peticiones:

```csharp
builder.Services.AddCors(options => options.AddPolicy("Angular", policy =>
    policy.WithOrigins("http://localhost:4200", "https://tudominio.com")
          .AllowAnyHeader()
          .AllowAnyMethod()
          .AllowCredentials()));

app.UseCors("Angular");
```

### 5.3 Pipeline de Procesamiento de Libros

Al subir un archivo, el backend ejecuta el siguiente pipeline de forma asíncrona:

1. Validar extensión (.epub, .pdf) y tamaño máximo (50MB recomendado)
2. Guardar el archivo original en Azure Blob / S3 con clave GUID
3. Encolar el procesamiento en un `IHostedService` o canal de `System.Threading.Channels`
4. Parsear metadata: título, autor, portada, ISBN (`VersOne.Epub` para EPUB, `PdfPig` para PDF)
5. Extraer y almacenar capítulos en base de datos para acceso rápido
6. Indexar texto de capítulos para búsqueda full-text en PostgreSQL
7. Notificar al cliente Angular via SignalR cuando el procesamiento termina

### 5.4 Endpoint de Contenido de Capítulo

```csharp
reader.MapGet("/{bookId}/chapters/{chapter}", async (
    int bookId, int chapter,
    ChapterService svc, ClaimsPrincipal user) =>
{
    var content = await svc.GetChapterHtml(bookId, chapter, user.GetUserId());
    return content is null ? Results.NotFound() : TypedResults.Ok(content);
});
```

---

## 6. Modelo de Base de Datos

### 6.1 Entidades Principales

| Entidad | Campos clave | Notas |
|---|---|---|
| Users | Id, Email, PasswordHash, CreatedAt, Settings (JSON) | Settings guarda preferencias de lectura como JSON de PostgreSQL |
| Books | Id, Title, Author, Format, FileKey, CoverId, Metadata (JSON) | FileKey apunta al archivo en Blob Storage |
| UserBooks | UserId, BookId, AddedAt, LastOpenedAt | Tabla de unión: biblioteca personal del usuario |
| ReadingProgress | UserId, BookId, ChapterId, Position, Percentage, UpdatedAt | Posición exacta dentro del capítulo |
| Bookmarks | Id, UserId, BookId, ChapterId, Position, Label, CreatedAt | Marcadores manuales del lector |
| Highlights | Id, UserId, BookId, ChapterId, StartOffset, EndOffset, Color, Note | Texto resaltado. Los offsets permiten recrear el Range en el DOM. |
| Chapters | Id, BookId, Index, Title, HtmlContent, TextContent | Capítulos procesados y almacenados para acceso rápido |

---

## 7. Autenticación y Seguridad

### 7.1 Flujo de Autenticación

- **Backend:** ASP.NET Core Identity para registro, login y reset de password
- **Backend:** Emite JWT (access token, 15 min) + Refresh token (7 días, almacenado en DB)
- **Angular:** Guarda el JWT en memoria (no en localStorage) para mayor seguridad
- **Angular:** Usa un `HttpInterceptor` para agregar el header `Authorization` a cada petición
- **Angular:** Implementa un `AuthGuard` con `canActivate` para proteger rutas privadas
- **Angular:** Al recibir un 401, intenta renovar el token antes de redirigir al login

### 7.2 Interceptor de Angular para JWT

```typescript
// auth.interceptor.ts
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthStore).accessToken();
  if (token) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }
  return next(req);
};
```

### 7.3 Reglas de Autorización en el Backend

| Endpoint | Regla |
|---|---|
| GET /api/reader/{id}/chapters/{n} | El libro debe estar en la biblioteca del usuario autenticado |
| POST /api/books/upload | Usuario autenticado, verificar cuota de almacenamiento |
| GET /api/reader/{id}/highlights | Solo el propio usuario accede a sus resaltados |
| PUT /api/reader/{id}/progress | Solo el propio usuario actualiza su progreso |
| GET /api/admin/* | Requiere rol Admin, proteger con `RequireAuthorization("Admin")` |

---

## 8. Sincronización en Tiempo Real

### 8.1 Integración SignalR en Angular

- Instalar el cliente: `npm install @microsoft/signalr`
- Crear un servicio singleton `ReaderSyncService` en Angular
- Conectar al hub al abrir un libro, desconectar al cerrar
- El hub del backend transmite solo al grupo del usuario autenticado (`GroupName = userId`)
- Enviar actualizaciones de posición con debounce de 2 segundos (no en cada scroll)

```typescript
// reader-sync.service.ts
const conn = new HubConnectionBuilder()
  .withUrl('/hubs/reader', { accessTokenFactory: () => this.token() })
  .withAutomaticReconnect()
  .build();

conn.on('PositionUpdated', (pos) => this.store.position.set(pos));
```

---

## 9. Rendimiento y Optimización

### 9.1 Estrategias de Cache

| Dato | Estrategia |
|---|---|
| HTML de capítulos procesados | Redis en el servidor. Angular hace cache en memoria por sesión. |
| Posición de lectura | Redis para lectura rápida. PostgreSQL como fuente de verdad. |
| Portadas de libros | HTTP Cache-Control + ETag. CDN en producción. |
| JWT del usuario | En memoria Angular (signal). Nunca en localStorage. |
| Assets de Angular | Build con hash en nombre de archivo para cache de larga duración. |

### 9.2 Optimizaciones Específicas del Visor

- Virtualizar páginas PDF: solo renderizar las visibles en pantalla
- Pre-cargar el siguiente capítulo EPUB en background mientras el usuario lee el actual
- Usar `IntersectionObserver` en Angular para detectar cuando el usuario llega al final del capítulo
- Debounce de 2 segundos en el guardado de posición de lectura
- Imágenes dentro del libro: lazy loading con `loading="lazy"` en el HTML del capítulo

---

## 10. Búsqueda de Texto en Libros

### 10.1 Búsqueda Global (en la biblioteca)

- Búsqueda por título, autor o ISBN: filtro en el componente Angular con Signal derivado
- Búsqueda en el contenido de todos los libros del usuario: endpoint en el backend con PostgreSQL full-text search

### 10.2 Búsqueda dentro del Libro Actual

- Angular maneja la búsqueda en el contenido HTML del capítulo actual en memoria
- Para buscar en todo el libro: llamada al backend que busca en la tabla `Chapters`
- El backend devuelve lista de coincidencias con `chapterId` y `offset` para navegación directa
- Angular navega al capítulo y hace scroll hasta el término encontrado

---

## 11. Infraestructura y Despliegue

### 11.1 Dockerización

```dockerfile
# Frontend Angular — build con Node, serve con Nginx
FROM node:22 AS builder
WORKDIR /app
COPY package*.json ./  &&  npm ci
COPY . .  &&  npm run build --prod

FROM nginx:alpine
COPY --from=builder /app/dist/browser /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
```

```dockerfile
# Backend .NET 10 — multi-stage
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS builder
WORKDIR /src  &&  COPY . .
RUN dotnet publish -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app  &&  COPY --from=builder /app .
ENTRYPOINT ["dotnet", "BookReader.Api.dll"]
```

### 11.2 Nginx para Angular SPA

La configuración de Nginx es crítica para que el router de Angular funcione correctamente al hacer refresh:

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

Sin esta configuración, al refrescar una página como `/read/123` el servidor devolvería un 404.

### 11.3 CI/CD Recomendado

| Etapa | Herramienta / Acción |
|---|---|
| Control de versiones | Git con GitFlow: main, develop, feature/*, hotfix/* |
| Build Angular | `npm run build --prod`, verificar bundle size con `ng build --stats-json` |
| Build .NET | `dotnet build` + `dotnet test` en pipeline |
| Tests Angular | `ng test` (Karma/Jest) + Playwright para E2E |
| Análisis de código | SonarCloud o ESLint + dotnet-format |
| Contenedores | Build de imágenes y push a registro (GHCR / Docker Hub) |
| Deploy staging | Auto-deploy en merge a develop |
| Deploy producción | Manual con aprobación desde main |

---

## 12. Estrategia de Testing

### 12.1 Frontend Angular

| Tipo | Herramienta y alcance |
|---|---|
| Unit tests de servicios | Jest + TestBed: AuthService, BookService, ReaderStore |
| Component tests | Angular Testing Library: ReaderShell, ChapterViewer, BookCard |
| Signal testing | TestBed con `fakeAsync` para validar cambios reactivos |
| E2E | Playwright: flujo completo de registro, subida de libro, apertura y lectura |

### 12.2 Backend .NET

| Tipo | Herramienta y alcance |
|---|---|
| Unit tests | xUnit + Moq: parsers EPUB/PDF, casos de uso, validaciones |
| Integration tests | WebApplicationFactory + Testcontainers (PostgreSQL real) |
| API contract tests | Verificar que los endpoints cumplen el contrato OpenAPI |

### 12.3 Flujos E2E Críticos a Cubrir

- Registro de nuevo usuario y login
- Subida de un archivo EPUB y espera a procesamiento completado
- Apertura del libro y navegación por capítulos
- Selección de texto y creación de un resaltado
- Cierre y reapertura del libro: verificar que la posición se restaura

---

## 13. Consideraciones Finales

### 13.1 Scope Recomendado para el MVP

- Registro, login y gestión de sesión con JWT
- Subida de libros EPUB y PDF
- Visor de lectura con scroll continuo por capítulos
- Marcadores básicos por capítulo
- Progreso de lectura guardado automáticamente
- Configuración de fuente, tamaño y modo noche

### 13.2 Riesgos Técnicos

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| CSS del libro EPUB conflictúa con Angular | Alta | Siempre renderizar en iframe aislado, nunca inyectar directamente |
| Rendimiento del visor PDF en libros largos | Media | Virtualizar páginas, solo renderizar las visibles con IntersectionObserver |
| CORS bloqueando Angular en desarrollo | Alta (común) | Configurar proxy en `angular.json` para desarrollo local |
| Sincronización SignalR: pérdida de conexión | Baja | Usar `withAutomaticReconnect()` y guardar posición en local como fallback |

### 13.3 Nota Legal

> ⚠️ **Advertencia legal:** La aplicación debe incluir en sus términos de servicio una cláusula que responsabilice al usuario por el contenido que sube. Solo deben permitirse libros sobre los que el usuario tenga licencia o sean de dominio público.

---

*Stack: Angular 21 | .NET 10 | PostgreSQL | Redis | Docker | SignalR*

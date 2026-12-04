# PMO PMI · Diwilo

Aplicación multiempresa para administrar proyectos, cronogramas, costos, método y riesgos. Se ejecuta en un Cloudflare Worker y guarda los datos en D1; la interfaz y la API se publican desde el mismo Worker.

## Arquitectura

- **Acceso:** correo y contraseña con PBKDF2-SHA256 (100.000 iteraciones), cookie `HttpOnly`, sesiones cuyo token se guarda como SHA-256, bloqueo después de cinco intentos y links de invitación de un solo uso.
- **Empresas y usuarios:** se crean y administran desde Diwilo Web mediante la clase RPC `Platform` (`/api/platform/*` no acepta solicitudes públicas).
- **Suscripciones:** `businesses.paid_until` es inclusiva; `NULL` significa sin límite. Al vencer, las consultas siguen disponibles y toda escritura del negocio responde 402.
- **Aislamiento:** cada tabla de información de negocio tiene `business_id`; el servidor lo obtiene de la sesión y nunca del cuerpo enviado por el navegador.
- **Interfaz:** HTML, CSS y JavaScript sin proceso de build; el Worker sirve los archivos estáticos y protege la API.

La base SQLite y los archivos Flask que existen en la carpeta local no forman parte del despliegue. Esta reconstrucción arranca con el esquema limpio de D1; no importa datos locales.

## Desarrollo local

```bash
npm install
npm run db:migrate:local
npm run dev
```

Abre `http://localhost:8787/admin/login`. Las llamadas mutables del navegador llevan el encabezado CSRF `x-app: 1`.

## Despliegue inicial

La base D1 `cdpmopmi` está configurada en `wrangler.jsonc`. En Cloudflare, configura el dominio personalizado `cdpmopmi.diwilo.com` para el Worker. Aplica la migración **antes** de publicar el código:

```bash
npm run db:migrate:remote
npx wrangler deploy
```

En Workers Builds, conecta `diwilotech/cdpmopmi`, rama `main`, y usa `npm run deploy`. El comando aplica primero las migraciones remotas pendientes y luego publica el Worker.

## Conectar con Diwilo Web

El Worker exporta el entrypoint `Platform` para que Diwilo Web gestione negocios y genere links de invitación sin una clave compartida. Después de desplegar esta app, agrega el binding `PMOPMI` → `cdpmopmi` con entrypoint `Platform`, registra `pmopmi` en el catálogo de apps de `worker/src/platform.js` de Diwilo Web y establece la URL pública `https://cdpmopmi.diwilo.com` en su configuración. La ruta de ingreso de la app es `/admin/login`.

La primera vez, un administrador crea el negocio en Diwilo Web y envía al propietario el link de invitación que devuelve la plataforma. El propietario define su contraseña desde ese link y entra con su correo.

## API de proyectos

- `GET /api/me`, `GET /api/dashboard`, `GET /api/config`
- `GET|POST /api/projects`; `GET|PATCH|DELETE /api/projects/:codigo`
- `GET /api/projects/:codigo/time`; `POST|PATCH|DELETE /api/projects/:codigo/tasks/:id` y `/links/:id`
- `GET|POST|PATCH|DELETE /api/projects/:codigo/methods`
- `GET|POST|PATCH|DELETE /api/projects/:codigo/risks`
- `GET|POST|PATCH|DELETE /api/projects/:codigo/costs`; `POST /financials`, `/cost-risks` y `/cost-requests`
- `GET|POST /api/team` (gestión interna para owner/admin)

Las rutas de escritura requieren sesión, pertenencia al negocio, `x-app: 1` y suscripción vigente.

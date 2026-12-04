# PMO PMI · Diwilo

PMO PMI es una app multiempresa de Diwilo para gestionar portafolios, cronogramas, costos, métodos y riesgos. Corre en Cloudflare Workers y usa D1; su shell, módulos y administración siguen el patrón de las apps Academia y Rotaract.

## Arquitectura

- `/` muestra el ingreso y las invitaciones; cada negocio tiene una dirección propia (`/<slug>`).
- El panel usa el shell común de Diwilo y carga las pantallas bajo `/staff/`.
- Diwilo Web crea negocios, administra propietarios y suscripciones y sincroniza los módulos por el entrypoint RPC `Platform`.
- `modulos.app.json` registra el módulo propio Proyectos y los centrales Finanzas, Marketing, Marca, IA y Dashboard. El Worker `diwilo-modulos` se conecta mediante el binding `MODULOS`.
- Cada registro de negocio se filtra por `business_id` tomado de la sesión. Al vencer la suscripción, las consultas siguen disponibles y las escrituras responden 402.
- El login e invitaciones requieren Cloudflare Turnstile. Los tokens de sesión e invitación solo se guardan como hashes.

La antigua app Flask y su SQLite local no forman parte del Worker. Se conserva `instance/database.db` como respaldo local, sin importar ni subir esos datos.

## Desarrollo local

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Abre `http://localhost:8787`. El archivo `.dev.vars.example` usa la clave de prueba de Turnstile; para producción crea un widget para el dominio de PMO PMI y configura `TURNSTILE_SITE_KEY` y el secreto `TURNSTILE_SECRET_KEY` en Cloudflare.

Pruebas:

```bash
npm test
npx wrangler deploy --dry-run
```

## Publicación en Cloudflare

La base D1 `cdpmopmi` y el binding `MODULOS` están declarados en `wrangler.jsonc`. Configura el dominio `cdpmopmi.diwilo.com` en Cloudflare. Antes del primer despliegue, aplica manualmente las migraciones remotas y configura el secreto de Turnstile:

```bash
npm run db:migrate:remote
npx wrangler secret put TURNSTILE_SECRET_KEY
npm run deploy
```

`npm run deploy` solo publica el Worker; no modifica D1. No se han aplicado migraciones remotas ni desplegado esta app.

En Diwilo Web, PMO PMI queda registrado con el binding `PMOPMI` → `cdpmopmi` y la URL `https://cdpmopmi.diwilo.com`. El cambio correspondiente está en `Diwilo Web Admin/worker/src/platform.js` y `Diwilo Web Admin/wrangler.jsonc`.

## API principal

- `GET /api/me`, `GET /api/proyectos/dashboard`, `GET /api/config`
- `GET|POST /api/projects`; `GET|PATCH|DELETE /api/projects/:codigo`
- `GET /api/projects/:codigo/time`; `POST|PATCH|DELETE` de tareas y enlaces
- `GET|POST|PATCH|DELETE` de métodos, riesgos y costos por proyecto
- `GET|POST /api/team` para owner/admin
- `/api/platform/*` para RPC de Diwilo Web; las llamadas HTTP públicas se rechazan

Las escrituras del navegador requieren sesión, `x-app: 1`, acceso al módulo y suscripción vigente.

# Big Cinema — Explorador de películas y series

Proyecto final de Programación Web (Unidad 4 — Parte I). El explorador desarrollado en **Vue.js 3** obtiene y persiste toda su información mediante un backend en **Node.js + Express** conectado a **PostgreSQL**. Ya no existen arreglos locales: catálogo, tráilers, usuarios, sesiones, favoritos, reseñas, compras y membresías viven en la base de datos relacional.

## Qué incluye

- Registro e inicio de sesión con contraseña cifrada (`crypto.scrypt` + sal aleatoria) y sesión en cookie `HttpOnly` + `SameSite=Lax`.
- Consulta, búsqueda insensible a mayúsculas y acentos (`unaccent` + `ILIKE`), y filtrado por tipo y género ejecutados en el servidor.
- Ficha técnica con tráilers por temporada.
- Compra simulada individual o por membresía mensual/anual con historial por usuario y control transaccional (`FOR UPDATE`).
- Reseñas de 1 a 5 estrellas (una por usuario y obra, editable y eliminable) con promedio y distribución.
- Favoritos persistidos por cuenta y aislamiento estricto de datos privados entre usuarios.
- Accesible desde otros dispositivos en la misma red local.

## Requisitos

- **Node.js** 18 o superior
- **PostgreSQL** 14 o superior (probado con PostgreSQL 18) con la extensión estándar `unaccent`

## Instalación y ejecución

1. Crea el archivo `.env` a partir de `.env.example` y coloca tus credenciales de PostgreSQL:

```bash
copy .env.example .env
```

2. Instala dependencias, crea e inicializa la base de datos dedicada `bigcinema`, y arranca el servidor:

```bash
npm install
npm run db:init
npm start
```

> `npm run db:init` crea la base de datos `bigcinema` si no existe (sin tocar ninguna otra base de datos de tu instancia) y ejecuta `database/01_esquema.sql` y `database/02_datos.sql`. Volver a correrlo reinicia las tablas de `bigcinema`.

También puedes ejecutar los scripts manualmente desde `psql` o **pgAdmin 4**:

```bash
psql -U postgres -c "CREATE DATABASE bigcinema;"
psql -U postgres -d bigcinema -f database/01_esquema.sql
psql -U postgres -d bigcinema -f database/02_datos.sql
```

Al iniciar el servidor verás las direcciones disponibles:

```text
Big Cinema conectado a PostgreSQL (bigcinema) en localhost:5432
  Este equipo:   http://localhost:3000
  En tu red:     http://192.168.x.x:3000
```

## Configuración (`.env`)

| Variable | Default | Uso |
|---|---|---|
| `PORT` | `3000` | Puerto HTTP del servidor Express |
| `DB_HOST` | `localhost` | Host de PostgreSQL |
| `DB_PORT` | `5432` | Puerto de PostgreSQL |
| `DB_NAME` | `bigcinema` | Nombre de la base de datos dedicada |
| `DB_USER` | `postgres` | Usuario de PostgreSQL |
| `DB_PASSWORD` | *(vacío)* | Contraseña del usuario de PostgreSQL |
| `DB_SSL` | `false` | Activar SSL si se conecta a un servidor remoto |

## Base de datos

- `database/01_esquema.sql` — habilita `unaccent` y crea las 10 tablas, claves primarias/foráneas, restricciones `CHECK`/`UNIQUE`, índices y la vista `vw_obras_resumen`.
- `database/02_datos.sql` — inserta 11 géneros, 37 obras, 101 tráilers y los 2 planes de membresía (Mensual y Anual).
- `database/diagrama-er.png` (y `.svg`) — diagrama entidad-relación actualizado para PostgreSQL.
- `docs/Entrega_T4_BigCinema.md` — documento breve listo para la entrega en Teams.

![Diagrama entidad-relación](database/diagrama-er.png)

| Tabla | Descripción |
|---|---|
| `generos` | Catálogo de géneros |
| `obras` | Películas y series (`FK` a `generos`) |
| `trailers` | Tráilers por temporada de cada obra (`FK` a `obras`) |
| `usuarios` | Cuentas registradas con correo único y hash `scrypt` |
| `sesiones` | Sesiones activas almacenando solo el hash SHA-256 del token |
| `favoritos` | Relación N:M entre `usuarios` y `obras` |
| `resenas` | Una reseña por usuario y obra, puntuación de 1 a 5 |
| `planes` | Planes de membresía (`Mensual` y `Anual`) |
| `compras` | Compra individual (`obra_id`) o membresía (`plan_id`), validada con `CHECK` |
| `membresias` | Vigencia generada por cada compra de plan (1:1 con `compras`) |

## Rutas HTTP

Todas las rutas responden JSON bajo `/api`. Las marcadas con 🔒 requieren sesión activa y operan exclusivamente con `req.usuario.id` obtenido desde la cookie `HttpOnly`, nunca con un ID enviado por el cliente.

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/auth/registro` | Registra un usuario e inicia sesión (`nombre`, `correo`, `contrasena`) |
| `POST` | `/api/auth/login` | Inicia sesión (`correo`, `contrasena`) |
| `POST` | `/api/auth/logout` | Cierra la sesión actual y elimina el token en BD |
| `GET` | `/api/auth/yo` | Devuelve el usuario autenticado (o `null`) |
| `GET` | `/api/generos` | Lista de géneros con conteo de obras |
| `GET` | `/api/obras` | Catálogo con búsqueda y filtros (`q`, `tipo`, `genero`, `orden`) |
| `GET` | `/api/obras/:id` | Detalle de obra con tráilers, reseñas, promedio y acceso del usuario |
| `PUT` | `/api/obras/:id/resena` 🔒 | Crea o actualiza tu reseña (`puntuacion` 1-5, `comentario`) |
| `DELETE` | `/api/obras/:id/resena` 🔒 | Elimina tu reseña |
| `GET` | `/api/favoritos` 🔒 | IDs de tus obras favoritas |
| `POST` | `/api/favoritos/:obraId` 🔒 | Agrega una obra a favoritos |
| `DELETE` | `/api/favoritos/:obraId` 🔒 | Quita una obra de favoritos |
| `DELETE` | `/api/favoritos` 🔒 | Vacía tu lista de favoritos |
| `GET` | `/api/planes` | Planes de membresía disponibles y métodos de pago simulados |
| `POST` | `/api/compras` 🔒 | Registra compra simulada (`tipo`, `obraId` o `planId`, `metodoPago`) |
| `GET` | `/api/compras` 🔒 | Historial de compras de la cuenta autenticada |
| `GET` | `/api/cuenta` 🔒 | Resumen de cuenta: membresía vigente, biblioteca y totales |

## Seguridad y validaciones

- **Consultas parametrizadas (`$1`, `$2`, ...)** en todas las operaciones con `pg`, evitando inyección SQL.
- **Validaciones en servidor** (`server/validacion.js`): formato de correo, longitud/complejidad de contraseña, puntuación 1–5, métodos de pago y tipos de compra.
- **Protección de contraseñas**: hash `crypto.scrypt` con sal aleatoria de 16 bytes y comparación en tiempo constante (`crypto.timingSafeEqual`).
- **Aislamiento entre cuentas**: todas las rutas privadas derivan el usuario de la sesión en BD (`bc_sesion`), impidiendo consultar compras, favoritos o datos de otros usuarios.
- **Integridad transaccional**: bloqueos `FOR UPDATE` en `POST /api/compras` para impedir compras duplicadas o inconsistencias en extensiones de membresía.

## Pagos de prueba y recuperación de contraseña

- El servidor exige los datos simulados del método seleccionado. Tarjeta de prueba: `4242 4242 4242 4242`, `12/99` y `123`. PayPal simulado: `demo@example.test`. Saldo de regalo: `CINE-DEMO`. Usa solo estos valores ficticios. El historial registra el método y la compra, sin guardar los datos introducidos.
- Para la demostración local, configura `RECUPERACION_DEMO=true` en `.env` y reinicia. **¿Olvidaste tu contraseña?** genera un código de prueba en la propia ventana para el correo registrado que indiques. La demostración solo está disponible con el servidor escuchando en la interfaz local. Su código caduca en 10 minutos, actualiza la contraseña de esa cuenta local al canjearse y cierra sus sesiones anteriores. Actívala únicamente en una base de demostración. Si usas otra instancia de la aplicación para el teléfono en la misma red, `RECUPERACION_DEMO_CANJE_RED=true` permite canjear en esa instancia los códigos generados en la PC. La instancia de red no muestra códigos de recuperación.
- Para la recuperación real, configura `RECUPERACION_DEMO=false` y completa `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER` y `SMTP_PASSWORD` en `.env`. La opción **Enviar código por correo** entrega un código que caduca a los 15 minutos. Al canjearlo, el servidor actualiza la contraseña y cierra las sesiones anteriores.
- En bases de datos existentes, ejecuta una vez `database/03_recuperacion.sql` conectado a la base `bigcinema`. El esquema de una instalación nueva ya incluye esta columna.

# Big Cinema — Explorador de películas y series

Proyecto final de Programación Web (Unidad 4). El explorador que ya teníamos en Vue 3 ahora obtiene toda su información de un backend en **Node.js + Express** conectado a **SQL Server**. Ya no hay arreglos locales: catálogo, tráilers, usuarios, favoritos, reseñas, compras y membresías viven en la base de datos.

## Qué incluye

- Registro e inicio de sesión con contraseña cifrada (scrypt + sal) y sesión en cookie `HttpOnly`.
- Consulta, búsqueda y filtrado por tipo y género hechos en el servidor.
- Ficha técnica con tráilers por temporada.
- Compra simulada individual o por membresía mensual/anual, con historial por usuario.
- Reseñas de 1 a 5 estrellas: cada usuario deja una por obra y la puede editar o borrar. Se muestra el promedio y la distribución de calificaciones.
- Favoritos guardados por cuenta (se ven igual desde cualquier dispositivo).
- Se puede usar desde otros dispositivos de la misma red (celular, otra laptop).

## Requisitos

- Node.js 18 o superior
- SQL Server (probado con SQL Server 2022 Express, instancia `.\SQLEXPRESS`)
- ODBC Driver 17 u 18 for SQL Server (viene con SQL Server / SSMS)

## Instalación

```bash
npm install
npm run db:init
npm start
```

`npm run db:init` ejecuta `database/01_esquema.sql` y `database/02_datos.sql`. Ojo: borra y vuelve a crear las tablas, así que se pierden usuarios y compras de prueba.

También se pueden correr los scripts a mano desde SSMS o con sqlcmd:

```bash
sqlcmd -S .\SQLEXPRESS -E -f 65001 -i database/01_esquema.sql
sqlcmd -S .\SQLEXPRESS -E -f 65001 -i database/02_datos.sql
```

Al arrancar, el servidor muestra las direcciones donde se puede abrir:

```
Big Cinema conectado a BigCinema en .\SQLEXPRESS
  Este equipo:   http://localhost:3000
  En tu red:     http://192.168.1.113:3000
```

Desde otro dispositivo conectado al mismo Wi-Fi se abre la dirección "En tu red". Si no carga, hay que permitir Node.js en el Firewall de Windows.

## Configuración

Por defecto se conecta con autenticación de Windows a `.\SQLEXPRESS` y a la base `BigCinema`. Para cambiarlo se crea un archivo `.env` (hay un ejemplo en `.env.example`):

| Variable | Default | Uso |
|---|---|---|
| `PORT` | `3000` | Puerto HTTP |
| `DB_SERVER` | `.\SQLEXPRESS` | Servidor e instancia |
| `DB_NAME` | `BigCinema` | Nombre de la base |
| `DB_USER` / `DB_PASSWORD` | vacío | Si se llenan, usa autenticación SQL en vez de Windows (requiere TCP/IP habilitado) |
| `DB_PORT` | vacío | Puerto TCP cuando se usa autenticación SQL |
| `DB_ODBC_DRIVER` | `ODBC Driver 17 for SQL Server` | Driver ODBC para autenticación de Windows |

## Base de datos

- `database/01_esquema.sql` — crea la base, las tablas, llaves, restricciones, índices y la vista `vw_ObrasResumen`.
- `database/02_datos.sql` — géneros, 37 obras, 101 tráilers y los planes de membresía.
- `database/diagrama-er.png` (y `.svg`) — diagrama entidad-relación.

![Diagrama entidad-relación](database/diagrama-er.png)

| Tabla | Para qué sirve |
|---|---|
| `Generos` | Catálogo de géneros |
| `Obras` | Películas y series (FK a `Generos`) |
| `Trailers` | Tráilers por temporada de cada obra |
| `Usuarios` | Cuentas; el correo es único y la contraseña se guarda como hash |
| `Sesiones` | Sesiones activas; solo se guarda el SHA-256 del token |
| `Favoritos` | Relación N:M entre usuarios y obras |
| `Resenas` | Una reseña por usuario y obra, puntuación de 1 a 5 |
| `Planes` | Membresía Mensual y Anual |
| `Compras` | Compra individual (con `ObraId`) o de membresía (con `PlanId`), validado con un `CHECK` |
| `Membresias` | Periodo de vigencia generado por cada compra de plan (1:1 con `Compras`) |

## Rutas HTTP

Todas responden JSON bajo `/api`. Las marcadas con 🔒 necesitan sesión iniciada y siempre trabajan con el usuario de la sesión, nunca con un id enviado por el cliente.

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/auth/registro` | Crea la cuenta e inicia sesión. Body: `nombre`, `correo`, `contrasena` |
| POST | `/api/auth/login` | Inicia sesión. Body: `correo`, `contrasena` |
| POST | `/api/auth/logout` | Cierra la sesión actual |
| GET | `/api/auth/yo` | Usuario de la sesión (o `null`) |
| GET | `/api/generos` | Géneros con el total de obras |
| GET | `/api/obras` | Catálogo. Query opcional: `q`, `tipo` (`Película`/`Serie`), `genero`, `orden` (`archivo`, `calificacion`, `comunidad`, `anio-desc`, `anio-asc`, `titulo-asc`) |
| GET | `/api/obras/:id` | Detalle con tráilers, reseñas, promedio y, si hay sesión, si el usuario ya tiene acceso |
| PUT | `/api/obras/:id/resena` 🔒 | Crea o actualiza tu reseña. Body: `puntuacion` (1-5), `comentario` |
| DELETE | `/api/obras/:id/resena` 🔒 | Borra tu reseña |
| GET | `/api/favoritos` 🔒 | Ids de tus favoritos |
| POST | `/api/favoritos/:obraId` 🔒 | Agrega a favoritos |
| DELETE | `/api/favoritos/:obraId` 🔒 | Quita de favoritos |
| DELETE | `/api/favoritos` 🔒 | Vacía la lista |
| GET | `/api/planes` | Planes de membresía y métodos de pago simulados |
| POST | `/api/compras` 🔒 | Compra simulada. Body: `tipo` (`Individual`/`Membresia`), `obraId` o `planId`, `metodoPago` |
| GET | `/api/compras` 🔒 | Tu historial de compras |
| GET | `/api/cuenta` 🔒 | Resumen: membresía vigente, obras compradas, totales |

## Seguridad

- Todas las consultas usan parámetros (`request.input`) — no se concatena texto del usuario en el SQL.
- Validación de datos en el servidor (`server/validacion.js`): formato de correo, longitud y complejidad de contraseña, rango de puntuación, tipo de compra, etc.
- Contraseñas con `crypto.scrypt` y sal aleatoria; comparación con `timingSafeEqual`.
- Cookie de sesión `HttpOnly` + `SameSite=Lax`, con expiración de 7 días.
- Límite de intentos de inicio de sesión y de registros por IP.
- No se pueden comprar dos veces la misma obra ni comprarla si una membresía vigente ya la incluye (se valida dentro de una transacción).

## Estructura

```text
explorador-peliculas/
├── index.html
├── Imagenes/                 pósters
├── database/                 scripts SQL y diagrama
├── server/
│   ├── index.js              servidor Express
│   ├── config.js             variables de entorno
│   ├── db.js                 conexión a SQL Server
│   ├── seguridad.js          hash, tokens y cookies
│   ├── validacion.js         validaciones del servidor
│   ├── middleware/sesion.js
│   ├── servicios/acceso.js
│   ├── rutas/                auth, obras, favoritos, compras
│   └── scripts/inicializarBD.js
└── src/
    ├── api.js                cliente fetch()
    ├── app.js                instancia raíz de Vue
    ├── components/           tarjetas, filtros, ficha, reseñas, login, compra, cuenta
    └── styles/
```

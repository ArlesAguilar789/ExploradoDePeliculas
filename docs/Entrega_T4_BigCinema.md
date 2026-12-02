# Proyecto Final — Parte I (Unidad 4): Big Cinema

**Aplicación:** Explorador de películas y series (*Big Cinema*)  
**Stack:** Vue.js 3 (Frontend) · Node.js + Express 5 (Backend) · PostgreSQL (Base de datos relacional)

---

## 1. Requisitos previos

- **Node.js** 18 o superior
- **PostgreSQL** 14 o superior (probado en PostgreSQL 18) con extensión estándar `unaccent`

---

## 2. Configuración de la base de datos

El proyecto utiliza una base de datos dedicada llamada **`bigcinema`** con 10 tablas relacionales (`generos`, `obras`, `trailers`, `usuarios`, `sesiones`, `favoritos`, `resenas`, `planes`, `compras`, `membresias`) y la vista `vw_obras_resumen`.

### Opción A — Automática (recomendada)

1. Copia el archivo de ejemplo de variables de entorno:
   ```bash
   copy .env.example .env
   ```
2. Edita `.env` con las credenciales de tu instancia local de PostgreSQL:
   ```env
   PORT=3000
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=bigcinema
   DB_USER=postgres
   DB_PASSWORD=tu_contrasena
   DB_SSL=false
   ```
3. Instala las dependencias e inicializa la base de datos:
   ```bash
   npm install
   npm run db:init
   ```
   Este comando verifica si existe `bigcinema` (la crea automáticamente si no existe, sin alterar ninguna otra base de datos) y ejecuta `database/01_esquema.sql` y `database/02_datos.sql`.

### Opción B — Manual con `psql` o pgAdmin 4

```bash
psql -U postgres -c "CREATE DATABASE bigcinema;"
psql -U postgres -d bigcinema -f database/01_esquema.sql
psql -U postgres -d bigcinema -f database/02_datos.sql
```

---

## 3. Ejecución de la aplicación

```bash
npm start
```

Abrir en el navegador: **http://localhost:3000**

---

## 4. Principales rutas HTTP (`/api`)

Las rutas marcadas con 🔒 requieren sesión activa mediante cookie `HttpOnly` (`bc_sesion`) y operan únicamente sobre el usuario autenticado en el servidor.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `POST` | `/api/auth/registro` | Pública | Crea una cuenta validando datos, cifra la contraseña con `scrypt` + sal e inicia sesión |
| `POST` | `/api/auth/login` | Pública | Verifica credenciales con `timingSafeEqual` y abre sesión en BD |
| `POST` | `/api/auth/logout` | Pública | Invalida el token de sesión en PostgreSQL y limpia la cookie |
| `GET` | `/api/auth/yo` | Pública | Retorna los datos públicos del usuario con sesión activa o `null` |
| `GET` | `/api/generos` | Pública | Devuelve el catálogo de géneros y el total de obras por género |
| `GET` | `/api/obras` | Pública | Consulta y búsqueda del catálogo con filtros `q`, `tipo`, `genero` y `orden` |
| `GET` | `/api/obras/:id` | Pública | Devuelve la ficha detallada, tráilers por temporada, reseñas y estado de acceso |
| `PUT` | `/api/obras/:id/resena` | 🔒 Privada | Crea o actualiza la reseña (1 a 5 estrellas) del usuario autenticado |
| `DELETE` | `/api/obras/:id/resena` | 🔒 Privada | Elimina la reseña propia del usuario autenticado |
| `GET` | `/api/favoritos` | 🔒 Privada | Lista los IDs de obras guardadas en favoritos por el usuario |
| `POST` | `/api/favoritos/:obraId` | 🔒 Privada | Agrega una obra a los favoritos del usuario |
| `DELETE` | `/api/favoritos/:obraId` | 🔒 Privada | Quita una obra de los favoritos del usuario |
| `GET` | `/api/planes` | Pública | Lista los planes de membresía (`Mensual` y `Anual`) y métodos de pago simulados |
| `POST` | `/api/compras` | 🔒 Privada | Registra una compra simulada (`Individual` o `Membresia`) dentro de una transacción |
| `GET` | `/api/compras` | 🔒 Privada | Devuelve el historial de compras perteneciente únicamente al usuario autenticado |
| `GET` | `/api/cuenta` | 🔒 Privada | Devuelve el resumen de membresía vigente, biblioteca comprada y totales del usuario |

---

## 5. Medidas de validación y seguridad implementadas

- **Consultas SQL parametrizadas** (`$1`, `$2`, ...) en todos los endpoints mediante `pg`.
- **Validación en el servidor** (`server/validacion.js`) de correos, contraseñas (mínimo 8 caracteres con letras y números), rangos de puntuación, métodos de pago e IDs de ruta.
- **Hashing seguro de contraseñas** con `crypto.scrypt` + sal aleatoria; tokens de sesión almacenados como SHA-256.
- **Aislamiento entre cuentas**: el servidor nunca acepta un `usuarioId` desde el cliente; siempre usa el usuario verificado por la sesión en cookie `HttpOnly`.
- **Control de concurrencia**: transacciones SQL con bloqueo `FOR UPDATE` al registrar compras y extensiones de membresía.

---

## 6. Archivos de entrega para Teams

1. **Diagrama de la base de datos:** `database/diagrama-er.png` (y vector `database/diagrama-er.svg`)
2. **Script SQL de creación:** `database/01_esquema.sql` (y datos iniciales en `database/02_datos.sql`)
3. **Documento de instalación, configuración y rutas:** este archivo (`docs/Entrega_T4_BigCinema.md`)

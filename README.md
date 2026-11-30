# Sistema Web de Reservas de Citas

Proyecto 2 de Ingeniería Web · Grupo G0208

Rodrigo Gutiérrez Lazo · Luis Antonio Vila Meza · Grecia Kyara Vila Navarro

Una clínica, barbería u otro negocio de atención por turnos puede gestionar clientes, profesionales, servicios y citas desde una misma aplicación. Cada organización tiene su propio catálogo, agenda, cuentas y métricas. Los roles de demostración son administrador, recepcionista, profesional y cliente.

## Demostración local en Windows

Requiere Node.js 20 o superior, npm y los puertos 5000 y 5173 disponibles. En el primer arranque local o de pruebas, `mongodb-memory-server` puede descargar el binario de MongoDB. Usa una copia nueva destinada a la demostración, donde `backend/.local-mongo-data/` solo contendrá datos de prueba.

```powershell
git clone --branch mejoras-rubrica-final --single-branch https://github.com/RodrigoGutierrezLazo/iw-sistema-reservas-citas agenda-demo
Set-Location agenda-demo
npm ci --prefix backend
npm ci --prefix frontend

$env:NODE_ENV = 'development'
$env:DEMO_MODE = 'true'
$env:PORT = '5000'
$env:CORS_ORIGINS = 'http://localhost:5173'
$env:COOKIE_SECURE = 'false'
Remove-Item Env:MONGODB_URI -ErrorAction SilentlyContinue
npm run dev
```

Abre la [aplicación en Vite](http://localhost:5173/login). El [endpoint de salud vía proxy](http://localhost:5173/api/v1/health) debe indicar `connected` y `local-wiredtiger`. `npm run dev` inicia Express en el puerto 5000 y Vite en el 5173. En terminales separadas se usan `npm run dev:backend` y `npm run dev:frontend`.

En **Acceso rápido demo**, elige la organización y el perfil para completar el formulario con las credenciales públicas demo. La siguiente tabla identifica las cuentas.

| Organización | Administrador | Recepción | Profesional | Cliente |
|---|---|---|---|---|
| `clinica-aurora` | `admin@aurora.pe` | `recepcion@aurora.pe` | `dra.mendoza@aurora.pe` | `lucia.paredes@correo.pe` |
| `barberia-nordica` | `admin@nordica.pe` | `recepcion@nordica.pe` | `mateo.vega@nordica.pe` | `diego.salazar@correo.pe` |

El arranque en modo demo carga el catálogo y las dos organizaciones si corresponde. `npm run seed` es la alternativa manual con la misma configuración local. Para repetir el guion desde un estado inicial, usa otra carpeta de demostración.

## Configuración y verificaciones

| Variable | Uso |
|---|---|
| `NODE_ENV`, `DEMO_MODE` | La demo requiere `development`, `DEMO_MODE=true` y ausencia de URI externa. En producción se desactiva automáticamente. |
| `MONGODB_URI` | Producción requiere una URI de MongoDB, por ejemplo Atlas. En desarrollo sin URI se utiliza MongoDB local con WiredTiger y datos persistentes en `backend/.local-mongo-data/`. |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Producción exige un secreto propio y aleatorio de al menos 32 caracteres. En desarrollo puede usarse el secreto efímero por defecto. La caducidad predeterminada es de 8 horas. |
| `CORS_ORIGINS`, `COOKIE_SECURE`, `PORT` | Define el origen frontend y usa HTTPS en producción, donde la cookie se emite con `Secure`. El proxy de desarrollo usa el puerto 5000. |

Consulta [backend/.env.example](backend/.env.example). En producción se deben aprovisionar organizaciones, cuentas y políticas de rol con un mecanismo aprobado para ese entorno. Una base nueva de producción inicia vacía. Sirve el bundle React y la ruta `/api` bajo un origen HTTPS compatible con el cliente relativo.

```powershell
npm test
npm run build
git diff --check
```

Las pruebas de API inician su propio MongoDB temporal e ignoran cualquier URI externa. El script también ejecuta las pruebas de frontend con `node:test`. Vite genera `frontend/dist` por defecto. `npm start` inicia solamente Express. La [verificación final](docs/VERIFICACION_FINAL.md) registra qué casos se ejecutaron y su resultado.

## Arquitectura

```text
React + Vite → /api/v1 en Express → middleware JWT, tenant y RBAC
             → Controller → Service → Repository → Mongoose → MongoDB
```

El controller traduce la petición y la respuesta HTTP. El service aplica permisos y reglas, por ejemplo disponibilidad, solapamiento y transiciones. El repository limita las consultas al `tenantId` autenticado y accede a MongoDB. `container.js` crea las dependencias y los DTO presentan UUID públicos. FullCalendar consulta el período visible y Chart.js representa indicadores del período y la organización.

- [Guía de sustentación](docs/GUIA_SUSTENTACION.md)
- [Matriz de trazabilidad, rúbrica y limitaciones](docs/VERIFICACION_FINAL.md)
- [Requisitos C1 e índice de historias](docs/requisitos/Requisitos_Sistema_Web_Reservas_Citas.md)
- [Especificaciones OpenSpec](openspec/specs) y [cambio MVP archivado](openspec/changes/archive/2026-11-24-mvp-reservas-saas)
- [Reglas del repositorio](AGENTS.md) y [sistema de diseño](.impeccable.md)

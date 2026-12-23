<div align="center">

<img src="https://cdn.jsdelivr.net/gh/thiagoaffede/finanzas-pwa@main/docs/marca/pila-icono.png" width="96" height="96" alt="Ícono de Pila: tres barras apiladas" />

# pila

**Plata, facu y casa, en orden. Tus finanzas en pesos argentinos con la inflación en cuenta, más el estudio y el súper.**

Cuánto podés gastar hoy, qué vence esta semana, cuánto te queda de cada presupuesto,
qué cuotas pagás en los próximos meses, cuánto separar para ahorrar y si tu sueldo le gana a la inflación.
También lleva la facu (materias, correlativas, horarios y ritmo hasta el examen) y la casa (el súper del mes con precios y la mudanza).
Los índices (IPC, ICL) y las escalas de Comercio se actualizan solos desde las fuentes oficiales.
Se instala en el celu y en la compu como una app (PWA) y funciona sin conexión.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8?logo=tailwindcss&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/Neon-Postgres-00e699?logo=postgresql&logoColor=white)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel)
![PWA](https://img.shields.io/badge/PWA-instalable-5a0fc8?logo=pwa)

<img src="https://cdn.jsdelivr.net/gh/thiagoaffede/finanzas-pwa@main/docs/capturas/pila-tablero-compu.png" alt="Tablero «Tu día» en la compu" width="900" />

</div>

---

## En el celu

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/thiagoaffede/finanzas-pwa@main/docs/capturas/pila-inicio.png" alt="Inicio: cuánto podés gastar hoy" width="200" />
  <img src="https://cdn.jsdelivr.net/gh/thiagoaffede/finanzas-pwa@main/docs/capturas/pila-presupuesto.png" alt="Presupuesto y vencimientos" width="200" />
  <img src="https://cdn.jsdelivr.net/gh/thiagoaffede/finanzas-pwa@main/docs/capturas/pila-mi-plan.png" alt="Mi plan: cuánto separar el día de cobro" width="200" />
  <img src="https://cdn.jsdelivr.net/gh/thiagoaffede/finanzas-pwa@main/docs/capturas/pila-planificacion.png" alt="Objetivos y ahorro" width="200" />
</p>

<p align="center"><sub>Tu día · Presupuesto · Mi plan · Objetivos y ahorro</sub></p>

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/thiagoaffede/finanzas-pwa@main/docs/capturas/pila-estudio.png" alt="Estudio: tareas y próximas fechas" width="200" />
  <img src="https://cdn.jsdelivr.net/gh/thiagoaffede/finanzas-pwa@main/docs/capturas/pila-reporte.png" alt="Reporte mensual con inflación" width="200" />
  <img src="https://cdn.jsdelivr.net/gh/thiagoaffede/finanzas-pwa@main/docs/capturas/pila-mas.png" alt="Más: el resto de las secciones" width="200" />
</p>

<p align="center"><sub>Estudio · Reporte mensual · Más secciones</sub></p>

## Qué hace

### 📊 Día a día
- **Cuánto podés gastar hoy**: con la plata de tus cuentas hasta el próximo cobro, ya descontados vencimientos, cuotas y aportes a objetivos.
- **Movimientos**: gastos e ingresos cargados en segundos, siempre con la cuenta de donde sale la plata. Se pueden editar y borrar, y se cargan aunque no haya señal: se guardan y se sincronizan después.
- **Cuentas**: banco, billetera virtual, efectivo, tarjeta, en pesos o en dólares, cada una con su saldo.
- **Transferencias entre cuentas**: de la billetera al banco, retiros de efectivo, y compra o venta de dólares con el tipo de cambio de la operación. No cuentan como gasto ni como ingreso.
- **Gastos compartidos**: la parte que te deben y lo que ya te devolvieron.
- **Buscador y filtros**: buscá "Coto" o "Netflix" en todos los meses y filtrá por mes, cuenta, categoría o tipo.
- **Categoría automática**: aprende de lo que ya cargaste y reconoce comercios conocidos (YPF, Netflix, farmacia…).
- **Foto del ticket** en cada gasto (foto o PDF), para verla después.
- **Mercado Pago**: con `MP_ACCESS_TOKEN` (Access Token de producción de una aplicación de [Mercado Pago Developers](https://www.mercadopago.com.ar/developers/panel/app)) trae tus movimientos una vez por día o cuando tocás Actualizar. Quedan para revisar en Movimientos y recién ahí entran en tus cuentas.
- **Importar resumen o extracto**: el CSV o PDF de la tarjeta, el banco o Mercado Pago; marca los repetidos y las cuotas de compras anteriores, y revisás todo antes de cargarlo.
- **Modo oscuro**: automático según el celu o la compu, o elegido en Configuración.

### 🗓️ Presupuesto y vencimientos
- **Presupuesto mensual por categoría**, con aviso al llegar al 80 % y otro si te pasás.
- **Gastos fijos y suscripciones** (gimnasio, Netflix, seguro), con frecuencia mensual, trimestral o anual. Al pagar uno se crea el próximo.
- **Servicios** (EDES, Camuzzi, BVC, Personal): se cargan leyendo el PDF de la boleta, gratis.
- **"Lo pago más adelante"**: el gasto queda como vencimiento y no te descuenta plata hoy.
- **Cuotas de tarjeta** proyectadas a 12 meses, según el día de cierre y de vencimiento de cada tarjeta.
- **Avisos push** de cada vencimiento con los días de anticipación que elijas, a las 8 de la mañana.
- **Resumen semanal** los lunes: cuánto gastaste la semana pasada, contra tu promedio y en qué.

### 💼 Sueldo y alquiler
- **Estimador de sueldo** del convenio de Empleados de Comercio (CCT 130/75): antigüedad, presentismo, aportes y aguinaldo proporcional.
- **Escalas de Comercio automáticas**: se bajan solas de la circular que publica FAECYS después de cada paritaria, con todas las categorías y los meses del acuerdo, incluida la suma por única vez (que no suma antigüedad ni presentismo). En Configuración se ve qué circular está cargada y se puede actualizar a mano.
- **"Es mi sueldo"**: al cargar el cobro se precarga el estimado, y se guarda un historial de sueldos.
- **Recibos de sueldo** leídos desde el PDF, con el detalle línea por línea.
- **Alquiler**: el próximo aumento por ICL, IPC o porcentaje fijo, según el contrato.
- **Índices oficiales sin cargar nada**: el IPC mensual del INDEC (API de Series de Tiempo) y el ICL diario del BCRA se actualizan solos todos los días. El reporte y el ajuste del alquiler usan esos valores; también se pueden cargar a mano.

### 🧭 Mi plan
- **Reparto del sueldo 55 / 25 / 20**: necesarios (alquiler, servicios, cuotas, comida, transporte), gastos libres y ahorro, calculado sobre tu neto real. Los porcentajes se pueden cambiar.
- **"Separá $X el día que cobrás"**: el ahorro va primero. Ese día llega un aviso al celu con el monto, y el inicio lo muestra junto al próximo cobro.
- **Cómo venís este mes**: cada bloque con lo gastado contra lo planeado, y el ahorro proyectado a fin de mes con tu ritmo de gasto (a principio de mes usa el promedio de los meses anteriores).
- **Presupuesto sugerido por categoría**, ya descontados los fijos, que se aplica con un toque. Si el alquiler no entra, el faltante sale de los gastos libres y no del ahorro ni de la comida.
- **Semáforo**: peso del alquiler, de las cuotas, ahorro proyectado y meses de fondo de emergencia.
- **Fondo de emergencia**: meta de 3 meses de gastos necesarios (ideal 6), cuánto falta y un botón para crearlo como objetivo.
- **Tips según tu mes**: si te estás pasando, si tenés cuotas de más o si hay plata quieta en la cuenta perdiendo contra la inflación.

### 🎯 Planificación y ahorro
- **Objetivos** en pesos o en dólares, con aporte mensual y fecha meta.
- **Ahorro total** con los dólares valuados al tipo de cambio del día (MEP, oficial, blue, cripto o CCL), o a uno cargado a mano.
- **Flujo de caja a 6 meses**, que marca los meses ajustados.
- **Simulador de escenarios**, **contado vs. cuotas** con inflación, e **historial de precios**.

### 🎓 Estudio (ATI de la UNS)

- **Tus cursos con un botón:** los ATI de Matemática (20 temas del cuadernillo) y Análisis y Comprensión de Problemas (15 bloques con sus Tests de Seguimiento), con las fechas objetivo del plan de estudio y el calendario ATI (tutorías, inscripción, exámenes). También se pueden crear cursos a mano.
- **Ritmo hasta el examen:** cuántos temas quedan, cuántos días y cada cuánto hay que cerrar uno. Marca lo atrasado y reparte fechas parejas dejando días de repaso.
- **4 niveles de dominio por tema** (leído, con el material, a ciegas, lo explico) y la lista de temas flojos para la última semana.
- **Fechas con avisos al celular:** examen (7, 3 y 1 día antes), trámites, consultas y temas que vencen hoy. Resultado del examen y nueva fecha si no salió.
- **Calendario de Moodle sin contraseña:** se pega el link privado de *Exportar calendario* (iCal) y se sincroniza todos los días. También se puede subir un `.ics`.
- **Pomodoro** que suma minutos por curso, racha de días y gráfico de las últimas dos semanas.
- **Planilla de errores** para rehacer a ciegas, y **gastos de facultad** (categoría *Facultad*).

### 🛒 Hogar
- **Súper del mes**: los productos de siempre se arman solos en la lista, con precios de la Coope, ChangoMás y Carrefour Bahía.
- **Elegir por mí**: elige productos (equilibrado, lo más barato o primeras marcas) y te dice dónde conviene comprar: todo en un súper, por rubro o lo más barato de cada uno.
- **Mudanza**: lo que hay que comprar, lo que ya tenés y el presupuesto.

### 📈 Reporte mensual
- Ingresos, gastos y ahorro del mes, comparados con el mes anterior en pesos y descontada la inflación.
- **Poder adquisitivo**: cada mes llevado a pesos de hoy, para ver si la plata te rinde más o menos.
- Gastos por categoría con su variación real, y sueldos ajustados por IPC.

### 🔒 Tus datos
- **Backup completo** en un archivo (opcionalmente con los PDF y fotos), y **restauración** con revisión previa y doble confirmación. Si algo falla a mitad de camino, vuelve a como estaba.
- **Exportación a Excel** con 8 hojas (movimientos, servicios, cuotas, cuentas, transferencias, objetivos, sueldos y resumen mensual), y CSV compatible con Excel en español.
- **Backup automático en Google Drive**: todos los días sube el backup a una carpeta de tu Drive (guarda los últimos 30) y actualiza una planilla de Google Sheets con todos los datos para analizarlos. Se conecta desde Backup y exportar (ver [Backup en Google Drive](#backup-en-google-drive)).
- Aviso en el inicio si pasó más de un mes sin backup.
- Todo protegido con contraseña.

## Facturas por mail (Personal y BVC)

En **Movimientos → Facturas por mail** se guarda tu número de línea y se copia un script para
[Google Apps Script](https://script.google.com). Corre en tu Gmail cada hora: el mail de BVC trae el PDF
adjunto; el de Personal no, así que sigue el botón "Ver factura" (solo dentro de personal.com.ar).
La app toma de Personal solo lo de tu línea. Cada factura queda para revisar y no se carga hasta que la
confirmes. No necesita variables de entorno.

## Stack

| | |
|---|---|
| **App** | [Next.js 16](https://nextjs.org) (App Router, Server Components) + TypeScript |
| **UI** | Tailwind CSS v4, componentes propios estilo shadcn/ui, íconos [Lucide](https://lucide.dev), gráficos [Recharts](https://recharts.org) |
| **Datos** | PostgreSQL en [Neon](https://neon.tech) con [Drizzle ORM](https://orm.drizzle.team) y migraciones SQL |
| **Validación** | [Zod](https://zod.dev) en cada endpoint |
| **PWA** | Service worker propio (shell offline y cola de carga), manifest, Web Push con VAPID |
| **Lectura de PDFs** | [unpdf](https://github.com/unjs/unpdf) gratis, con lectura opcional por IA ([Claude](https://www.anthropic.com/claude)) para fotos |
| **Excel** | SpreadsheetML generado a mano y comprimido con [fflate](https://github.com/101arrowz/fflate), sin dependencias pesadas |
| **Tests** | [Vitest](https://vitest.dev) con [PGlite](https://pglite.dev) (Postgres en memoria con las mismas migraciones) |
| **Índices y escalas** | IPC de la [API de Series de Tiempo](https://datos.gob.ar/series) (INDEC), ICL de la [API del BCRA](https://www.bcra.gob.ar/BCRAyVos/catalogo-de-APIs-banco-central.asp) y escalas de Comercio desde las circulares de [FAECYS](https://www.faecys.org.ar) |
| **Estudio** | Calendario de Moodle leído desde su link iCal, sin guardar la contraseña |
| **Deploy** | [Vercel](https://vercel.com), con un cron diario para índices, escalas, Moodle y avisos |

## Lo que hace sola todos los días

Un cron de Vercel llama a `/api/cron/due-alerts` a las 8 de la mañana (hora argentina) y, en orden:

1. Actualiza el **IPC** (INDEC) y el **ICL** (BCRA).
2. Busca una **circular nueva de FAECYS** y, si la hay, carga las escalas.
3. Sincroniza el **calendario de Moodle**, si cargaste el link.
4. Manda los avisos push: **fechas de estudio**, **presupuesto** al 80 % o pasado, **día de cobro** y **vencimientos**.

Otro cron, a las 6 de la mañana, llama a `/api/cron/drive-backup` y sube el backup a Google Drive si está conectado.

Si el cron no corrió (por ejemplo, en local), al abrir Configuración o Sueldo y alquiler la app actualiza índices y escalas con más de 20 horas en segundo plano.

## Probarla en tu compu

Necesitás **Node 20 o más nuevo**.

```bash
git clone https://github.com/thiagoaffede/finanzas-pwa.git
cd finanzas-pwa
npm install
cp .env.example .env.local
npm run dev            # http://localhost:3000
```

Sin `DATABASE_URL` la app arranca con **datos de ejemplo** y no guarda nada: sirve para mirarla.
Para usarla en serio, conectá una base (abajo).

### Con base de datos

1. Creá un proyecto gratis en [Neon](https://neon.tech) y copiá la *connection string*.
   También sirve cualquier Postgres local.
2. Pegala en `DATABASE_URL` dentro de `.env.local` (ese archivo no se sube al repo).
3. Aplicá las migraciones con `npm run db:migrate`.
4. Entrá a **Configuración** y cargá:
   - tu puesto y categoría (las escalas de Comercio y los índices IPC e ICL se bajan solos);
   - en **Cuentas**, tus cuentas con su saldo.

### Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Tests (lógica financiera y repositorio contra Postgres en memoria) |
| `npm run typecheck` | Chequeo de tipos |
| `npm run lint` | ESLint |
| `npm run db:generate -- --name algo` | Genera una migración nueva a partir de `src/lib/db/schema.ts` |
| `npm run db:migrate` | Aplica las migraciones pendientes |
| `npm run db:studio` | Explorador de la base (Drizzle Studio) |

## Publicarla en Vercel

1. Importá el repo en [Vercel](https://vercel.com/new). Detecta Next.js solo.
2. En **Settings → Environment Variables** cargá las variables de abajo. Marcá las claves como *Sensitive*.
3. Deploy. El build (`vercel-build`) aplica las migraciones pendientes antes de compilar, así que
   cada cambio de base se publica solo.
4. Abrila en el celu y elegí **Agregar a inicio** (iPhone) o **Instalar app** (Android y compu).
   En iPhone, los avisos push funcionan solo con la app agregada a inicio.

### Variables de entorno

| Variable | | Para qué |
|---|---|---|
| `DATABASE_URL` | **obligatoria** | Conexión a Neon (o a cualquier Postgres). |
| `APP_PASSWORD` | **obligatoria** | La contraseña para entrar. Sin ella la app queda abierta. |
| `AUTH_SECRET` | recomendada | Texto largo al azar para firmar la sesión. Cambiarlo cierra todas las sesiones. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | para avisos | Claves de Web Push: `npx web-push generate-vapid-keys`. |
| `VAPID_SUBJECT` | para avisos | Tu mail (`mailto:...`) o la URL `https://` de la app. Apple rechaza dominios inventados. |
| `CRON_SECRET` | recomendada | Protege el cron diario de `vercel.json` (`/api/cron/due-alerts`, 8 a. m. hora argentina). Sin ella el cron no corre: ni índices, ni escalas, ni Moodle, ni avisos. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | para Drive | Cliente OAuth de Google para el backup automático en Drive. |
| `GOOGLE_REDIRECT_URI` | opcional | Fija la URL de vuelta de Google si no es `https://<tu app>/api/drive/callback`. |
| `ANTHROPIC_API_KEY` | opcional, paga | Lectura con IA de fotos de boletas y recibos. Sin ella, los PDF digitales se leen gratis. |
| `EXTRACTION_MODEL` | opcional | Modelo para esa lectura. |
| `DOLLAR_API_URL`, `DOLLAR_CACHE_MINUTES` | opcional | De dónde se toman las cotizaciones del dólar y cada cuánto se refrescan. |

Todas están documentadas, sin valores, en [`.env.example`](.env.example).
**Nunca subas credenciales al repo**: van en `.env.local` o en las variables de Vercel.

### Backup en Google Drive

Una sola vez, en [Google Cloud Console](https://console.cloud.google.com/) con tu cuenta de Google:

1. Creá un proyecto (por ejemplo, "Pila").
2. En **APIs y servicios → Biblioteca**, buscá **Google Drive API** y habilitala.
3. En **Google Auth Platform** (pantalla de consentimiento OAuth): tipo **Externo**, nombre de la app y tu mail. En **Acceso a datos** agregá el permiso `.../auth/drive.file`.
4. En **Público**, tocá **Publicar app** (pasarla a *En producción*). Si queda *En prueba*, Google corta el permiso a los 7 días. Con `drive.file` no hace falta verificación.
5. En **Clientes → Crear cliente**: tipo **Aplicación web**, y en *URI de redireccionamiento autorizados* poné `https://<tu app>.vercel.app/api/drive/callback`.
6. Copiá el ID y el secreto del cliente a Vercel como `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`, y volvé a desplegar.
7. En la app, **Más → Backup y exportar → Conectar Google Drive**. Google puede avisar que la app no está verificada: es tu propia app, tocá *Avanzado → Ir a…*.

La app sólo ve los archivos que crea (carpeta *Finanzas - backups*), no el resto de tu Drive. El permiso no entra en el backup.

## Cómo está armada

```
src/
├── app/(app)/          Pantallas: inicio, movimientos, presupuesto, planificación, mi plan,
│                       estudio, hogar, reporte, sueldo y alquiler, calculadoras, backup, configuración
├── app/api/            API REST (todas detrás del login), cron diario, export y backup
├── proxy.ts            Pide sesión en páginas y API
├── components/         ui/ (base), brand/ (logo de Pila), forms/, charts/, dashboard/, layout/
└── lib/
    ├── finance/        Lógica pura y testeada: cuánto gastar, sueldo, alquiler, cuotas,
    │                   presupuesto, flujo de caja, reporte con inflación, mi plan (money-plan.ts)
    ├── data/           Repositorio (consultas Drizzle) y el contexto que alimenta las pantallas
    ├── db/             Esquema y conexión (Neon HTTP en producción, pg en local)
    ├── parsers/        Lectura de boletas, recibos y circulares de escalas de FAECYS
    ├── extraction/     Lectura opcional con IA
    ├── market/         Dólar con caché, IPC/ICL oficiales y sincronización de escalas FAECYS
    ├── study/          Estudio: ritmo, plantillas ATI, avisos y lectura del iCal de Moodle
    ├── backup.ts       Backup y restauración
    └── xlsx.ts         Generador de Excel
drizzle/                Migraciones SQL (se aplican en cada deploy)
public/sw.js            Service worker
docs/                   Reglas de negocio, capturas y el ícono de la marca
```

Decisiones de fondo:
- **Plata en centavos enteros** y fechas `YYYY-MM-DD`: nada de redondeos con decimales.
- **La lógica financiera es pura** (sin base ni red) y está cubierta por tests. Las pantallas solo arman datos y muestran.
- **Escalas e índices se actualizan solos**: escalas de Comercio desde las circulares de FAECYS, IPC del INDEC e ICL del BCRA. Ver [`docs/domain-rules.md`](docs/domain-rules.md).
- **Mi plan no guarda números aparte**: se calcula en cada visita con tus movimientos, cuentas y presupuesto; lo único que se guarda son los porcentajes si los cambiás.

## Seguridad

Es una app **de un solo usuario**: una contraseña protege páginas y API, y la sesión va en una cookie firmada.
Los datos viven en tu base de Neon. Las claves van solo en variables de entorno.

---

<p align="center"><sub>Hecha para uso personal en Argentina 🇦🇷</sub></p>

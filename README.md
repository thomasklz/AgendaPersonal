# Agenda personal

Aplicación web de agenda personal construida con React, TypeScript, Vite, CSS y Supabase. PostgreSQL en Supabase es la **única fuente de persistencia**; la interfaz mantiene en React Hooks solo estado temporal. No utiliza SQLite, Drift, LocalStorage, IndexedDB, almacenamiento offline ni motores de sincronización.

Permite registrarse e iniciar sesión con correo y contraseña; consultar la agenda por día; buscar, filtrar, crear, editar y eliminar actividades. Cada actividad tiene título, notas opcionales, fecha y hora de inicio, fin opcional, opción de día completo, categoría, prioridad (baja, media o alta) y estado (pendiente, en curso o completada).

La interfaz incluye vistas de **día**, **calendario mensual**, **historial** y **estadísticas**, además de listados de próximas actividades y vencidas. La búsqueda y los filtros por estado, categoría y prioridad se aplican sobre los datos cargados de Supabase. Las estadísticas se calculan con las actividades que coinciden con los filtros. **Exportar CSV** descarga esas mismas actividades filtradas. El tema claro/oscuro se guarda por usuario en Supabase, no en el navegador.

## Requisitos

- Node.js 20 o superior y npm.
- Un proyecto de [Supabase](https://supabase.com/).

## Configuración

1. Crea un proyecto en Supabase.
2. Para una instalación nueva, en **SQL Editor** ejecuta íntegramente [`supabase/schema.sql`](./supabase/schema.sql). Crea las tablas de actividades y preferencias, con sus políticas de Row Level Security (RLS). Si actualizas una instalación anterior, aplica únicamente las migraciones que le falten, en orden: [`20261125_phase1.sql`](./supabase/migrations/20261125_phase1.sql) para categoría/prioridad/estado y después [`20261125_phase3.sql`](./supabase/migrations/20261125_phase3.sql) para la preferencia de tema. No ejecutes las migraciones después de `schema.sql` en una instalación nueva. Revisa que RLS quede activado antes de ingresar datos reales.
3. En **Project Settings → API**, copia la URL del proyecto y la clave pública `anon`/`publishable`. **Nunca** uses la `service_role` en el frontend.
4. Copia `.env.example` a `.env.local` y completa las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
   Si ya existe un `.env` local con esos valores, puedes usarlo sin duplicar claves; mantenlo fuera de Git.
5. En **Authentication → URL Configuration**, agrega la URL local `http://localhost:5173` como Site URL y, si usas confirmación de correo, como URL de redirección permitida. Configura también el dominio de producción antes del despliegue.

```bash
npm install
npm run dev
```

Abre `http://localhost:5173`.

Para comprobar el empaquetado de producción:

```bash
npm run build
```

## Autenticación y datos

La aplicación usa Supabase Auth. Cada consulta de `public.agenda_items` y `public.user_preferences` se realiza con la sesión del usuario, y las políticas RLS restringen las filas a su propietario. La protección real de datos está en PostgreSQL/RLS, no en los filtros de la interfaz. La sesión de Auth permanece solo en memoria (`persistSession: false`), por lo que al recargar hay que volver a iniciar sesión; los datos y el tema elegido siguen en Supabase.

Si la confirmación por correo está habilitada en Supabase, la cuenta debe confirmar el enlace recibido antes de iniciar sesión. Para pruebas locales, usa una cuenta de prueba y verifica las opciones de correo del proyecto. No desactives RLS para resolver errores de acceso.

## Comprobación rápida

1. Registra dos usuarios distintos e inicia sesión con cada uno.
2. Crea una entrada con el primero y comprueba que el segundo no pueda verla, editarla ni eliminarla.
3. Recarga la página, vuelve a iniciar sesión y verifica que los datos se recuperen de Supabase.
4. Cierra sesión y comprueba que las entradas privadas no sigan visibles.

### Aceptación manual de vistas temporales (Fase 2)

Con una cuenta de prueba y datos reales en Supabase, crea actividades vencidas, de hoy y futuras, incluida una en otro mes. Verifica:

1. **Mes:** navega al mes anterior y siguiente; cada celda muestra su recuento y hasta dos títulos. Al seleccionar un día se abre su vista diaria.
2. **Historial:** muestra las actividades cuyo fin (o inicio, si no hay fin) ya pasó; las de día completo pasan al historial al terminar ese día.
3. **Próximas:** en la vista diaria se muestran hasta cinco actividades no completadas cuyo inicio es futuro, en orden cronológico.
4. **Vencidas:** en la vista diaria se muestran hasta cinco actividades no completadas cuyo fin (o inicio, si no hay fin) ya pasó. Una actividad de día completo vence al terminar ese día; al completarla deja de aparecer.
5. **Zona horaria:** comprueba una actividad próxima a medianoche en tu zona local y al menos un cambio de mes para detectar desplazamientos de fecha.

Estas comprobaciones requieren una instancia Supabase configurada; no equivalen a una prueba ejecutada en este repositorio.

### Aceptación manual de estadísticas, exportación y tema (Fase 3)

1. Cambia entre tema claro y oscuro, cierra sesión, vuelve a entrar y comprueba que se recupera la preferencia desde Supabase; entra con otro usuario y verifica que su tema es independiente.
2. Abre **Estadísticas** y compara total, completadas, tasa de finalización y vencidas con actividades de prueba. Aplica filtros y comprueba que las cifras cambian según las filas visibles por esos filtros.
3. Pulsa **Exportar CSV** con un filtro activo. Abre el archivo descargado y verifica encabezados, filas filtradas y texto con comas/comillas; comprueba que no incluye actividades de otro usuario.

Estas comprobaciones tampoco se han ejecutado con Supabase real en este entorno.

La aplicación requiere conexión a Supabase para guardar o cargar datos; no hay caché ni almacenamiento local persistente.

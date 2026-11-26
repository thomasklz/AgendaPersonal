# Estado de entrega — Fases 1, 2 y 3

## Comprobado en este entorno

- Proyecto React + TypeScript + Vite inicializado con CSS y dependencias de Supabase JS.
- `npm run build` ejecutado correctamente tras integrar Fase 3: TypeScript y empaquetado de Vite sin errores (Vite 7.3.8, 74 módulos).
- `npm run typecheck` terminó sin errores; `npm audit --audit-level=high` informó 0 vulnerabilidades.
- Vite inició en `http://127.0.0.1:5173/` y una solicitud HTTP devolvió `200 OK`.
- Se detectó un `.env` local con URL válida y clave pública no vacía (valores no mostrados). Antes de aplicar el esquema, la API respondió `404 PGRST205` para `public.agenda_items`.
- Con aprobación del usuario se ejecutó `supabase/schema.sql` en SQL Editor del proyecto **Agenda**; el editor mostró «Success. No rows returned». Table Editor muestra `agenda_items` y `user_preferences`, y la página de políticas muestra RLS activo y las cuatro políticas CRUD de `agenda_items` para `authenticated`.
- La API ahora reconoce ambas tablas; una consulta sin sesión devuelve `401 permission denied`, coherente con la revocación de acceso a `anon`. Todavía falta verificar operaciones con una sesión autenticada.
- Tras reportarse el error genérico al guardar, se volvió a comprobar `PGRST205` y la interfaz se corrigió para mostrar la acción necesaria en lugar de «No se pudo guardar la actividad». `npm run build` y `npm run typecheck` pasan después de la corrección.
- Cliente Supabase configurado para usar sesión de Auth solo en memoria (`persistSession: false`), sin LocalStorage ni IndexedDB.
- `supabase/schema.sql` define `public.agenda_items`, índice, validaciones de categoría/prioridad/estado/rango horario, trigger de actualización y políticas RLS por `auth.uid()` para lectura, inserción, edición y eliminación.
- `supabase/migrations/20261125_phase1.sql` permite actualizar una tabla anterior sin borrar entradas; no se usó porque se aplicó el esquema fresco.
- `supabase/schema.sql` incluye `public.user_preferences` con tema claro/oscuro y RLS por usuario. La migración `supabase/migrations/20261125_phase3.sql` añade esa tabla para instalaciones existentes; no se usó porque se aplicó el esquema fresco.
- Interfaz implementa registro, ingreso, salida y operaciones CRUD de actividades; incluye categoría, prioridad, estado, validación de formularios, navegación semanal, búsqueda, filtro y diseño responsive.
- Fase 2 agrega vista mensual con navegación entre meses y selección de día, historial y listados de próximas/vencidas; la búsqueda y los filtros por estado, categoría y prioridad se aplican a las vistas. El código se compiló, pero estas rutas de UI no se probaron con datos reales de Supabase.
- Fase 3 agrega tema claro/oscuro guardado en Supabase, estadísticas calculadas desde actividades filtradas y descarga CSV de filas filtradas. El CSV se genera como archivo temporal del navegador, sin almacenamiento persistente local. Compilación verificada; funcionamiento con Supabase real no verificado.

## Bloqueos y verificaciones pendientes

- El esquema remoto ya está creado. No se probaron Auth, CRUD ni RLS con usuarios reales; hace falta intentar guardar una actividad tras recargar e iniciar sesión.
- `DERCAS.md` está vacío; no contiene especificaciones adicionales verificables.
- Las pruebas manuales de aislamiento entre usuarios y el flujo de confirmación por correo requieren un proyecto Supabase configurado.
- Las pruebas manuales de mes, historial, próximas, vencidas y cambios de zona horaria están detalladas en `README.md` y siguen pendientes de ejecución con una cuenta y datos reales.
- Las pruebas manuales de persistencia/aislamiento del tema, cifras estadísticas y contenido CSV están detalladas en `README.md` y siguen pendientes de ejecución con datos reales.

## Ejecución local

Tras configurar Supabase siguiendo [`README.md`](./README.md), ejecuta `npm run dev` dentro de este directorio. La URL local verificada en esta sesión es `http://127.0.0.1:5173/` (salvo que Vite elija otro puerto).

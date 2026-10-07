# Cambios v1.4.0 · páginas legales y descarga de movimientos a Excel

Sin cambios de esquema.

## 1. Política de privacidad y Términos de uso

- Dos pantallas de solo lectura: `settings/privacy-policy` y `settings/terms` (`core/legal/LegalScreen`): título pequeño centrado, "Última actualización: …", introducción y secciones con encabezado y párrafos de 16 pt con 24 de interlineado; scroll con relleno inferior para la barra de pestañas; sin botón de aceptar.
- Contenido como datos en `features/settings/legalContent.ts` (fecha + secciones; el marcador `{{contacto}}` se sustituye por `EXPO_PUBLIC_SUPPORT_EMAIL`). Son **borradores**: ver `docs/legal-pendiente.md` (la nota NO aparece dentro de la app).
- `settings/privacy`: las filas de Legal navegan a esas pantallas (se eliminó la hoja "Documento en preparación").
- Añadidas a `screens-index` (como extras sin captura), `screens-status` y a las pruebas de rutas (37 pantallas navegables).

## 2. Descargar movimientos (reemplaza "Descargar datos")

- `settings/privacy`: "Descargar movimientos" (ícono `download`, "Obtén tus movimientos en Excel") abre `ExportSheet`: **Último mes** (por defecto), **Últimos 3 meses**, **Este año** y **Todo**, con "Descargar" (estado de carga y mensajes de error). Sin movimientos: "No hay movimientos en este periodo" y no se genera archivo. Se mantienen "Permisos de datos" y "Eliminar cuenta".
- **Decisiones de periodo (`features/export/period.ts`):** "Último mes" = los **últimos 30 días contados hasta hoy** (hoy − 29 días, hoy incluido; no un mes calendario). "3 meses" = desde el mismo día de hace 3 meses (con ajuste a fin de mes). "Este año" = desde el 1 de enero. "Todo" = sin inicio. Fin exclusivo = mañana 00:00 (todo el día de hoy entra). Hora local.
- **xlsx real sin módulos nativos:** `features/export/xlsx.ts` escribe el Office Open XML a mano y lo comprime con **`fflate`** (JS puro). Se eligió frente a SheetJS (≈ 1 MB) y exceljs (≈ 1,5 MB): solo hace falta ESCRIBIR dos hojas sencillas, y fflate pesa unos pocos KB. Peso añadido al bundle de producción (Hermes): **≈ +172 KB en iOS y +168 KB en Android** (incluye fflate, `expo-file-system`, `expo-sharing` y los textos legales; de 6.196 → 6.368 KB iOS y 6.396 → 6.564 KB Android).
- Hoja **Movimientos**: Fecha (AAAA-MM-DD hh:mm local), Tipo (Ingreso/Gasto), Descripción, Categoría, Cuenta, Monto (número con signo: ingresos +, gastos −, formato numérico con miles), Moneda. Encabezado en negrita, anchos razonables, fila de encabezado congelada. Hoja **Resumen**: periodo, nº de movimientos, total de ingresos, total de gastos y balance.
- Se guarda con `expo-file-system` (caché) y se comparte con `expo-sharing` (hoja nativa: Guardar en Archivos, AirDrop…). Nombre `Pigxel-movimientos-AAAA-MM-DD.xlsx`. Nunca incluye ids internos, tokens ni datos de otros usuarios (solo lo que devuelven los repositorios con RLS).
- **Lectura completa:** `transactions.list()` ahora pagina (1.000 por página, hasta 50.000 filas) cuando no se pide límite; antes quedaba truncado a 1.000. También beneficia a Actividad.
- `features/settings/exportData.ts` (copia JSON de "Descargar datos") queda en el código con sus pruebas, sin usarse en la interfaz.
- Texto de ayuda del límite actualizado a la lógica por compra (v1.2.0).

## Pruebas

Unitarias (rangos con bordes de mes/año/bisiesto, filas con signo y sin ids, resumen, firma `PK`, lectura del zip con las filas esperadas, escape de XML, textos legales y rutas) y `npm run test:export-flow` (repositorios reales: vacío, último mes vs. todo, filas, sin ids ni correos, resumen).

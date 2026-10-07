# Textos legales: BORRADORES pendientes de revisión

> **Atención:** la Política de privacidad y los Términos de uso de Pigxel (`src/features/settings/legalContent.ts`) son **BORRADORES** redactados a partir de lo que la app hace realmente. **Un asesor legal debe revisarlos antes de publicar la app en una tienda (App Store / Google Play).** Dentro de la app no se muestra esta nota.

## Qué hay que completar o validar

- **Ley aplicable y jurisdicción** (Términos › "Ley aplicable"): hoy dice `[país o jurisdicción por definir]`.
- **Correo de contacto:** se toma de `EXPO_PUBLIC_SUPPORT_EMAIL` (si no está definido, el texto dice "el correo de soporte de la app"). Define uno real antes de publicar.
- **Responsable del tratamiento de datos** (nombre/razón social del titular de la app): no figura en los textos; el asesor decidirá si debe incluirse.
- **Proveedor de infraestructura:** se nombra Supabase. Confirmar región del proyecto, encargado del tratamiento y transferencias internacionales según la normativa aplicable (p. ej. la ley de protección de datos de Costa Rica).
- **Plazos de conservación y borrado:** el texto dice que al eliminar la cuenta los datos se borran. Confirmar que la función de eliminación (`delete-account`, Edge Function que despliega el dueño del proyecto) está activa; si no, la afirmación no sería cierta.
- **Edad mínima, menores y consentimiento:** no se menciona; el asesor debe indicar si aplica.
- **Notificaciones:** los avisos son locales (no se envía nada desde un servidor); revisar si basta con lo descrito.
- **Datos de pago / transferencias:** la app no mueve dinero real; si eso cambia en el futuro, rehacer ambos textos.

## Cómo se editan

El contenido (fecha de "Última actualización", introducción y secciones) vive como datos en un solo archivo, `features/settings/legalContent.ts`; las pantallas `settings/privacy-policy` y `settings/terms` solo lo muestran (`core/legal/LegalScreen.tsx`). Al cambiar el texto, actualiza `updated`. Para traducir, duplica el objeto por idioma.

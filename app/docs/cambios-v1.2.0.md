# Cambios v1.2.0 · moneda, límite por compra y emoji en movimientos

## 1. Moneda: solo Colón y Dólar

- `CurrencyCode` = `'CRC' | 'USD'`; `lib/currency.ts` solo lista esas dos y expone `normalizeCurrency` (cualquier otro valor guardado, p. ej. EUR/GBP de versiones previas, se trata como CRC; `mappers.settingsFromRow` lo aplica al leer).
- `settings/currency`: "Moneda principal" arriba con check y "Otras monedas" con la restante. Nota: solo cambia el símbolo, no se convierten montos.
- La base de datos no cambia (el `check` de la columna sigue aceptando EUR/GBP; la app ya no los ofrece).

## 2. Límite = tope por compra

- `features/consult/calc.ts`: `limitStatus(amount, limit)` → `{ exceeds, over }` (igual al límite NO avisa; apagado, monto 0 o ausente nunca avisa). `computeConsult` devuelve `{ remaining, canAfford, exceeds, over }`. Se eliminó todo lo del periodo (`LimitStatus` antiguo, `LIMIT_NEAR_RATIO`, `spentInPeriod`, `remainingAfterLimit`).
- `getConsultContext` ya no consulta gastos del periodo; `TransactionRepository.getSpentInPeriod` se eliminó (interfaz, mock, Supabase y sus pruebas), porque quedó sin ningún uso.
- `settings/limit`: interruptor + monto con guardado automático; se quitó el selector Semanal/Mensual (la columna `limit_period` queda intacta y se sigue enviando el valor guardado). Ayuda: "Cuando una compra que consultes supere este monto, Consultar te avisará…".
- `consult`: siempre "Ahora mismo tienes" / "Te quedarán". Si la compra supera el límite: "Esta compra supera tu límite de ¢X" y "¢Y por encima" (rojo solo como texto de aviso). "Crear gasto" abre el formulario de gasto con el monto cargado. Se eliminó la línea "Con esto usarías el N %…".

## 3. Emoji propio en ingresos y gastos

- `CreateTransactionInput.icon?` y `createTransactionSchema.icon` (opcional, validado con `emojiSchema`).
- `add/income` y `add/expense` (`TransactionForm`): círculo tocable de emoji arriba (igual que Nueva cuenta), con emoji aleatorio precargado (`lib/randomEmoji.ts`: listas `income` y `expense`) cambiable. Nada se crea solo con el emoji.
- Lectura: `icon = transacción.icon ?? categoría.icon ?? 💰/💸`. En el mock, borrar una categoría conserva el emoji propio de sus movimientos.
- **Migración pendiente de aprobar:** `supabase/migrations/20261007000001_transaction_icon.sql` (`alter table public.transactions add column icon text` con `check` de 1–16 caracteres, nullable). **No se aplicó.** Mientras no exista la columna, el repositorio reintenta el insert sin `icon` (error `PGRST204`/`42703`) y la fila usa el emoji de su categoría; las pruebas contra Supabase detectan la columna y toleran ambos casos.

## Pruebas

Unitarias nuevas/actualizadas: monedas válidas y fallback, `limitStatus` (menor/igual/mayor, apagado, 0, ausente), `limitNotice`, selección aleatoria `income`/`expense`, mapeo de icono con y sin columna, `isMissingIconColumn`, esquema con emoji. `test:forms-flow` (emoji con/sin columna), `test:supabase-extra` (límite por compra) adaptados.

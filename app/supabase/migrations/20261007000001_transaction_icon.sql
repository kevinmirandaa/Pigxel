-- v1.2.0: emoji propio por movimiento (ingresos y gastos). Opcional: si es NULL la app usa el emoji de la
-- categoría (o 💰 / 💸 por defecto). Mismo largo que el resto de íconos (accounts/categories/goals/subscriptions).
-- PENDIENTE DE APROBACIÓN del dueño del proyecto: la app funciona sin esta columna (ignora el emoji propio).
alter table public.transactions
  add column if not exists icon text
  check (icon is null or char_length(icon) between 1 and 16);

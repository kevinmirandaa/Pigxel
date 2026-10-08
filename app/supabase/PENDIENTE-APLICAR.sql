-- Pigxel · SQL pendiente de aplicar (pégalo completo en Supabase › SQL Editor › New query › Run).
-- Es ADITIVO e idempotente: no borra ni cambia datos; se puede ejecutar más de una vez.

-- ═══ 1/2 · Emoji propio por movimiento ═══
-- v1.2.0: emoji propio por movimiento (ingresos y gastos). Opcional: si es NULL la app usa el emoji de la
-- categoría (o 💰 / 💸 por defecto). Mismo largo que el resto de íconos (accounts/categories/goals/subscriptions).
-- PENDIENTE DE APROBACIÓN del dueño del proyecto: la app funciona sin esta columna (ignora el emoji propio).
alter table public.transactions
  add column if not exists icon text
  check (icon is null or char_length(icon) between 1 and 16);

-- ═══ 2/2 · Respaldo y sincronización ═══
-- v1.9.0: columnas de sincronización (local primero). ADITIVA e idempotente: no borra ni cambia datos existentes.
-- La app funciona sin esta migración (solo local, sin respaldo en la nube); con ella respalda y sincroniza.

-- Marca de última modificación (la pone el servidor en cada UPDATE con el trigger existente) y borrado lógico.
alter table public.accounts      add column if not exists updated_at timestamptz not null default now();
alter table public.accounts      add column if not exists deleted_at timestamptz;
alter table public.categories    add column if not exists updated_at timestamptz not null default now();
alter table public.categories    add column if not exists deleted_at timestamptz;
alter table public.transactions  add column if not exists updated_at timestamptz not null default now();
alter table public.transactions  add column if not exists deleted_at timestamptz;
alter table public.subscriptions add column if not exists updated_at timestamptz not null default now();
alter table public.subscriptions add column if not exists deleted_at timestamptz;
alter table public.goals         add column if not exists updated_at timestamptz not null default now();
alter table public.goals         add column if not exists deleted_at timestamptz;

drop trigger if exists accounts_updated_at on public.accounts;
create trigger accounts_updated_at before update on public.accounts
  for each row execute function public.set_updated_at();
drop trigger if exists categories_updated_at on public.categories;
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
drop trigger if exists transactions_updated_at on public.transactions;
create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();
drop trigger if exists subscriptions_updated_at on public.subscriptions;
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();
drop trigger if exists goals_updated_at on public.goals;
create trigger goals_updated_at before update on public.goals
  for each row execute function public.set_updated_at();

-- Descarga incremental: filas modificadas desde la última marca.
create index if not exists accounts_sync_idx      on public.accounts      (user_id, updated_at);
create index if not exists categories_sync_idx    on public.categories    (user_id, updated_at);
create index if not exists transactions_sync_idx  on public.transactions  (user_id, updated_at);
create index if not exists subscriptions_sync_idx on public.subscriptions (user_id, updated_at);
create index if not exists goals_sync_idx         on public.goals         (user_id, updated_at);

-- Una categoría borrada (lógicamente) no debe impedir crear otra con el mismo nombre.
drop index if exists public.categories_user_name_uq;
create unique index categories_user_name_uq on public.categories (user_id, lower(name)) where deleted_at is null;

-- Los saldos ignoran movimientos y cuentas borrados.
create or replace view public.account_balances with (security_invoker = true) as
select a.id as account_id,
       a.user_id,
       (a.initial_amount + coalesce(sum(case t.type when 'income' then t.amount else -t.amount end), 0))::bigint as balance
from public.accounts a
left join public.transactions t on t.account_id = a.id and t.deleted_at is null
where a.deleted_at is null
group by a.id, a.user_id, a.initial_amount;

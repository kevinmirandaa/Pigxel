// Edge Function `delete-account`: borra la cuenta DEL USUARIO QUE LA LLAMA y, por las claves foráneas `on delete cascade`,
// todos sus datos (perfil, ajustes, cuentas, categorías, movimientos, suscripciones y objetivos).
// La service_role vive SOLO aquí (en el servidor, la inyecta Supabase): nunca va en la app.
// Despliegue: ver docs/produccion.md (panel de Supabase › Edge Functions, o `supabase functions deploy delete-account`).
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  const authorization = req.headers.get('Authorization');
  if (!authorization) return json({ error: 'No autorizado' }, 401);

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceKey) return json({ error: 'Configuración incompleta' }, 500);

  // 1) Quién llama: se valida el token del usuario (nunca se acepta un id enviado por el cliente).
  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) return json({ error: 'No autorizado' }, 401);

  // 2) Se borra SOLO a ese usuario; sus datos se eliminan en cascada.
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { error: deleteError } = await admin.auth.admin.deleteUser(data.user.id);
  if (deleteError) return json({ error: 'No pudimos eliminar la cuenta' }, 500);

  return json({ ok: true });
});

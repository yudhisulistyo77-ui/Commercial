// Browser -> Supabase Auth check -> Master check -> Auth admin API. The service key never leaves the server.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Max-Age': '86400',
};
function reply(status: number, data: unknown) {
  return new Response(JSON.stringify(data), {status, headers: {...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});
}
export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
  if (req.method !== 'POST') return reply(405, {ok: false, error: 'Gunakan POST.'});
  try {
    const bearer = req.headers.get('authorization') || '';
    if (!/^Bearer \S+$/i.test(bearer)) return reply(401, {ok: false, error: 'Masuk dengan akun aplikasi terlebih dahulu.'});
    const base = (Deno.env.get('SUPABASE_URL') || '').replace(/\/$/, '');
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const pub = Deno.env.get('SUPABASE_ANON_KEY') || req.headers.get('apikey') || '';
    if (!base || !service || !pub) return reply(503, {ok: false, error: 'Konfigurasi Supabase pada Edge Function belum lengkap.'});

    const callerHeaders = {apikey: pub, 'Content-Type': 'application/json', Authorization: bearer};
    const adminHeaders: Record<string, string> = {apikey: service, 'Content-Type': 'application/json'};
    if (service.startsWith('eyJ')) adminHeaders.Authorization = 'Bearer ' + service;
    // All permission decisions use the caller's own JWT, never fields from the request body.
    const rpc = (name: string, body: unknown) => fetch(base + '/rest/v1/rpc/' + name, {method: 'POST', headers: callerHeaders, body: JSON.stringify(body), signal: AbortSignal.timeout(15000)});
    const admin = (path: string, method: string, body?: unknown) => fetch(base + '/auth/v1/admin/users' + path, {method, headers: adminHeaders, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000)});

    const who = await fetch(base + '/auth/v1/user', {method: 'GET', headers: callerHeaders, signal: AbortSignal.timeout(15000)});
    if (!who.ok || !(await who.json())?.id) return reply(401, {ok: false, error: 'Sesi akun tidak valid atau sudah berakhir. Masuk kembali.'});
    const session = await rpc('commercial_auth_session_v58', {});
    if (!session.ok || (await session.json())?.role !== 'master') return reply(403, {ok: false, error: 'Hanya Master dapat mengelola akun.'});

    let input;
    try { input = await req.json(); } catch { return reply(400, {ok: false, error: 'Body JSON tidak valid.'}); }
    const password = input?.password;
    if (typeof password !== 'string' || password.length < 12 || password.length > 72) return reply(400, {ok: false, error: 'Password harus 12 sampai 72 karakter.'});

    if (input.action === 'password') {
      const list = await rpc('commercial_auth_users_v58', {});
      if (!list.ok) return reply(502, {ok: false, error: 'Daftar akun belum dapat dibaca.'});
      const users = await list.json();
      if (!Array.isArray(users) || !users.some((u: {user_id: string}) => u.user_id === input.user_id)) return reply(404, {ok: false, error: 'Akun tidak terdaftar di aplikasi ini.'});
      const changed = await admin('/' + encodeURIComponent(input.user_id), 'PUT', {password});
      if (!changed.ok) return reply(502, {ok: false, error: changed.status === 422 ? 'Password ditolak Supabase. Gunakan password lain yang lebih kuat.' : 'Password belum berhasil diganti (HTTP ' + changed.status + ').'});
      return reply(200, {ok: true});
    }

    if (input.action !== 'create') return reply(400, {ok: false, error: 'Aksi tidak dikenal.'});
    const email = String(input.email || '').trim().toLowerCase(), name = String(input.name || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, {ok: false, error: 'Email tidak valid.'});
    if (!name || name.length > 80) return reply(400, {ok: false, error: 'Nama harus 1 sampai 80 karakter.'});
    if (!['master', 'editor', 'viewer'].includes(input.role)) return reply(400, {ok: false, error: 'Peran tidak valid.'});
    const rule = input.rule ?? {};
    if (typeof rule !== 'object' || Array.isArray(rule)) return reply(400, {ok: false, error: 'Aturan akses tidak valid.'});

    const created = await admin('', 'POST', {email, password, email_confirm: true});
    if (!created.ok) return reply(created.status === 422 ? 409 : 502, {ok: false, error: created.status === 422
      ? 'Akun ditolak: email sudah terdaftar atau password kurang kuat. Jika email sudah ada, centang "Email sudah dibuat di Supabase Auth".'
      : 'Akun belum berhasil dibuat (HTTP ' + created.status + ').'});
    const id = (await created.json())?.id;
    if (!id) return reply(502, {ok: false, error: 'Supabase tidak mengembalikan ID akun.'});
    let reason = '';
    try {
      const saved = await rpc('commercial_auth_save_v58', {p_user_id: id, p_name: name, p_role: input.role, p_enabled: input.enabled !== false, p_rule: rule});
      if (saved.ok) return reply(200, {ok: true, user_id: id});
      reason = String((await saved.json().catch(() => ({})))?.message || '').slice(0, 200);
    } catch { reason = 'Koneksi ke database terputus.'; }
    // Remove only the account created by this request, so a retry starts clean.
    const removed = await admin('/' + encodeURIComponent(id), 'DELETE').then(r => r.ok, () => false);
    return reply(502, {ok: false, error: 'Hak akses belum tersimpan. ' + reason + (removed ? ' Akun dibatalkan, silakan coba lagi.' : ' Akun Auth masih ada; periksa di Supabase Auth.')});
  } catch (e) {
    console.error('commercial-users:', e instanceof Error ? e.message : String(e));
    return reply(503, {ok: false, error: 'Layanan akun belum dapat dihubungi. Coba lagi.'});
  }
}
Deno.serve(handler);

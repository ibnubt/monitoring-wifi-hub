// Cek hidup untuk penjaga di PC Hub (deploy/windows/jaga-hub.ps1) atau pemantau tim IT. Tanpa login, tanpa isi data.
import { json } from '@sveltejs/kit';
import { get } from '#lib/server/db.js';

export function GET() {
	try { get('select 1'); return json({ ok: true }, { headers: { 'cache-control': 'no-store' } }); }
	catch { return json({ ok: false }, { status: 503, headers: { 'cache-control': 'no-store' } }); }
}

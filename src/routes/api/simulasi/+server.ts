import { error, json } from '@sveltejs/kit';
import { PUTARAN } from '#lib/jadwal.js';
import { PRODUKSI } from '#lib/server/db.js';
import { need } from '#lib/server/guard.js';
import { SKENARIO, hentikan, mulai, resetDemo, type Skenario } from '#lib/server/sim.js';
import type { RequestEvent } from './$types.js';
export async function POST({ request, locals }: RequestEvent) {
	need(locals);
	if (PRODUKSI) error(404, 'Simulasi hanya ada di mode demo');
	const d = (await request.json().catch(() => ({}))) as { aksi?: string; putaran?: string; skenario?: string };
	if (d.aksi === 'henti') hentikan();
	else if (d.aksi === 'reset') resetDemo();
	else if (!PUTARAN.includes(d.putaran as never) || !Object.hasOwn(SKENARIO, d.skenario ?? '')) error(400, 'Pilihan simulasi tidak sesuai');
	else if (!mulai(d.putaran!, d.skenario as Skenario)) error(409, 'Simulasi lain masih berjalan');
	return json({ ok: true });
}

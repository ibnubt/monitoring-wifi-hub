import { fail } from '@sveltejs/kit';
import { hashPass } from '#lib/server/db.js';
import { need } from '#lib/server/guard.js';
import { statusRelay } from '#lib/server/relay.js';
import { batas, buatToken, gantiSandi, lantaiList, simpanBatas, tokenAsing } from '#lib/server/repo.js';
import type { PageServerLoadEvent, RequestEvent } from './$types.js';
export function load({ locals }: PageServerLoadEvent) { need(locals); return { batas: batas(), list: lantaiList(), asing: tokenAsing(), relay: statusRelay() }; }
export const actions = {
	async batas({ request, locals }: RequestEvent) {
		need(locals); const f = await request.formData(), n = (k: string) => Number(String(f.get(k) ?? '').replace(',', '.')), b = { unduh: n('unduh'), unggah: n('unggah'), sinyal: n('sinyal') };
		if (!(b.unduh >= 1 && b.unduh <= 10000 && b.unggah >= 1 && b.unggah <= 10000 && b.sinyal >= -100 && b.sinyal <= -20)) return fail(400, { err: 'Ada nilai di luar rentang yang wajar' });
		simpanBatas(b); return { ok: 'Batas disimpan' };
	},
	async token({ request, locals }: RequestEvent) {
		need(locals); const no = Number((await request.formData()).get('no')), token = Number.isInteger(no) ? buatToken(no) : null;
		return token ? { ok: `Token lantai ${no} dibuat`, token, no } : fail(404, { err: 'Lantai tidak ditemukan' });
	},
	async sandi({ request, locals }: RequestEvent) {
		const u = need(locals), f = await request.formData(), baru = String(f.get('baru') ?? '');
		if (baru.length < 10) return fail(400, { err: 'Kata sandi baru minimal 10 karakter' });
		return gantiSandi(u, locals.sid!, String(f.get('lama') ?? ''), hashPass(baru)) ? { ok: 'Kata sandi diganti' } : fail(400, { err: 'Kata sandi lama belum sesuai' });
	}
};

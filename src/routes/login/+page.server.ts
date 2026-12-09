import { fail, redirect } from '@sveltejs/kit';
import { DEMO_PASS, PRODUKSI } from '#lib/server/db.js';
import { alamat } from '#lib/server/pembatas.js';
import { login } from '#lib/server/repo.js';
import type { PageServerLoadEvent, RequestEvent } from './$types.js';

const aman = (n: string | null) => (n && /^\/(?![\/\\])/.test(n) ? n : '/');
export function load({ locals, url }: PageServerLoadEvent) {
	if (locals.user) redirect(303, aman(url.searchParams.get('next')));
	return { demo: !PRODUKSI, pass: PRODUKSI ? '' : DEMO_PASS };
}
const gagal = new Map<string, { n: number; sampai: number }>();
export const actions = {
	async default({ request, cookies, url, getClientAddress }: RequestEvent) {
		const f = await request.formData(), username = String(f.get('username') ?? '').slice(0, 60), pass = String(f.get('password') ?? '').slice(0, 200);
		const kunci = `${alamat(getClientAddress)}|${username}`, c = gagal.get(kunci), now = Date.now();
		if (c && c.n >= 8 && c.sampai > now) return fail(429, { username, err: 'Terlalu banyak percobaan. Coba lagi dalam 10 menit.' });
		const token = login(username, pass);
		if (!token) { gagal.set(kunci, { n: (c && c.sampai > now ? c.n : 0) + 1, sampai: now + 600_000 }); if (gagal.size > 5000) gagal.clear(); return fail(400, { username, err: 'Username atau kata sandi belum sesuai' }); }
		gagal.delete(kunci);
		cookies.set('sid', token, { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 14 * 86400 });
		redirect(303, aman(url.searchParams.get('next')));
	}
};

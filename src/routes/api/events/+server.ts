import { need } from '#lib/server/guard.js';
import { aliran, subscribe } from '#lib/server/events.js';
import type { RequestEvent } from './$types.js';

export function GET({ request, locals }: RequestEvent) {
	need(locals);
	let stop = () => {};
	const stream = new ReadableStream({
		start(c) {
			const send = (d: string) => { try { c.enqueue(`data: ${d}\n\n`); } catch { stop(); } };
			const unsub = subscribe((k) => send(JSON.stringify(k)));
			const ping = setInterval(() => { try { c.enqueue(': ping\n\n'); } catch { stop(); } }, 20000);
			stop = () => { aliran.delete(stop); unsub(); clearInterval(ping); try { c.close(); } catch { /* sudah tertutup */ } };
			aliran.add(stop);
			request.signal.addEventListener('abort', () => stop());
			c.enqueue(': terhubung\n\n');
		},
		cancel() { stop(); }
	});
	return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' } });
}

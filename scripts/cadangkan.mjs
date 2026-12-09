// Salinan database yang utuh tanpa menghentikan Hub: node scripts/cadangkan.mjs [folder-tujuan]
// Menyimpan 30 salinan terakhir. Jadwalkan sekali sehari (Task Scheduler di Windows, cron di Linux).
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
const sumber = join(process.env.DATA_DIR ?? 'data', 'hub.db'), ke = process.argv[2] ?? 'cadangan';
mkdirSync(ke, { recursive: true });
const nama = join(ke, `hub-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.db`);
const db = new DatabaseSync(sumber, { readOnly: true });
db.prepare('vacuum into ?').run(nama); db.close();
const lama = readdirSync(ke).filter((f) => /^hub-\d{12}\.db$/.test(f)).sort().slice(0, -30);
for (const f of lama) rmSync(join(ke, f));
console.log(`Cadangan dibuat: ${nama}${lama.length ? `, ${lama.length} salinan lama dihapus` : ''}`);

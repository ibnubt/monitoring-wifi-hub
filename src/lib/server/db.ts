// Database Mini PC Hub: SQLite bawaan Node, satu file di data/. Data contoh dan data sungguhan memakai file berbeda.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { LANTAI } from '#lib/jadwal.js';

export const PRODUKSI = process.env.MODE === 'produksi';
export const DEMO_PASS = 'demo123';
const DIR = process.env.DATA_DIR ?? 'data';
mkdirSync(DIR, { recursive: true });
export const db = new DatabaseSync(`${DIR}/${PRODUKSI ? 'hub' : 'demo'}.db`);
db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 4000;
create table if not exists users(id integer primary key, username text unique not null, pass text not null, nama text not null);
create table if not exists sessions(token text primary key, user_id integer not null, expires integer not null);
create table if not exists lantai(no integer primary key, token_hash text not null default '', terakhir integer);
create table if not exists hasil(tanggal text not null, putaran text not null, lantai integer not null, waktu integer not null, diterima integer not null, percobaan integer not null default 1, awal text,
  sinyal real, ping real, unduh real, unggah real, gagal_di text, primary key(tanggal, putaran, lantai));
create table if not exists setting(k text primary key, v text not null);
create index if not exists ix_hasil_diterima on hasil(diterima);
create index if not exists ix_hasil_lantai on hasil(lantai, tanggal, putaran);
create table if not exists kiriman(waktu integer not null, lantai integer, ip text not null, kode integer not null, pesan text not null);
create index if not exists ix_kiriman_waktu on kiriman(waktu);`);
export const all = <T>(sql: string, ...p: (string | number | null)[]) => db.prepare(sql).all(...p) as T[];
export const get = <T>(sql: string, ...p: (string | number | null)[]) => db.prepare(sql).get(...p) as T | undefined;
export const run = (sql: string, ...p: (string | number | null)[]) => db.prepare(sql).run(...p);
export function tx<T>(fn: () => T): T { db.exec('begin immediate'); try { const r = fn(); db.exec('commit'); return r; } catch (e) { db.exec('rollback'); throw e; } }
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');
export const tokenBaru = () => randomBytes(24).toString('base64url');
export function hashPass(p: string) { const salt = randomBytes(8).toString('hex'); return `${salt}:${scryptSync(p, salt, 32).toString('hex')}`; }
export function cekPass(p: string, s: string) { const [salt, h] = s.split(':'); return timingSafeEqual(scryptSync(p, salt, 32), Buffer.from(h, 'hex')); }
export const setting = (k: string) => get<{ v: string }>('select v from setting where k = ?', k)?.v;
// Kolom tambahan untuk database lama: IP LAN yang dilaporkan mini PC dan IP publik pengirim terakhir.
const kolom = new Set(all<{ name: string }>('pragma table_info(lantai)').map((c) => c.name));
for (const [k, t] of [['ip_lan', 'text'], ['ip_lan_at', 'integer'], ['ip_kirim', 'text']]) if (!kolom.has(k)) db.exec(`alter table lantai add column ${k} ${t}`);
export const simpanSetting = (k: string, v: string) => run('insert into setting(k, v) values(?, ?) on conflict(k) do update set v = excluded.v', k, v);

if (!get('select 1 from lantai limit 1')) {
	if (PRODUKSI && (process.env.ADMIN_PASSWORD ?? '').length < 10) throw new Error('MODE=produksi butuh ADMIN_PASSWORD minimal 10 karakter saat pertama dijalankan.');
	tx(() => { for (const n of LANTAI) run('insert into lantai(no) values(?)', n); run('insert into users(username, pass, nama) values(?, ?, ?)', 'ga', hashPass(PRODUKSI ? process.env.ADMIN_PASSWORD! : DEMO_PASS), 'Tim GA'); });
}

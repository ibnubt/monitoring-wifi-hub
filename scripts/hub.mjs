// Menjalankan Hub mode sungguhan (bukan demo). Pengaturan dibaca dari hub.env, lihat hub.env.contoh.
// Dipakai lewat `npm start`, jalan sama di Windows, Linux, dan macOS.
process.env.MODE ??= 'produksi';
await import('../build/index.js');

// Menjalankan hasil build dalam mode demo, hanya bisa dibuka dari komputer ini.
process.env.PORT ??= '5182';
process.env.HOST ??= '127.0.0.1';
process.env.ORIGIN ??= `http://localhost:${process.env.PORT}`;
console.log(`\nDashboard Monitoring WiFi (data contoh): ${process.env.ORIGIN}\n`);
await import('../build/index.js');

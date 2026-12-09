// Warna dan gaya grafik. Status: biru, kuning, merah PLN. Seri lantai memakai biru tua, biru muda, dan abu-abu.
export const C = { deep: '#075a72', blue: '#00a2e9', grey: '#97a2b0', ink: '#17212b', muted: '#667386', line: '#e3e9ef', ok: '#0878ad', cek: '#e8a400', gagal: '#e31e24', kosong: '#8f1216' };
export const FONT = "'Manrope Variable', Manrope, system-ui, sans-serif";
export const SERI = [C.deep, C.blue];
export const tooltip = { backgroundColor: '#fff', borderColor: C.line, borderWidth: 1, padding: [8, 11], confine: true, textStyle: { color: C.ink, fontFamily: FONT, fontSize: 12 }, extraCssText: 'border-radius:10px;box-shadow:0 6px 18px rgba(18,38,58,.12);' };
export const axis = { axisLine: { lineStyle: { color: C.line } }, axisTick: { show: false }, axisLabel: { color: C.muted, fontFamily: FONT, fontSize: 11 }, splitLine: { lineStyle: { color: '#eef2f6' } } };

/**
 * Perantara laporan: mini PC lantai -> Google Sheet ini -> Hub di kantor.
 * Dipasang sebagai Web App di Google Apps Script yang menempel di satu Google Sheet (Extensions > Apps Script).
 *
 * - Mini PC mengirim (POST) laporan JSON beserta "token"-nya. Token tidak disimpan, hanya hash SHA-256-nya, sama seperti di Hub.
 *   Perantara tidak tahu token mana yang sah. Hub yang memeriksa saat mengambil, dan mencatat penolakannya di Pengaturan.
 * - Hub mengambil (GET) laporan baru tiap menit dengan KUNCI_HUB. Laporan yang sudah diambil dan lebih tua dari 8 hari dihapus.
 * - Jam terima dicatat di sini. Hub memakainya untuk menilai tepat waktu.
 *
 * Script Properties yang wajib (Project Settings > Script Properties):
 *   KUNCI_HUB = kata sandi acak panjang, sama dengan RELAY_KUNCI di hub.env.
 * Deploy: Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone.
 */
const LEMBAR = 'laporan';
const SIMPAN_HARI = 8;
const MAKS_BARIS = 20000;
const MAKS_ISI = 8192;
const PER_HALAMAN = 500;

function doPost(e) {
  const isi = e && e.postData ? String(e.postData.contents || '') : '';
  if (!isi || isi.length > MAKS_ISI) return jawab({ ok: false, pesan: 'Laporan kosong atau terlalu besar' });
  let d;
  try { d = JSON.parse(isi); } catch (x) { return jawab({ ok: false, pesan: 'Format JSON tidak valid' }); }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return jawab({ ok: false, pesan: 'Format JSON tidak valid' });
  const token = typeof d.token === 'string' ? d.token : '';
  if (token.length < 20 || token.length > 200) return jawab({ ok: false, pesan: 'Token tidak ada atau tidak sesuai' });
  delete d.token;
  const kunci = LockService.getScriptLock();
  if (!kunci.tryLock(20000)) return jawab({ ok: false, pesan: 'Perantara sibuk, kirim ulang sebentar lagi' });
  try {
    const lb = lembar();
    if (lb.getLastRow() > MAKS_BARIS) return jawab({ ok: false, pesan: 'Perantara penuh karena Hub belum mengambil data' });
    const p = PropertiesService.getScriptProperties(), id = Number(p.getProperty('ID') || 0) + 1;
    p.setProperty('ID', String(id));
    lb.appendRow([id, Date.now(), 'h' + sha256(token), JSON.stringify(d)]);
    return jawab({ ok: true, id: id });
  } finally {
    kunci.releaseLock();
  }
}

function doGet(e) {
  const q = (e && e.parameter) || {}, benar = PropertiesService.getScriptProperties().getProperty('KUNCI_HUB') || '';
  if (benar.length < 20) return jawab({ ok: false, pesan: 'KUNCI_HUB belum diatur di Script Properties perantara' });
  if (q.kunci !== benar) return jawab({ ok: false, pesan: 'Kunci Hub salah. Samakan RELAY_KUNCI di hub.env dengan KUNCI_HUB di perantara.' });
  const setelah = Number(q.setelah || 0) || 0, lb = lembar(), n = lb.getLastRow() - 1;
  const data = n > 0 ? lb.getRange(2, 1, n, 4).getValues() : [], baris = [];
  let lagi = false;
  for (let i = 0; i < data.length; i++) {
    if (Number(data[i][0]) <= setelah) continue;
    if (baris.length >= PER_HALAMAN) { lagi = true; break; }
    baris.push({ id: Number(data[i][0]), waktu: Number(data[i][1]), token_sha256: String(data[i][2]), isi: String(data[i][3]) });
  }
  pangkas(lb, setelah);
  return jawab({ ok: true, baris: baris, lagi: lagi });
}

/** Hapus baris teratas yang sudah diambil Hub (id <= setelah) dan lebih tua dari SIMPAN_HARI. Dibaca ulang di dalam kunci. */
function pangkas(lb, setelah) {
  const kunci = LockService.getScriptLock();
  if (!kunci.tryLock(5000)) return;
  try {
    const n = Math.min(lb.getLastRow() - 1, 2000);
    if (n < 1) return;
    const atas = lb.getRange(2, 1, n, 2).getValues(), batas = Date.now() - SIMPAN_HARI * 86400000;
    let k = 0;
    while (k < atas.length && Number(atas[k][0]) <= setelah && Number(atas[k][1]) < batas) k++;
    if (k) lb.deleteRows(2, k);
  } finally {
    kunci.releaseLock();
  }
}

function lembar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let lb = ss.getSheetByName(LEMBAR);
  if (!lb) {
    lb = ss.insertSheet(LEMBAR);
    lb.appendRow(['id', 'diterima_ms', 'token_sha256', 'isi']);
    lb.setFrozenRows(1);
  }
  return lb;
}

function sha256(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function jawab(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

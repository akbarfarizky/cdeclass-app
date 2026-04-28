const { getDb } = require('../models/database');
const { getKasSummary } = require('../services/kasService');
const { currentMonth } = require('../utils/date');

const MONTH_LABELS = {
  '01': 'Januari',
  '02': 'Februari',
  '03': 'Maret',
  '04': 'April',
  '05': 'Mei',
  '06': 'Juni',
  '07': 'Juli',
  '08': 'Agustus',
  '09': 'September',
  10: 'Oktober',
  11: 'November',
  12: 'Desember'
};

function resolveKasMonth({ bulan, tahun }) {
  if (bulan && /^\d{4}-\d{2}$/.test(bulan)) return bulan;
  if (tahun && bulan) {
    return `${tahun}-${String(bulan).padStart(2, '0')}`;
  }
  return currentMonth();
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatPeriodLabel(period) {
  const [year, month] = period.split('-');
  return `${MONTH_LABELS[month] || month} ${year}`;
}

function formatStatus(status) {
  return status === 'sudah' ? 'Sudah Bayar' : 'Belum Bayar';
}

function tableRows(rows, emptyColspan, emptyText) {
  if (!rows.length) {
    return `<tr><td colspan="${emptyColspan}">${escapeHtml(emptyText)}</td></tr>`;
  }
  return rows.join('');
}

async function listKas(req, res) {
  const db = await getDb();
  const period = resolveKasMonth(req.query);
  const summary = await getKasSummary(db, period);
  res.json(summary);
}

async function updateStatusKas(req, res) {
  const { user_id, bulan, tahun, status } = req.body;
  const period = resolveKasMonth({ bulan, tahun });
  if (!user_id || !period || !['sudah', 'belum'].includes(status)) {
    return res.status(400).json({ message: 'user_id, bulan, dan status wajib valid.' });
  }

  const db = await getDb();
  await db.run(
    `INSERT INTO kas (user_id, bulan, status, updated_at)
     VALUES (?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(user_id, bulan) DO UPDATE SET
       status = excluded.status,
       updated_at = CURRENT_TIMESTAMP`,
    [user_id, period, status]
  );
  res.json(await getKasSummary(db, period));
}

async function createTransaksi(req, res) {
  const { jumlah, deskripsi } = req.body;
  const parsedJumlah = Number(jumlah);
  if (!Number.isFinite(parsedJumlah) || parsedJumlah < 0 || !deskripsi) {
    return res.status(400).json({ message: 'Data transaksi tidak valid.' });
  }

  const db = await getDb();
  const result = await db.run(
    'INSERT INTO transaksi (tipe, jumlah, deskripsi) VALUES (?, ?, ?)',
    ['keluar', Math.round(parsedJumlah), deskripsi]
  );
  const row = await db.get('SELECT * FROM transaksi WHERE id = ?', [result.lastID]);
  res.status(201).json(row);
}

async function exportKasExcel(req, res) {
  const db = await getDb();
  const period = resolveKasMonth(req.query);
  const summary = await getKasSummary(db, period);
  const periodLabel = formatPeriodLabel(period);
  const generatedAt = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
  const paidRows = summary.anggota.filter((row) => row.status === 'sudah');
  const unpaidRows = summary.anggota.filter((row) => row.status === 'belum');

  const statusRows = summary.anggota.map((row, index) => `
    <tr>
      <td>${index + 1}</td>
      <td>${escapeHtml(row.nama)}</td>
      <td>${escapeHtml(row.role)}</td>
      <td>${escapeHtml(formatStatus(row.status))}</td>
      <td style="mso-number-format:'0';">${row.status === 'sudah' ? summary.kas_per_orang : 0}</td>
    </tr>
  `);

  const transactionRows = summary.transaksi.map((row, index) => `
    <tr>
      <td>${index + 1}</td>
      <td>${escapeHtml(row.created_at || '-')}</td>
      <td>${escapeHtml(row.deskripsi)}</td>
      <td style="mso-number-format:'0';">${row.jumlah || 0}</td>
    </tr>
  `);

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; }
    h1, h2 { margin: 0 0 8px; }
    p { margin: 0 0 14px; }
    table { border-collapse: collapse; margin-bottom: 20px; width: 100%; }
    th, td { border: 1px solid #999; padding: 8px; vertical-align: top; }
    th { background: #d9ead3; font-weight: bold; }
    .title { background: #0f766e; color: #fff; font-size: 18px; font-weight: bold; }
    .section { background: #cfe2f3; font-weight: bold; }
    .number { mso-number-format:'0'; }
  </style>
</head>
<body>
  <table>
    <tr><td class="title" colspan="4">Laporan Kas Kelas RPS Co4</td></tr>
    <tr><td>Periode</td><td colspan="3">${escapeHtml(periodLabel)}</td></tr>
    <tr><td>Dibuat</td><td colspan="3">${escapeHtml(generatedAt)} WIB</td></tr>
  </table>

  <table>
    <tr><td class="section" colspan="2">Ringkasan</td></tr>
    <tr><td>Iuran per Orang</td><td class="number">${summary.kas_per_orang}</td></tr>
    <tr><td>Sudah Bayar</td><td class="number">${summary.lunas}</td></tr>
    <tr><td>Belum Bayar</td><td class="number">${summary.belum}</td></tr>
    <tr><td>Pemasukan Bulan Ini</td><td class="number">${summary.total_masuk}</td></tr>
    <tr><td>Pengeluaran Bulan Ini</td><td class="number">${summary.total_keluar}</td></tr>
    <tr><td>Saldo Bulan Ini</td><td class="number">${summary.saldo}</td></tr>
    <tr><td>Total Keseluruhan Kas</td><td class="number">${summary.total_keseluruhan_kas}</td></tr>
  </table>

  <table>
    <tr><td class="section" colspan="2">Rekap Nama</td></tr>
    <tr><td>Sudah Bayar</td><td>${escapeHtml(paidRows.map((row) => row.nama).join(', ') || '-')}</td></tr>
    <tr><td>Belum Bayar</td><td>${escapeHtml(unpaidRows.map((row) => row.nama).join(', ') || '-')}</td></tr>
  </table>

  <table>
    <tr><td class="section" colspan="5">Status Bayar</td></tr>
    <tr>
      <th>No</th>
      <th>Nama</th>
      <th>Role</th>
      <th>Status</th>
      <th>Nominal Dibayar</th>
    </tr>
    ${tableRows(statusRows, 5, 'Data status bayar belum ada.')}
  </table>

  <table>
    <tr><td class="section" colspan="4">Pengeluaran</td></tr>
    <tr>
      <th>No</th>
      <th>Tanggal</th>
      <th>Deskripsi</th>
      <th>Jumlah</th>
    </tr>
    ${tableRows(transactionRows, 4, 'Pengeluaran belum ada.')}
  </table>
</body>
</html>`;

  const filename = `laporan-kas-${period}.xls`;
  res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(`\ufeff${html}`);
}

module.exports = { listKas, updateStatusKas, createTransaksi, exportKasExcel };

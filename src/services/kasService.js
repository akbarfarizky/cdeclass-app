const { currentMonth } = require('../utils/date');

const MONTHLY_KAS_AMOUNT = 50000;

async function ensureKasRows(db, bulan = currentMonth()) {
  const users = await db.all('SELECT id FROM users ORDER BY id');
  for (const user of users) {
    await db.run(
      `INSERT INTO kas (user_id, bulan, status)
       VALUES (?, ?, 'belum')
       ON CONFLICT(user_id, bulan) DO NOTHING`,
      [user.id, bulan]
    );
  }
}

async function getKasSummary(db, bulan = currentMonth()) {
  await ensureKasRows(db, bulan);
  const rows = await db.all(
    `SELECT k.id, k.user_id, k.bulan, k.status, u.nama, u.phone, u.role
     FROM kas k
     JOIN users u ON u.id = k.user_id
     WHERE k.bulan = ?
     ORDER BY u.id`,
    [bulan]
  );
  const transaksi = await db.all(
    `SELECT *
     FROM transaksi
     WHERE substr(created_at, 1, 7) = ?
       AND tipe = 'keluar'
     ORDER BY created_at DESC, id DESC`,
    [bulan]
  );
  const pengeluaranBulanRow = await db.get(
    `SELECT
       COALESCE(SUM(jumlah), 0) AS total_keluar
     FROM transaksi
     WHERE substr(created_at, 1, 7) = ?
       AND tipe = 'keluar'`,
    [bulan]
  );
  const pengeluaranKeseluruhanRow = await db.get(
    `SELECT COALESCE(SUM(jumlah), 0) AS total_keluar
     FROM transaksi
     WHERE tipe = 'keluar'`
  );
  const semuaKasRow = await db.get(
    `SELECT COALESCE(SUM(CASE WHEN status = 'sudah' THEN 1 ELSE 0 END), 0) AS total_lunas
     FROM kas`
  );
  const lunasCount = rows.filter((row) => row.status === 'sudah').length;
  const kasMasukOtomatis = lunasCount * MONTHLY_KAS_AMOUNT;
  const totalMasukKeseluruhan = semuaKasRow.total_lunas * MONTHLY_KAS_AMOUNT;
  const totalKeluarBulan = pengeluaranBulanRow.total_keluar;
  const totalKeluarKeseluruhan = pengeluaranKeseluruhanRow.total_keluar;
  const saldo = kasMasukOtomatis - totalKeluarBulan;
  const totalKeseluruhanKas = totalMasukKeseluruhan - totalKeluarKeseluruhan;

  return {
    bulan,
    anggota: rows,
    lunas: lunasCount,
    belum: rows.filter((row) => row.status === 'belum').length,
    transaksi,
    kas_per_orang: MONTHLY_KAS_AMOUNT,
    kas_masuk_otomatis: kasMasukOtomatis,
    total_keseluruhan_kas: totalKeseluruhanKas,
    saldo,
    total_masuk: kasMasukOtomatis,
    total_keluar: totalKeluarBulan
  };
}

module.exports = { ensureKasRows, getKasSummary, MONTHLY_KAS_AMOUNT };

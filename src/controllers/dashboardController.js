const { getDb } = require('../models/database');
const { getKasSummary } = require('../services/kasService');
const { deleteExpiredJadwal } = require('../services/jadwalCleanupService');
const { formatDate, addDays, currentMonth } = require('../utils/date');

async function dashboard(req, res) {
  const db = await getDb();
  await deleteExpiredJadwal(db);
  const today = formatDate();
  const tomorrow = formatDate(addDays(new Date(), 1));
  const nextWeek = formatDate(addDays(new Date(), 7));

  const jadwalHariIni = await db.all(
    'SELECT * FROM jadwal WHERE tanggal = ? ORDER BY jam',
    [today]
  );

  const jadwalBesok = await db.all(
    'SELECT * FROM jadwal WHERE tanggal = ? ORDER BY jam',
    [tomorrow]
  );

  const tugasDeadline = await db.all(
    `SELECT t.*,
       COALESCE(ts.status, 0) AS status_user,
       (SELECT COUNT(*) FROM task_submissions x WHERE x.tugas_id = t.id AND x.status = 1) AS selesai_count
     FROM tugas t
     LEFT JOIN task_submissions ts ON ts.tugas_id = t.id AND ts.user_id = ?
     WHERE t.deadline BETWEEN ? AND ?
     ORDER BY t.deadline ASC, t.id ASC`,
    [req.session.user.id, today, nextWeek]
  );

  const kas = await getKasSummary(db, currentMonth());
  const announcement = await db.get(
    'SELECT id, message, created_at, updated_at FROM announcements ORDER BY created_at DESC, id DESC LIMIT 1'
  );
  const rescheduled = await db.all(
    `SELECT id, hari, mata_kuliah, tanggal, jam, sks, dosen, ruangan,
            previous_tanggal, previous_jam, previous_ruangan, rescheduled_at
     FROM jadwal
     WHERE is_rescheduled = 1
     ORDER BY datetime(rescheduled_at) DESC, id DESC
     LIMIT 6`
  );

  res.json({
    today,
    tomorrow,
    announcement,
    rescheduled: rescheduled.map((row) => ({
      id: row.id,
      hari: row.hari,
      mata_kuliah: row.mata_kuliah,
      tanggal: row.tanggal,
      jam: row.jam,
      sks: row.sks || '',
      dosen: row.dosen || '',
      tempat: row.ruangan || '',
      previous_tanggal: row.previous_tanggal || '',
      previous_jam: row.previous_jam || '',
      previous_tempat: row.previous_ruangan || '',
      rescheduled_at: row.rescheduled_at || ''
    })),
    jadwal_hari_ini: jadwalHariIni,
    jadwal_besok: jadwalBesok,
    tugas_deadline: tugasDeadline,
    kas: {
      bulan: kas.bulan,
      total_keseluruhan_kas: kas.total_keseluruhan_kas,
      lunas: kas.lunas,
      belum: kas.belum,
      nama_lunas: kas.anggota.filter((row) => row.status === 'sudah').map((row) => row.nama),
      nama_belum: kas.anggota.filter((row) => row.status === 'belum').map((row) => row.nama)
    }
  });
}

module.exports = { dashboard };

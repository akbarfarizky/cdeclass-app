const { getDb } = require('../models/database');
const { parseJadwalPdf } = require('../services/jadwalImportService');
const { deleteExpiredJadwal } = require('../services/jadwalCleanupService');

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function deriveHari(tanggal) {
  if (!tanggal) return '';
  const date = new Date(`${tanggal}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return DAY_NAMES[date.getDay()];
}

function normalizeTanggal(rawValue = '') {
  const value = String(rawValue || '').trim();
  if (!value) return '';

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const displayMatch = value.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!displayMatch) return '';

  const [, day, month, year] = displayMatch;
  return `${year}-${month}-${day}`;
}

function normalizeJamValue(payload = {}) {
  const normalizeTime = (value = '') => {
    const raw = String(value || '').trim();
    const shortMatch = raw.match(/^(\d):([0-5]\d)$/);
    if (shortMatch) return `0${shortMatch[1]}:${shortMatch[2]}`;
    return raw;
  };

  const start = normalizeTime(payload.jam_start);
  const end = normalizeTime(payload.jam_end);
  if (start && end) {
    return `${start}-${end}`;
  }

  return String(payload.jam || '')
    .trim()
    .replace(/\s*-\s*/g, '-');
}

function normalizeJadwalInput(payload = {}) {
  const tanggal = normalizeTanggal(payload.tanggal);
  const hari = deriveHari(tanggal);
  const tempat = String(payload.tempat || payload.ruangan || '').trim();

  return {
    hari,
    mata_kuliah: String(payload.mata_kuliah || '').trim(),
    tanggal,
    jam: normalizeJamValue(payload),
    sks: String(payload.sks || '').trim(),
    dosen: String(payload.dosen || '').trim(),
    tempat
  };
}

function validateJadwalInput(payload) {
  if (!payload.mata_kuliah || !payload.tanggal || !payload.jam) {
    return 'Mata kuliah, tanggal, dan waktu wajib diisi.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.tanggal)) {
    return 'Format tanggal harus dd-mm-yyyy.';
  }
  const timeMatch = payload.jam.match(/^((?:[01]\d|2[0-3]):[0-5]\d)-((?:[01]\d|2[0-3]):[0-5]\d)$/);
  if (!timeMatch) {
    return 'Waktu wajib memakai format 24 jam HH:MM, contoh 08:00-10:30.';
  }
  if (timeMatch[1] >= timeMatch[2]) {
    return 'Jam selesai harus lebih besar dari jam mulai.';
  }
  return null;
}

function serializeJadwal(row) {
  if (!row) return row;
  return {
    ...row,
    hari: row.hari || deriveHari(row.tanggal),
    sks: row.sks || '',
    dosen: row.dosen || '',
    tempat: row.ruangan || '',
    is_rescheduled: Boolean(row.is_rescheduled),
    previous_tanggal: row.previous_tanggal || '',
    previous_jam: row.previous_jam || '',
    previous_tempat: row.previous_ruangan || '',
    rescheduled_at: row.rescheduled_at || ''
  };
}

async function listJadwal(req, res) {
  const db = await getDb();
  await deleteExpiredJadwal(db);
  const rows = await db.all('SELECT * FROM jadwal ORDER BY tanggal ASC, jam ASC');
  res.json(rows.map(serializeJadwal));
}

async function createJadwal(req, res) {
  const payload = normalizeJadwalInput(req.body);
  const error = validateJadwalInput(payload);
  if (error) {
    return res.status(400).json({ message: error });
  }

  const db = await getDb();
  const result = await db.run(
    `INSERT INTO jadwal (hari, mata_kuliah, tanggal, jam, sks, dosen, ruangan)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [payload.hari, payload.mata_kuliah, payload.tanggal, payload.jam, payload.sks, payload.dosen, payload.tempat]
  );
  const row = await db.get('SELECT * FROM jadwal WHERE id = ?', [result.lastID]);
  res.status(201).json(serializeJadwal(row));
}

async function updateJadwal(req, res) {
  const { id } = req.params;
  const payload = normalizeJadwalInput(req.body);
  const error = validateJadwalInput(payload);
  if (error) {
    return res.status(400).json({ message: error });
  }

  const db = await getDb();
  const existing = await db.get('SELECT * FROM jadwal WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });

  const hasChanges = [
    existing.hari || deriveHari(existing.tanggal),
    existing.mata_kuliah,
    existing.tanggal,
    existing.jam,
    existing.sks || '',
    existing.dosen || '',
    existing.ruangan || ''
  ].join('||') !== [
    payload.hari,
    payload.mata_kuliah,
    payload.tanggal,
    payload.jam,
    payload.sks,
    payload.dosen,
    payload.tempat
  ].join('||');

  await db.run(
    `UPDATE jadwal
     SET hari = ?, mata_kuliah = ?, tanggal = ?, jam = ?, sks = ?, dosen = ?, ruangan = ?,
         is_rescheduled = ?,
         rescheduled_at = ?,
         previous_tanggal = ?,
         previous_jam = ?,
         previous_ruangan = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [
      payload.hari,
      payload.mata_kuliah,
      payload.tanggal,
      payload.jam,
      payload.sks,
      payload.dosen,
      payload.tempat,
      hasChanges ? 1 : existing.is_rescheduled || 0,
      hasChanges ? new Date().toISOString() : existing.rescheduled_at,
      hasChanges ? existing.tanggal : existing.previous_tanggal,
      hasChanges ? existing.jam : existing.previous_jam,
      hasChanges ? (existing.ruangan || '') : existing.previous_ruangan,
      id
    ]
  );
  const row = await db.get('SELECT * FROM jadwal WHERE id = ?', [id]);
  res.json(serializeJadwal(row));
}

async function previewJadwalImport(req, res) {
  if (!req.file) {
    return res.status(400).json({ message: 'File PDF wajib diupload.' });
  }

  try {
    const parsed = await parseJadwalPdf(req.file.buffer);
    res.json({
      file_name: req.file.originalname,
      rows: parsed.rows.map((row) => ({
        hari: row.hari || deriveHari(row.tanggal),
        tanggal: row.tanggal,
        jam: row.jam,
        mata_kuliah: row.mata_kuliah,
        sks: row.sks,
        dosen: row.dosen,
        tempat: row.tempat,
        raw_line: row.raw_line
      })),
      unmatched_lines: parsed.unmatchedLines
    });
  } catch (error) {
    res.status(400).json({
      message: 'PDF belum bisa dibaca. Pastikan PDF berisi teks yang bisa diseleksi, bukan hasil scan gambar.'
    });
  }
}

async function saveImportedJadwal(req, res) {
  const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
  if (!rows.length) {
    return res.status(400).json({ message: 'Tidak ada baris jadwal untuk disimpan.' });
  }

  const normalizedRows = rows.map(normalizeJadwalInput);
  const invalid = normalizedRows.find(validateJadwalInput);
  if (invalid) {
    return res.status(400).json({ message: 'Setiap baris harus punya mata kuliah, tanggal, dan waktu yang valid.' });
  }

  const db = await getDb();
  await db.exec('BEGIN');
  try {
    for (const row of normalizedRows) {
      await db.run(
        `INSERT INTO jadwal (hari, mata_kuliah, tanggal, jam, sks, dosen, ruangan)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [row.hari, row.mata_kuliah, row.tanggal, row.jam, row.sks, row.dosen, row.tempat]
      );
    }
    await db.exec('COMMIT');
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }

  const saved = await db.all(
    `SELECT * FROM jadwal
     ORDER BY id DESC
     LIMIT ?`,
    [normalizedRows.length]
  );
  res.status(201).json({
    message: `${normalizedRows.length} jadwal berhasil disimpan.`,
    rows: saved.reverse().map(serializeJadwal)
  });
}

async function deleteJadwal(req, res) {
  const db = await getDb();
  const result = await db.run('DELETE FROM jadwal WHERE id = ?', [req.params.id]);
  if (!result.changes) return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });
  res.json({ message: 'Jadwal dihapus.' });
}

module.exports = {
  listJadwal,
  createJadwal,
  updateJadwal,
  previewJadwalImport,
  saveImportedJadwal,
  deleteJadwal
};

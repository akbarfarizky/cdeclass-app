const { getDb } = require('../models/database');

function serializeMateri(row) {
  if (!row) return row;
  return {
    ...row,
    semester: row.semester || 'Semester 1',
    materi: row.materi || row.judul || '',
    link_gdrive: row.link_gdrive || row.link || ''
  };
}

async function listMateri(req, res) {
  const db = await getDb();
  const rows = await db.all('SELECT * FROM materi ORDER BY created_at DESC, id DESC');
  res.json(rows.map(serializeMateri));
}

async function createMateri(req, res) {
  const { semester, materi, link_gdrive } = req.body;
  if (!semester || !materi || !link_gdrive) {
    return res.status(400).json({ message: 'Semester, materi, dan link GDrive wajib diisi.' });
  }

  const db = await getDb();
  const result = await db.run(
    `INSERT INTO materi (semester, materi, link_gdrive)
     VALUES (?, ?, ?)`,
    [semester, materi, link_gdrive]
  );
  const row = await db.get('SELECT * FROM materi WHERE id = ?', [result.lastID]);
  res.status(201).json(serializeMateri(row));
}

async function updateMateri(req, res) {
  const { semester, materi, link_gdrive } = req.body;
  if (!semester || !materi || !link_gdrive) {
    return res.status(400).json({ message: 'Semester, materi, dan link GDrive wajib diisi.' });
  }

  const db = await getDb();
  const result = await db.run(
    `UPDATE materi
     SET semester = ?, materi = ?, link_gdrive = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [semester, materi, link_gdrive, req.params.id]
  );
  if (!result.changes) return res.status(404).json({ message: 'Materi tidak ditemukan.' });
  const row = await db.get('SELECT * FROM materi WHERE id = ?', [req.params.id]);
  res.json(serializeMateri(row));
}

async function deleteMateri(req, res) {
  const db = await getDb();
  const result = await db.run('DELETE FROM materi WHERE id = ?', [req.params.id]);
  if (!result.changes) return res.status(404).json({ message: 'Materi tidak ditemukan.' });
  res.json({ message: 'Materi dihapus.' });
}

module.exports = { listMateri, createMateri, updateMateri, deleteMateri };

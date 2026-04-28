const { getDb } = require('../models/database');

async function ensureTaskSubmissions(db, tugasId) {
  const users = await db.all('SELECT id FROM users');
  for (const user of users) {
    await db.run(
      `INSERT INTO task_submissions (tugas_id, user_id, status)
       VALUES (?, ?, 0)
       ON CONFLICT(tugas_id, user_id) DO NOTHING`,
      [tugasId, user.id]
    );
  }
}

function normalizeDeadline(value = '') {
  const raw = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  const displayMatch = raw.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!displayMatch) return '';

  const [, day, month, year] = displayMatch;
  return `${year}-${month}-${day}`;
}

function validateDeadline(value = '') {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;

  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return (
    date.getFullYear() === Number(year) &&
    date.getMonth() === Number(month) - 1 &&
    date.getDate() === Number(day)
  );
}

async function listTugas(req, res) {
  const db = await getDb();
  const filter = req.query.status;
  const rows = await db.all(
    `SELECT t.*,
       COALESCE(ts.status, 0) AS status_user,
       (SELECT COUNT(*) FROM task_submissions x WHERE x.tugas_id = t.id AND x.status = 1) AS selesai_count,
       (SELECT COUNT(*) FROM users) AS total_user
     FROM tugas t
     LEFT JOIN task_submissions ts ON ts.tugas_id = t.id AND ts.user_id = ?
     ORDER BY t.deadline ASC, t.id ASC`,
    [req.session.user.id]
  );

  const filtered = rows.filter((row) => {
    if (filter === 'selesai') return row.status_user === 1;
    if (filter === 'belum') return row.status_user !== 1;
    return true;
  });

  res.json(filtered);
}

async function createTugas(req, res) {
  const { judul, link_drive } = req.body;
  const deadline = normalizeDeadline(req.body.deadline);
  if (!judul || !deadline) {
    return res.status(400).json({ message: 'Judul dan deadline wajib diisi.' });
  }
  if (!validateDeadline(deadline)) {
    return res.status(400).json({ message: 'Deadline wajib memakai format dd-mm-yyyy.' });
  }

  const db = await getDb();
  const result = await db.run(
    'INSERT INTO tugas (judul, deadline, link_drive) VALUES (?, ?, ?)',
    [judul, deadline, link_drive || '']
  );
  await ensureTaskSubmissions(db, result.lastID);
  const row = await db.get('SELECT * FROM tugas WHERE id = ?', [result.lastID]);
  res.status(201).json(row);
}

async function updateTugas(req, res) {
  const { judul, link_drive } = req.body;
  const deadline = normalizeDeadline(req.body.deadline);
  if (!judul || !deadline) {
    return res.status(400).json({ message: 'Judul dan deadline wajib diisi.' });
  }
  if (!validateDeadline(deadline)) {
    return res.status(400).json({ message: 'Deadline wajib memakai format dd-mm-yyyy.' });
  }

  const db = await getDb();
  const result = await db.run(
    `UPDATE tugas
     SET judul = ?, deadline = ?, link_drive = ?, notif_h3 = 0, notif_h1 = 0, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [judul, deadline, link_drive || '', req.params.id]
  );
  if (!result.changes) return res.status(404).json({ message: 'Tugas tidak ditemukan.' });
  const row = await db.get('SELECT * FROM tugas WHERE id = ?', [req.params.id]);
  res.json(row);
}

async function deleteTugas(req, res) {
  const db = await getDb();
  const result = await db.run('DELETE FROM tugas WHERE id = ?', [req.params.id]);
  if (!result.changes) return res.status(404).json({ message: 'Tugas tidak ditemukan.' });
  res.json({ message: 'Tugas dihapus.' });
}

async function submitTugas(req, res) {
  const db = await getDb();
  const status = req.body.status ? 1 : 0;
  const tugas = await db.get('SELECT id FROM tugas WHERE id = ?', [req.params.id]);
  if (!tugas) return res.status(404).json({ message: 'Tugas tidak ditemukan.' });

  await db.run(
    `INSERT INTO task_submissions (tugas_id, user_id, status, updated_at)
     VALUES (?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(tugas_id, user_id) DO UPDATE SET
       status = excluded.status,
       updated_at = CURRENT_TIMESTAMP`,
    [req.params.id, req.session.user.id, status]
  );

  res.json({ tugas_id: Number(req.params.id), user_id: req.session.user.id, status });
}

module.exports = { listTugas, createTugas, updateTugas, deleteTugas, submitTugas };

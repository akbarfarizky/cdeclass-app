const { getDb } = require('../models/database');

async function broadcast(req, res) {
  const message = String(req.body.message || '').trim();
  if (!message) {
    return res.status(400).json({ message: 'Pesan wajib diisi.' });
  }

  const db = await getDb();
  const result = await db.run(
    'INSERT INTO announcements (message, updated_at) VALUES (?, CURRENT_TIMESTAMP)',
    [message]
  );
  const announcement = await db.get(
    'SELECT id, message, created_at, updated_at FROM announcements WHERE id = ?',
    [result.lastID]
  );

  res.json({ message: 'Pengumuman dashboard tersimpan.', announcement });
}

module.exports = { broadcast };

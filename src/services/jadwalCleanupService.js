const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function getEndTime(jam = '') {
  const [, end = ''] = String(jam || '')
    .trim()
    .replace(/\s*-\s*/g, '-')
    .split('-');

  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(end) ? end : '';
}

function getExpiryTime(row) {
  const endTime = getEndTime(row.jam);
  if (!row.tanggal || !endTime) return null;

  const endDate = new Date(`${row.tanggal}T${endTime}:00`);
  if (Number.isNaN(endDate.getTime())) return null;
  return endDate.getTime() + ONE_DAY_MS;
}

async function deleteExpiredJadwal(db, now = new Date()) {
  const rows = await db.all('SELECT id, tanggal, jam FROM jadwal');
  const nowTime = now.getTime();
  const expiredIds = rows
    .filter((row) => {
      const expiryTime = getExpiryTime(row);
      return expiryTime !== null && expiryTime <= nowTime;
    })
    .map((row) => row.id);

  for (const id of expiredIds) {
    await db.run('DELETE FROM jadwal WHERE id = ?', [id]);
  }

  return expiredIds.length;
}

module.exports = { deleteExpiredJadwal };

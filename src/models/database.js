const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const config = require('../config/env');
const users = require('../config/users');

let dbPromise;

async function getDb() {
  if (!dbPromise) {
    const dbDir = path.dirname(config.sqlitePath);
    fs.mkdirSync(dbDir, { recursive: true });

    dbPromise = open({
      filename: config.sqlitePath,
      driver: sqlite3.Database
    });
  }

  const db = await dbPromise;
  await db.exec('PRAGMA foreign_keys = ON');
  return db;
}

async function initDb() {
  const db = await getDb();
  const schema = fs.readFileSync(path.join(process.cwd(), 'schema.sql'), 'utf8');
  await db.exec(schema);
  await ensureUserColumns(db);
  await ensureJadwalColumns(db);
  await ensureMateriColumns(db);

  for (const user of users) {
    await db.run(
      `INSERT INTO users (id, nama, username, password, phone, role, privilege)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         nama = excluded.nama,
         username = excluded.username,
         password = excluded.password,
         phone = excluded.phone`,
      [user.id, user.nama, user.username, user.password, user.phone, user.role, user.privilege]
    );
  }

  return db;
}

async function ensureUserColumns(db) {
  const columns = await db.all('PRAGMA table_info(users)');
  const names = new Set(columns.map((column) => column.name));

  if (!names.has('privilege')) {
    await db.exec("ALTER TABLE users ADD COLUMN privilege TEXT NOT NULL DEFAULT 'member'");
  }

  await db.exec(`
    UPDATE users
    SET privilege = CASE role
      WHEN 'ketua' THEN 'admin'
      WHEN 'pendidikan' THEN 'pengurus'
      WHEN 'bendahara' THEN 'pengurus'
      ELSE 'member'
    END
    WHERE privilege IS NULL OR TRIM(privilege) = ''
  `);
}

async function ensureJadwalColumns(db) {
  const columns = await db.all('PRAGMA table_info(jadwal)');
  const names = new Set(columns.map((column) => column.name));

  if (!names.has('hari')) {
    await db.exec('ALTER TABLE jadwal ADD COLUMN hari TEXT');
  }
  if (!names.has('sks')) {
    await db.exec('ALTER TABLE jadwal ADD COLUMN sks TEXT');
  }
  if (!names.has('dosen')) {
    await db.exec('ALTER TABLE jadwal ADD COLUMN dosen TEXT');
  }
  if (!names.has('is_rescheduled')) {
    await db.exec('ALTER TABLE jadwal ADD COLUMN is_rescheduled INTEGER NOT NULL DEFAULT 0');
  }
  if (!names.has('rescheduled_at')) {
    await db.exec('ALTER TABLE jadwal ADD COLUMN rescheduled_at TEXT');
  }
  if (!names.has('previous_tanggal')) {
    await db.exec('ALTER TABLE jadwal ADD COLUMN previous_tanggal TEXT');
  }
  if (!names.has('previous_jam')) {
    await db.exec('ALTER TABLE jadwal ADD COLUMN previous_jam TEXT');
  }
  if (!names.has('previous_ruangan')) {
    await db.exec('ALTER TABLE jadwal ADD COLUMN previous_ruangan TEXT');
  }
}

async function ensureMateriColumns(db) {
  const columns = await db.all('PRAGMA table_info(materi)');
  const names = new Set(columns.map((column) => column.name));

  if (!names.has('semester')) {
    await db.exec("ALTER TABLE materi ADD COLUMN semester TEXT NOT NULL DEFAULT 'Semester 1'");
  }
  if (!names.has('materi')) {
    await db.exec("ALTER TABLE materi ADD COLUMN materi TEXT NOT NULL DEFAULT ''");
  }
  if (!names.has('link_gdrive')) {
    await db.exec("ALTER TABLE materi ADD COLUMN link_gdrive TEXT NOT NULL DEFAULT ''");
  }

  if (names.has('judul')) {
    await db.exec("UPDATE materi SET materi = judul WHERE (materi IS NULL OR materi = '') AND judul IS NOT NULL");
  }
  if (names.has('link')) {
    await db.exec("UPDATE materi SET link_gdrive = link WHERE (link_gdrive IS NULL OR link_gdrive = '') AND link IS NOT NULL");
  }
}

module.exports = { getDb, initDb };

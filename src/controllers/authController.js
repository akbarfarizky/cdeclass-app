const { getDb } = require('../models/database');

function derivePrivilegeFromRole(role = '') {
  if (role === 'ketua') return 'admin';
  if (role === 'pendidikan' || role === 'bendahara') return 'pengurus';
  return 'member';
}

async function login(req, res) {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ message: 'Username dan password wajib diisi.' });
  }

  const db = await getDb();
  const user = await db.get(
    'SELECT id, nama, username, phone, role, privilege FROM users WHERE username = ? AND password = ?',
    [username.trim().toLowerCase(), password]
  );

  if (!user) {
    return res.status(401).json({ message: 'Login gagal.' });
  }

  req.session.user = user;
  res.json({ message: 'Login berhasil.', user });
}

async function listUsers(req, res) {
  const db = await getDb();
  const users = await db.all(
    'SELECT id, nama, username, phone, role, privilege FROM users ORDER BY id'
  );

  res.json(users);
}

async function updateUserPrivilege(req, res) {
  const userId = Number(req.params.id);
  const { privilege } = req.body;
  const allowedRoles = ['anggota', 'pendidikan', 'bendahara'];

  if (!userId) {
    return res.status(400).json({ message: 'User tidak valid.' });
  }

  if (!allowedRoles.includes(privilege)) {
    return res.status(400).json({ message: 'Pilihan privilege tidak valid.' });
  }

  const db = await getDb();
  const targetUser = await db.get(
    'SELECT id, nama, username, phone, role, privilege FROM users WHERE id = ?',
    [userId]
  );

  if (!targetUser) {
    return res.status(404).json({ message: 'User tidak ditemukan.' });
  }

  if (targetUser.role === 'ketua') {
    return res.status(400).json({ message: 'Akun ketua tidak bisa diubah dari menu ini.' });
  }

  const internalPrivilege = derivePrivilegeFromRole(privilege);

  await db.run(
    'UPDATE users SET role = ?, privilege = ? WHERE id = ?',
    [privilege, internalPrivilege, userId]
  );

  const updatedUser = await db.get(
    'SELECT id, nama, username, phone, role, privilege FROM users WHERE id = ?',
    [userId]
  );

  res.json({
    message: `Privilege account ${updatedUser.nama} berhasil diperbarui.`,
    user: updatedUser
  });
}

function me(req, res) {
  res.json({ user: req.session.user || null });
}

function logout(req, res) {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.json({ message: 'Logout berhasil.' });
  });
}

module.exports = { login, me, logout, listUsers, updateUserPrivilege };

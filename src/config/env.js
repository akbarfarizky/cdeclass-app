const path = require('path');
require('dotenv').config();

module.exports = {
  port: Number(process.env.PORT || 3000),
  sessionSecret: process.env.SESSION_SECRET || 'kelas-cyberpunk-dev-secret',
  sqlitePath: process.env.SQLITE_PATH || path.join(process.cwd(), 'data', 'kelas.db')
};

const { initDb } = require('./database');

initDb()
  .then(() => {
    console.log('Database siap.');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Gagal init database:', error);
    process.exit(1);
  });

const app = require('./app');
const config = require('./config/env');
const { initDb } = require('./models/database');

initDb()
  .then(() => {
    app.listen(config.port, () => {
      console.log(`Server berjalan di http://localhost:${config.port}`);
    });
  })
  .catch((error) => {
    console.error('Gagal menjalankan server:', error);
    process.exit(1);
  });

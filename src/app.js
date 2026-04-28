const express = require('express');
const session = require('express-session');
const path = require('path');
const config = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const tugasRoutes = require('./routes/tugasRoutes');
const jadwalRoutes = require('./routes/jadwalRoutes');
const kasRoutes = require('./routes/kasRoutes');
const materiRoutes = require('./routes/materiRoutes');
const broadcastRoutes = require('./routes/broadcastRoutes');
const errorHandler = require('./middlewares/errorHandler');

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 12
  }
}));

app.use(express.static(path.join(process.cwd(), 'public')));

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/auth', authRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/tugas', tugasRoutes);
app.use('/jadwal', jadwalRoutes);
app.use('/kas', kasRoutes);
app.use('/materi', materiRoutes);
app.use('/broadcast', broadcastRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Endpoint tidak ditemukan.' });
});

app.use(errorHandler);

module.exports = app;

const express = require('express');
const multer = require('multer');
const asyncHandler = require('../utils/asyncHandler');
const {
  listJadwal,
  createJadwal,
  updateJadwal,
  previewJadwalImport,
  saveImportedJadwal,
  deleteJadwal
} = require('../controllers/jadwalController');
const { requireAuth, requireRole } = require('../middlewares/auth');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

router.get('/', requireAuth, asyncHandler(listJadwal));
router.post('/import/preview', requireRole('ketua', 'pendidikan'), upload.single('file'), asyncHandler(previewJadwalImport));
router.post('/import', requireRole('ketua', 'pendidikan'), asyncHandler(saveImportedJadwal));
router.post('/', requireRole('ketua', 'pendidikan'), asyncHandler(createJadwal));
router.put('/:id', requireRole('ketua', 'pendidikan'), asyncHandler(updateJadwal));
router.delete('/:id', requireRole('ketua', 'pendidikan'), asyncHandler(deleteJadwal));

module.exports = router;

const express = require('express');
const { listKas, updateStatusKas, createTransaksi, exportKasExcel } = require('../controllers/kasController');
const { requireAuth, requireRole } = require('../middlewares/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/', requireAuth, asyncHandler(listKas));
router.get('/export', requireRole('ketua', 'bendahara'), asyncHandler(exportKasExcel));
router.post('/status', requireRole('ketua', 'bendahara'), asyncHandler(updateStatusKas));
router.post('/transaksi', requireRole('ketua', 'bendahara'), asyncHandler(createTransaksi));

module.exports = router;

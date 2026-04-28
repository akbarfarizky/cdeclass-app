const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const {
  listTugas,
  createTugas,
  updateTugas,
  deleteTugas,
  submitTugas
} = require('../controllers/tugasController');
const { requireAuth, requireRole } = require('../middlewares/auth');

const router = express.Router();

router.get('/', requireAuth, asyncHandler(listTugas));
router.post('/', requireRole('ketua', 'pendidikan'), asyncHandler(createTugas));
router.put('/:id', requireRole('ketua', 'pendidikan'), asyncHandler(updateTugas));
router.delete('/:id', requireRole('ketua', 'pendidikan'), asyncHandler(deleteTugas));
router.post('/:id/submit', requireAuth, asyncHandler(submitTugas));

module.exports = router;

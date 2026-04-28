const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const {
  listMateri,
  createMateri,
  updateMateri,
  deleteMateri
} = require('../controllers/materiController');
const { requireAuth, requireRole } = require('../middlewares/auth');

const router = express.Router();

router.get('/', requireAuth, asyncHandler(listMateri));
router.post('/', requireRole('ketua'), asyncHandler(createMateri));
router.put('/:id', requireRole('ketua'), asyncHandler(updateMateri));
router.delete('/:id', requireRole('ketua'), asyncHandler(deleteMateri));

module.exports = router;

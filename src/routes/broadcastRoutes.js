const express = require('express');
const { broadcast } = require('../controllers/broadcastController');
const { requireRole } = require('../middlewares/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.post('/', requireRole('ketua'), asyncHandler(broadcast));

module.exports = router;

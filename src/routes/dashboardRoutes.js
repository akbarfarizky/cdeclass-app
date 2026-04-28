const express = require('express');
const { dashboard } = require('../controllers/dashboardController');
const { requireAuth } = require('../middlewares/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/', requireAuth, asyncHandler(dashboard));

module.exports = router;

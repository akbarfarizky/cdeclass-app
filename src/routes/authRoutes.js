const express = require('express');
const { login, logout, me, listUsers, updateUserPrivilege } = require('../controllers/authController');
const { requireAuth, requireRole } = require('../middlewares/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.post('/login', asyncHandler(login));
router.post('/logout', asyncHandler(logout));
router.get('/me', asyncHandler(me));
router.get('/users', requireAuth, asyncHandler(listUsers));
router.put('/users/:id/privilege', requireRole('ketua'), asyncHandler(updateUserPrivilege));

module.exports = router;

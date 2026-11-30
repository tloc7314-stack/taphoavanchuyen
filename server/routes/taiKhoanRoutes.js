const express = require('express');
const taiKhoanController = require('../controllers/taiKhoanController');
const { requireAuth } = require('../middlewares/xacThucMiddleware');

const router = express.Router();

router.post('/dang-nhap', taiKhoanController.login);
router.get('/thong-tin', requireAuth, taiKhoanController.getProfile);
router.put('/doi-mat-khau', requireAuth, taiKhoanController.changePassword);
router.post('/dang-xuat', requireAuth, taiKhoanController.logout);

module.exports = router;

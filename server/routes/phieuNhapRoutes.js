const express = require('express');
const phieuNhapController = require('../controllers/phieuNhapController');
const { requireAuth } = require('../middlewares/xacThucMiddleware');
const { uploadInvoicePdf } = require('../middlewares/uploadMiddleware');

const router = express.Router();

router.use(requireAuth);

router.get('/', phieuNhapController.getList);
router.get('/:id', phieuNhapController.getDetail);
router.post('/parse-pdf', uploadInvoicePdf.single('pdf'), phieuNhapController.parsePdf);
router.post('/', phieuNhapController.create);

module.exports = router;

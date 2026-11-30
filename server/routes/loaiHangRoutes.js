const express = require('express');
const loaiHangController = require('../controllers/loaiHangController');
const { requireAuth } = require('../middlewares/xacThucMiddleware');

const router = express.Router();

router.use(requireAuth);

router.get('/', loaiHangController.getList);
router.get('/:id', loaiHangController.getDetail);
router.post('/', loaiHangController.create);
router.put('/:id', loaiHangController.update);
router.delete('/:id', loaiHangController.remove);

module.exports = router;

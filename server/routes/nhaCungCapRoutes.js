const express = require('express');
const nhaCungCapController = require('../controllers/nhaCungCapController');
const { requireAuth } = require('../middlewares/xacThucMiddleware');

const router = express.Router();

router.use(requireAuth);

router.get('/', nhaCungCapController.getList);
router.get('/nhom-hang', nhaCungCapController.getNhomHangList);
router.get('/:id', nhaCungCapController.getDetail);
router.post('/', nhaCungCapController.create);
router.put('/:id', nhaCungCapController.update);
router.delete('/:id', nhaCungCapController.remove);

module.exports = router;

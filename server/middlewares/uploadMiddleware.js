const fs = require('fs');
const path = require('path');
const multer = require('multer');

const PRODUCT_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'products');
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

// Đảm bảo thư mục lưu ảnh sản phẩm luôn tồn tại
fs.mkdirSync(PRODUCT_UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(PRODUCT_UPLOAD_DIR, { recursive: true });
    cb(null, PRODUCT_UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `product-${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(null, true);
  }
  const error = new Error('Chỉ cho phép tải lên tệp hình ảnh (JPG, PNG, WEBP, GIF).');
  error.statusCode = 400;
  return cb(error, false);
};

const uploadProductImage = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // Tối đa 5MB
  },
});

const uploadInvoicePdf = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.mimetype === 'application/pdf' || ext === '.pdf') {
      return cb(null, true);
    }
    const error = new Error('Chỉ cho phép tải lên tệp hóa đơn định dạng PDF (.pdf).');
    error.statusCode = 400;
    return cb(error, false);
  },
  limits: {
    fileSize: 10 * 1024 * 1024, // Tối đa 10MB
  },
});

/**
 * Tạo đường dẫn tĩnh chuẩn để lưu vào cột hang_hoa.hinh_anh (VARCHAR(255)).
 */
function buildProductImagePath(filename) {
  if (!filename) return null;
  return `/uploads/products/${filename}`;
}

module.exports = {
  PRODUCT_UPLOAD_DIR,
  uploadProductImage,
  uploadInvoicePdf,
  buildProductImagePath,
};

const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { testConnection } = require('./config/db');
const tongQuanRoutes    = require('./routes/tongQuanRoutes');
const taiKhoanRoutes    = require('./routes/taiKhoanRoutes');
const khuVucKhoRoutes   = require('./routes/khuVucKhoRoutes');
const nhaCungCapRoutes  = require('./routes/nhaCungCapRoutes');
const loaiHangRoutes    = require('./routes/loaiHangRoutes');
const sanPhamRoutes     = require('./routes/sanPhamRoutes');
const phieuNhapRoutes   = require('./routes/phieuNhapRoutes');
const phieuXuatRoutes   = require('./routes/phieuXuatRoutes');
const tonKhoRoutes      = require('./routes/tonKhoRoutes');
const hoaDonRoutes      = require('./routes/hoaDonRoutes');
const doiTraRoutes      = require('./routes/doiTraRoutes');
const khachHangRoutes   = require('./routes/khachHangRoutes');
const baoCaoRoutes      = require('./routes/baoCaoRoutes');
const { notFoundHandler, errorHandler } = require('./middlewares/errorMiddleware');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Phục vụ tệp ảnh sản phẩm tĩnh tại /uploads/products/...
const uploadsRoot = path.join(__dirname, 'uploads');
app.use('/uploads', express.static(uploadsRoot));
app.use('/public/uploads', express.static(uploadsRoot));

// Routes Tổng quan hệ thống, Tài khoản (UC01), NCC & Khu vực kho (UC03), Hàng hóa & Loại hàng (UC02)
app.use('/api/tong-quan',     tongQuanRoutes);
app.use('/api/tai-khoan',     taiKhoanRoutes);
app.use('/api/khu-vuc-kho',   khuVucKhoRoutes);
app.use('/api/nha-cung-cap',  nhaCungCapRoutes);
app.use('/api/loai-hang',     loaiHangRoutes);
app.use('/api/san-pham',      sanPhamRoutes);
app.use('/api/phieu-nhap',    phieuNhapRoutes);
app.use('/api/phieu-xuat',   phieuXuatRoutes);
app.use('/api/ton-kho',      tonKhoRoutes);
app.use('/api/hoa-don',      hoaDonRoutes);
app.use('/api/doi-tra',      doiTraRoutes);
app.use('/api/khach-hang',   khachHangRoutes);
app.use('/api/bao-cao',      baoCaoRoutes);

// Trả về 404 JSON cho các đường dẫn /api/* không hợp lệ
app.use('/api', notFoundHandler);

// Phục vụ giao diện React (client/dist) trên cùng cổng 5000
const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDistPath));

// Fallback route cho SPA: trả về index.html cho các đường dẫn không bắt đầu bằng /api
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) {
    return next();
  }
  return res.sendFile(path.join(clientDistPath, 'index.html'));
});

app.use(errorHandler);

app.listen(PORT, async () => {
  console.log(`[Server] Backend đang chạy tại http://localhost:${PORT}`);
  try {
    const info = await testConnection();
    console.log(
      `[SQL Server] Đã kết nối thành công tới database "${info.databaseName}" trên "${info.serverName}"`
    );
  } catch (err) {
    console.error('[SQL Server] Kết nối thất bại:', err.message);
  }
});

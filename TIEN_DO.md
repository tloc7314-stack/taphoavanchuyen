# 📋 TIẾN ĐỘ DỰ ÁN — Tạp Hóa Vân Chuyển

> Cập nhật lần cuối: 2026-11-30 21:00

---

## 🗂️ Thông tin dự án

| Mục | Chi tiết |
|---|---|
| **Tên dự án** | Hệ thống Quản lý Kho & Hỗ trợ Bán hàng Cửa hàng Tạp hóa |
| **Thương hiệu** | Tạp Hóa Vân Chuyển |
| **Tech Stack** | ReactJS (Vite + Tailwind CSS v4) + Node.js (ExpressJS MVC) + SQL Server |
| **Database** | `ql_taphoa` trên `localhost\MSSQLSERVER` (Windows Authentication) |
| **Workspace** | `d:\Lương An Vinh\TapHoa\` |

---

## 🚦 Trạng thái tổng quan

| Bước | Chức năng | UC | Trạng thái |
|---|---|---|---|
| Bước 1 | Khởi tạo cấu trúc dự án & Kết nối SQL Server | — | ✅ Hoàn thành |
| Bước 2 | Quản lý tài khoản & Đăng nhập | UC01 | ✅ Hoàn thành |
| Bước 3 | Nhà cung cấp & Khu vực kho | UC03 | ✅ Hoàn thành |
| Bước 4 | Hàng hóa & Đơn vị tính | UC02 | ✅ Hoàn thành |
| Bước 5 | Nhập kho & Phân khu | UC04 | ✅ Hoàn thành |
| Bước 6 | Xuất kho (Sỉ / Hủy HSD) | UC05 | ✅ Hoàn thành |
| Bước 7 | Tồn kho & Cảnh báo | UC06, UC07 | ✅ Hoàn thành |
| Bước 8 | Bán hàng tại quầy (POS) | UC08, UC09 | ✅ Hoàn thành |
| Bước 9 | Đổi trả hàng hóa | UC10 | ✅ Hoàn thành |
| Bước 10 | Khách hàng & Công nợ | UC10–UC13 | ✅ Hoàn thành |
| Bước 11 | Báo cáo & Sao lưu | UC14, UC15 | ✅ Hoàn thành (11/11) |

---

## ✅ Bước 1 — Khởi tạo dự án & Kết nối SQL Server

**Trạng thái:** ✅ Hoàn thành & đã duyệt

### Backend
| File | Mô tả |
|---|---|
| `server/package.json` | express, cors, dotenv, mssql@12.8.1, msnodesqlv8@6.2.2, multer@2.0.2, bcryptjs, jsonwebtoken |
| `server/.env` | PORT=5000, DB_SERVER, DB_NAME=ql_taphoa, Windows Auth, JWT |
| `server/config/db.js` | Connection pool, `query()`, `testConnection()` |
| `server/middlewares/uploadMiddleware.js` | Multer lưu vào `server/uploads/products/`, max 5MB |
| `server/middlewares/errorMiddleware.js` | 404 + global error handler |
| `server/models/tongQuanModel.js` | `getDatabaseOverview()` (15 bảng), `getDashboardSummary()` |
| `server/controllers/tongQuanController.js` | `getHealth`, `getDatabaseStatus`, `getDashboardSummary`, `testUploadImage` |
| `server/routes/tongQuanRoutes.js` | `/api/tong-quan/*` |
| `server/server.js` | Express entry point, CORS, static uploads, routes |

### Frontend
| File | Mô tả |
|---|---|
| `client/package.json` | React 19, React Router 7, Axios, Tailwind CSS v4, Vite 6, lucide-react |
| `client/vite.config.js` | Proxy `/api` và `/uploads` → localhost:5000 |
| `client/src/services/api.js` | Axios instance + Bearer token interceptor + `tongQuanService` |
| `client/src/config/navigation.js` | `NAVIGATION_GROUPS`, `ALL_NAV_ITEMS` (11 bước) |
| `client/src/components/layout/Sidebar.jsx` | Sidebar thu gọn, nhóm menu, badge bước |
| `client/src/components/layout/Header.jsx` | DB status badge, thông tin user, nút đăng xuất |
| `client/src/components/layout/MainLayout.jsx` | Layout chính (Sidebar + Header + Outlet) |
| `client/src/pages/TongQuanPage.jsx` | Tab 1: Dashboard (4 thẻ KPI + biểu đồ 7 ngày + cảnh báo nhanh) · Tab 2: Tiến độ dự án & kiểm tra kỹ thuật (15 bảng, Multer, lộ trình 11 bước) |
| `client/src/pages/ChoTrienKhaiPage.jsx` | Placeholder cho module chưa xây dựng |

### Kết quả kiểm tra
- `GET /api/tong-quan/health` → ✅ success: true
- `GET /api/tong-quan/db-status` → ✅ connected: true, 15/15 bảng khớp
- `GET /api/tong-quan/dashboard` → ✅ 7 ngày doanh thu
- Multer upload → ✅ HTTP 200, file lưu và phục vụ tĩnh

---

## ✅ Bước 2 — Quản lý Tài khoản & Đăng nhập (UC01)

**Trạng thái:** ✅ Hoàn thành & đã duyệt

### Backend
| File | Mô tả |
|---|---|
| `server/models/taiKhoanModel.js` | `findByUsername()`, `findById()`, `updatePassword()` trên bảng `nguoi_dung` |
| `server/middlewares/xacThucMiddleware.js` | JWT Bearer middleware `requireAuth` |
| `server/controllers/taiKhoanController.js` | `login`, `getProfile`, `changePassword`, `logout` |
| `server/routes/taiKhoanRoutes.js` | `/api/tai-khoan/dang-nhap`, `/thong-tin`, `/doi-mat-khau`, `/dang-xuat` |

### Frontend
| File | Mô tả |
|---|---|
| `client/src/context/TaiKhoanContext.jsx` | Context: `login`, `logout`, `changePassword`, `isAuthenticated`, `loading` |
| `client/src/pages/DangNhapPage.jsx` | Trang đăng nhập — nền collage 12 ảnh Unsplash tạp hóa, dark overlay, khung form trung tâm |
| `client/src/pages/TaiKhoanPage.jsx` | Trang tài khoản — xem thông tin + đổi mật khẩu |
| `client/src/App.jsx` | `ProtectedRoute`, `PublicOnlyRoute`, route `/login`, `/`, `/account` |
| `client/src/main.jsx` | Bọc App trong `TaiKhoanProvider` |

### Kết quả kiểm tra
- `POST /api/tai-khoan/dang-nhap` sai mật khẩu → ✅ 400
- `GET /api/tai-khoan/thong-tin` không có token → ✅ 401
- `POST /api/tai-khoan/dang-nhap` với `loc`/`1` → ✅ token trả về
- `PUT /api/tai-khoan/doi-mat-khau` → ✅ bcrypt lưu thành công
- `POST /api/tai-khoan/dang-xuat` → ✅ success: true

### Dữ liệu DB hiện tại
- Bảng `nguoi_dung`: 1 bản ghi — `ma_nd=1`, `ten_dang_nhap='loc'`, `mat_khau='1'` (plain), `ho_ten='Đỗ Thành Lộc'`

---

## ✅ Bước 3 — Nhà cung cấp & Khu vực kho (UC03)

**Trạng thái:** ✅ Hoàn thành & đã duyệt

### Backend
| File | Mô tả |
|---|---|
| `server/models/khuVucKhoModel.js` | CRUD bảng `khu_vuc_kho`, đếm `so_hang_hoa`, kiểm tra trùng tên & ràng buộc `hang_hoa` |
| `server/models/nhaCungCapModel.js` | CRUD bảng `nha_cung_cap`, lọc theo `nhom_hang`, tìm kiếm, kiểm tra ràng buộc `phieu_nhap` |
| `server/controllers/khuVucKhoController.js` | `getList`, `getDetail`, `create`, `update`, `remove` (trả 409 nếu đang có hàng hóa) |
| `server/controllers/nhaCungCapController.js` | `getList`, `getNhomHangList`, `getDetail`, `create`, `update`, `remove` (trả 409 nếu đã có phiếu nhập) |
| `server/routes/khuVucKhoRoutes.js` | `/api/khu-vuc-kho/*` (gắn `requireAuth`) |
| `server/routes/nhaCungCapRoutes.js` | `/api/nha-cung-cap/*` (gắn `requireAuth`) |
| `server/server.js` | Khai báo route `/api/khu-vuc-kho` và `/api/nha-cung-cap` |

### Frontend
| File | Mô tả |
|---|---|
| `client/src/services/api.js` | Bổ sung `khuVucKhoService` và `nhaCungCapService` |
| `client/src/pages/NhaCungCapVaKhoPage.jsx` | 2 tab: Nhà cung cấp (tìm kiếm, lọc nhóm hàng, CRUD, modal xác nhận xóa) + Khu vực kho (tìm kiếm, CRUD, modal xác nhận xóa) |
| `client/src/config/navigation.js` | Bật `ready: true` cho `/suppliers` |
| `client/src/App.jsx` | Khai báo route `/suppliers` → `NhaCungCapVaKhoPage` |

### Kết quả kiểm tra
- `GET /api/khu-vuc-kho` & `GET /api/nha-cung-cap` không có token → ✅ 401
- CRUD Khu vực kho + kiểm tra trùng tên (409) → ✅ Đạt
- CRUD Nhà cung cấp + lọc `nhom_hang` + tìm kiếm → ✅ Đạt
- `npm.cmd run build` (Vite production build) → ✅ Thành công

### Tài liệu bổ sung
- `SDTT_NCC.md` — Tóm tắt sơ đồ tuần tự (Sequence Diagram) Quản lý Nhà cung cấp theo mô hình MVC (4 luồng: Xem/Lọc/Tìm kiếm, Thêm mới, Cập nhật, Xóa).

**Schema liên quan:**
```
khu_vuc_kho  : ma_khu_vuc, ten_khu_vuc, mo_ta
nha_cung_cap : ma_ncc, ten_ncc, so_dien_thoai, dia_chi, san_pham_thuong_hieu, nhom_hang
```

---

## ✅ Bước 4 — Hàng hóa & Loại hàng (UC02)

**Trạng thái:** ✅ Hoàn thành & đã duyệt

### Backend
| File | Mô tả |
|---|---|
| `server/models/loaiHangModel.js` | CRUD bảng `loai_hang`, đếm `so_san_pham`, kiểm tra trùng tên & ràng buộc `hang_hoa` |
| `server/models/sanPhamModel.js` | CRUD bảng `hang_hoa` + `don_vi_tinh` (transaction), tìm kiếm/lọc, kiểm tra trùng `ma_vach`, soft-delete khi đã có giao dịch, quản lý đơn vị quy đổi |
| `server/controllers/loaiHangController.js` | `getList`, `getDetail`, `create`, `update`, `remove` (trả 409 nếu đang có sản phẩm) |
| `server/controllers/sanPhamController.js` | `getList`, `getDetail`, `create`, `update`, `toggleStatus`, `remove`, `addUnit`, `updateUnit`, `removeUnit` (kèm upload ảnh Multer) |
| `server/routes/loaiHangRoutes.js` | `/api/loai-hang/*` (gắn `requireAuth`) |
| `server/routes/sanPhamRoutes.js` | `/api/san-pham/*` (gắn `requireAuth` + `uploadProductImage`) |
| `server/server.js` | Khai báo route `/api/loai-hang` và `/api/san-pham` |

### Frontend
| File | Mô tả |
|---|---|
| `client/src/services/api.js` | Bổ sung `loaiHangService` và `sanPhamService` (hỗ trợ `FormData` upload ảnh) |
| `client/src/pages/HangHoaPage.jsx` | 2 tab: Danh sách Sản phẩm (tìm kiếm tên/mã vạch, lọc loại hàng & trạng thái, giá nhập/bán, tồn kho, modal thêm/sửa có preview ảnh & đơn vị quy đổi, ngừng/mở bán lại) + Loại hàng (CRUD, phân loại Có HSD / Lâu dài) |
| `client/src/config/navigation.js` | Bật `ready: true` cho `/products` |
| `client/src/App.jsx` | Khai báo route `/products` → `HangHoaPage` |

### Kết quả kiểm tra
- `GET /api/loai-hang` & `GET /api/san-pham` không có token → ✅ 401
- CRUD Loại hàng + kiểm tra trùng tên (409) + chặn xóa khi có sản phẩm (409) → ✅ Đạt
- Thêm/Sửa Sản phẩm kèm upload ảnh Multer + phục vụ tĩnh `/uploads/products/*` (200) → ✅ Đạt
- Kiểm tra trùng `ma_vach` (409), tìm kiếm/lọc, CRUD đơn vị quy đổi, chuyển trạng thái `NGUNG_BAN`/`DANG_BAN` → ✅ Đạt
- `npm.cmd run build` (Vite production build) → ✅ Thành công

**Schema liên quan:**
```
loai_hang   : ma_loai, ten_loai, co_han_su_dung, mo_ta
hang_hoa    : ma_hh, ma_vach, ten_hh, so_luong_ton, ton_toi_thieu, trang_thai, ma_loai, ma_khu_vuc, hinh_anh, gia_nhap
don_vi_tinh : ma_dv, ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh
```

---

## ✅ Bước 5 — Nhập kho, Phân khu & Import hóa đơn PDF (UC04)

**Trạng thái:** ✅ Hoàn thành & đã duyệt

### Backend
| File | Mô tả |
|---|---|
| `server/package.json` | Bổ sung `pdf-parse@^2.4.5` |
| `server/middlewares/uploadMiddleware.js` | Bổ sung `uploadInvoicePdf` (`multer.memoryStorage()`, tối đa 10MB, chỉ nhận `.pdf`) |
| `server/utils/pdfInvoiceParser.js` | Bóc tách văn bản hóa đơn điện tử PDF (MISA meInvoice, Bkav eHoadon, KiotViet...), gợi ý `ma_ncc` hoặc trích xuất `new_ncc` (tên, SĐT, địa chỉ, nhóm hàng), đối chiếu gần đúng `hang_hoa` + `don_vi_tinh`, để trống `gia_nhap: ""` |
| `server/models/phieuNhapModel.js` | `getAll` (tìm kiếm, lọc NCC, khoảng ngày), `getById` (chi tiết từng lô), `getReferenceDataForPdf`, `create` (SQL Transaction: tự tạo mới `nha_cung_cap` nếu có `new_ncc`, tự tạo `hang_hoa` + `don_vi_tinh` nếu dòng mới từ PDF, kiểm tra HSD theo `co_han_su_dung`, quy đổi `so_luong_co_so`, lưu `chi_tiet_phieu_nhap`, cộng dồn `hang_hoa.so_luong_ton`, cập nhật `gia_nhap` & `ma_khu_vuc`) |
| `server/controllers/phieuNhapController.js` | `getList`, `getDetail`, `parsePdf`, `create` (hỗ trợ `new_ncc` và `chi_tiet[].tao_moi`) |
| `server/routes/phieuNhapRoutes.js` | `/api/phieu-nhap/*` (gắn `requireAuth`) |
| `server/server.js` | Khai báo route `/api/phieu-nhap` |

### Frontend
| File | Mô tả |
|---|---|
| `client/src/services/api.js` | Bổ sung `phieuNhapService` (`getAll`, `getDetail`, `parsePdf`, `create`) |
| `client/src/pages/NhapKhoPage.jsx` | 2 tab: Lập Phiếu Nhập Kho & Phân Khu (tự nhận diện/tạo mới NCC từ PDF, tự bật "+ Tạo sản phẩm mới từ dòng này" cho dòng chưa khớp với gợi ý giá bán = giá nhập + 3.000đ làm tròn nghìn & quy đổi ĐVT, quét mã vạch/tìm kiếm, highlight ô giá nhập trống, ràng buộc HSD theo loại hàng, phân khu kho) + Lịch sử Phiếu Nhập (lọc NCC, từ-đến ngày, modal xem chi tiết các lô & `so_luong_con_lai`) |
| `client/src/config/navigation.js` | Bật `ready: true` cho `/imports` |
| `client/src/App.jsx` | Khai báo route `/imports` → `NhapKhoPage` |

### Kết quả kiểm tra
- `GET /api/phieu-nhap` không có token → ✅ 401
- `POST /api/phieu-nhap/parse-pdf` bóc tách mẫu hóa đơn PDF, gợi ý `ma_ncc`, đối chiếu dòng khớp & cảnh báo dòng chưa khớp, `gia_nhap: ""` → ✅ 200
- `POST /api/phieu-nhap` thiếu HSD cho hàng có `co_han_su_dung = 1` → ✅ 400
- `POST /api/phieu-nhap` tạo phiếu nhập + lô `chi_tiet_phieu_nhap` + cộng dồn `hang_hoa.so_luong_ton` theo hệ số quy đổi → ✅ 201
- `GET /api/phieu-nhap` & `GET /api/phieu-nhap/:id` → ✅ 200
- `npm.cmd run build` (Vite production build) → ✅ Thành công

**Schema liên quan:**
```
phieu_nhap          : ma_pn, ngay_nhap, tong_tien, ghi_chu, ma_ncc, ma_nd
chi_tiet_phieu_nhap : ma_ctpn, so_luong, gia_nhap, han_su_dung, so_luong_con_lai, ma_pn, ma_hh, ma_dv
```

---

## ✅ Bước 6 — Quản lý Xuất kho (Bán sỉ & Xuất hủy HSD) (UC05)

**Trạng thái:** ✅ Hoàn thành & đã duyệt

### Backend
| File | Mô tả |
|---|---|
| `server/models/phieuXuatModel.js` | `getAll` (tìm kiếm mã phiếu/tên khách/ghi chú, lọc `XUAT_SI`/`XUAT_HUY_HET_HAN`, lọc khoảng ngày), `getById` (chi tiết dòng hàng, khu vực kho, lô đã trừ, công nợ), `getReferenceData` (hàng hóa đang bán, ĐVT, kho, khách hàng), `create` (SQL Transaction: tạo/chọn `khach_hang`, kiểm tra tồn kho, quy đổi đơn vị cơ sở, trừ lô chuẩn FEFO → FIFO trên `chi_tiet_phieu_nhap`, trừ `hang_hoa.so_luong_ton`, tự động ghi nợ `cong_no` khi `tien_khach_tra < tong_tien`) |
| `server/controllers/phieuXuatController.js` | `getList`, `getReferenceData`, `getDetail`, `create` (dùng `req.user.ma_nd`) |
| `server/routes/phieuXuatRoutes.js` | `/api/phieu-xuat/*` (gắn `requireAuth`) |
| `server/server.js` | Khai báo route `/api/phieu-xuat` |

### Frontend
| File | Mô tả |
|---|---|
| `client/src/services/api.js` | Bổ sung `phieuXuatService` (`getAll`, `getDetail`, `getReferenceData`, `create`) |
| `client/src/pages/XuatKhoPage.jsx` | 2 tab: Lập Phiếu Xuất Kho (chọn `XUAT_SI` hoặc `XUAT_HUY_HET_HAN`, quét/tìm sản phẩm kèm tồn & vị trí kho, chọn ĐVT xuất ưu tiên đơn vị lớn khi bán sỉ, tự điền giá bán, khách hàng mới/cũ, tính tiền thừa/ghi nợ, chọn đích danh lô khi xuất hủy) + Lịch sử Phiếu Xuất (tìm kiếm, lọc loại & ngày, modal xem chi tiết mặt hàng, khu vực, lô HSD) |
| `client/src/config/navigation.js` | Bật `ready: true` cho `/exports` |
| `client/src/App.jsx` | Khai báo route `/exports` → `XuatKhoPage` |

### Kết quả kiểm tra
- `GET /api/phieu-xuat/danh-muc` không có token → ✅ 401
- `GET /api/phieu-xuat/danh-muc` có token → ✅ 200 (23 sản phẩm, 42 ĐVT, 5 khu vực kho, 1 khách hàng)
- `GET /api/phieu-xuat` (lọc `XUAT_SI`, `XUAT_HUY_HET_HAN`, `search`, `tu_ngay`–`den_ngay`) & `GET /api/phieu-xuat/:id` → ✅ 200
- `POST /api/phieu-xuat` (`XUAT_SI` và `XUAT_HUY_HET_HAN`) trừ đúng `hang_hoa.so_luong_ton` & `chi_tiet_phieu_nhap.so_luong_con_lai` theo FEFO → ✅ Đạt
- `npm.cmd run build` (Vite production build) → ✅ Thành công (5.02s)

**Schema liên quan:**
```
phieu_xuat          : ma_px, ngay_xuat, loai_xuat ('XUAT_SI' | 'XUAT_HUY_HET_HAN'), tong_tien, ghi_chu, ma_nd
chi_tiet_phieu_xuat : ma_ctpx, so_luong, don_gia, thanh_tien, ma_px, ma_hh, ma_dv, ma_ctpn
khach_hang          : ma_kh, ten_kh, so_dien_thoai, dia_chi
cong_no             : ma_cn, loai, so_tien, ngay_ghi, ghi_chu, ma_kh, ma_hd
```

---

## ✅ Bước 7 — Quản lý Tồn kho & Cảnh báo Sắp hết hàng / Sắp hết hạn (UC06)

**Trạng thái:** ✅ Hoàn thành & đã duyệt

### Backend
| File | Mô tả |
|---|---|
| `server/models/tonKhoModel.js` | `getThongKe` (tổng mặt hàng đang bán, tổng giá trị vốn tồn kho `so_luong_ton * gia_nhap`, số mặt hàng sắp hết/hết hàng, số lô hết hạn/sắp hết hạn ≤30 ngày), `getSanPhamTonKho` (tìm kiếm, lọc khu vực/loại hàng/trạng thái tồn `TAT_CA`/`SAP_HET`/`HET_HANG`/`BINH_THUONG`/`CANH_BAO`, kèm ĐVT quy đổi & HSD gần nhất của lô còn hàng), `getLoHang` (các lô `so_luong_con_lai > 0` nối `hang_hoa`, `phieu_nhap`, `nha_cung_cap`, `khu_vuc_kho`, lọc `DA_HET_HAN`/`SAP_HET_HAN`/`CON_HAN`/`KHONG_HSD`/`CANH_BAO`, tính `DATEDIFF` số ngày còn lại, sắp xếp FEFO), `updateTonToiThieu` |
| `server/controllers/tonKhoController.js` | `getThongKe`, `getSanPhamTonKho`, `getLoHang`, `updateTonToiThieu` |
| `server/routes/tonKhoRoutes.js` | `/api/ton-kho/*` (gắn `requireAuth`) |
| `server/server.js` | Khai báo route `/api/ton-kho` |

### Frontend
| File | Mô tả |
|---|---|
| `client/src/services/api.js` | Bổ sung `tonKhoService` (`getThongKe`, `getSanPhamTonKho`, `getLoHang`, `updateTonToiThieu`) |
| `client/src/pages/TonKhoPage.jsx` | 4 thẻ thống kê tổng quan (bấm thẻ cảnh báo lọc nhanh danh sách/chuyển tab) + Tab 1: Tồn kho & Mức tối thiểu (tìm kiếm, lọc kho/loại/tình trạng tồn, sửa nhanh `ton_toi_thieu` trực tiếp trên dòng, nút "Nhập thêm" → `/imports`) + Tab 2: Theo dõi Lô hàng & HSD theo FEFO (nhãn màu Đỏ/Cam/Xanh, nút "Xuất hủy lô" → `/exports` cho lô hết hạn) |
| `client/src/config/navigation.js` | Bật `ready: true` cho `/inventory` |
| `client/src/App.jsx` | Khai báo route `/inventory` → `TonKhoPage` |

### Kết quả kiểm tra
- `GET /api/ton-kho/thong-ke` không có token → ✅ 401
- `GET /api/ton-kho/thong-ke` có token → ✅ 200 (22 mặt hàng, 25 lô còn hàng, 2 cảnh báo tồn, 13 lô cảnh báo HSD)
- `GET /api/ton-kho/san-pham` (đầy đủ & lọc `SAP_HET`, `HET_HANG`, `BINH_THUONG`, `CANH_BAO`) → ✅ 200
- `GET /api/ton-kho/lo-hang` (đầy đủ & lọc `CANH_BAO`, `DA_HET_HAN`, `SAP_HET_HAN`, `CON_HAN`, `KHONG_HSD`) → ✅ 200
- `PATCH /api/ton-kho/san-pham/:id/ton-toi-thieu` → ✅ 200
- `npm.cmd run build` (Vite production build) → ✅ Thành công (7.93s)

---

## ✅ Bước 8 — Bán hàng tại quầy (POS) & Quản lý Hóa đơn (UC08)

**Trạng thái:** ✅ Hoàn thành & đã duyệt

### Backend
| File | Mô tả |
|---|---|
| `server/models/hoaDonModel.js` | `getPosReferenceData` (sản phẩm đang bán sắp theo bán chạy, ĐVT quy đổi, loại hàng, khách hàng kèm dư nợ), `getAll` (tìm kiếm `#id`/id, tên khách, SĐT, tên sản phẩm/mã vạch, lọc ngày & trạng thái nợ, `STRING_AGG` danh sách sản phẩm), `getById` (chi tiết hóa đơn, khách hàng, mặt hàng, công nợ), `create` (SQL Transaction: tự chọn/tạo `khach_hang`, bắt buộc SĐT hoặc Địa chỉ khi trả thiếu ghi nợ, tính tiền thừa/ghi nợ `cong_no`, trừ lô chuẩn FEFO → FIFO trên `chi_tiet_phieu_nhap`, trừ `hang_hoa.so_luong_ton`, lưu `hoa_don` & `chi_tiet_hoa_don`, lưu giờ địa phương hoặc `GETDATE()`) |
| `server/controllers/hoaDonController.js` | `getReferenceData`, `getList`, `getDetail`, `create` (dùng `req.user.ma_nd`) |
| `server/routes/hoaDonRoutes.js` | `/api/hoa-don/*` (gắn `requireAuth`) |
| `server/server.js` | Khai báo route `/api/hoa-don` |

### Frontend
| File | Mô tả |
|---|---|
| `client/src/services/api.js` | Bổ sung `hoaDonService` (`getReferenceData`, `getAll`, `getDetail`, `create`) |
| `client/src/pages/BanHangPosPage.jsx` | 2 tab: Bán hàng tại quầy POS (bên trái quét mã vạch Enter thêm nhanh/cộng dồn + lọc loại hàng + lưới sản phẩm bán chạy; bên phải giỏ hàng đa đơn vị tính + tăng/giảm số lượng + khách hàng cũ/mới + nút mệnh giá nhanh `Đủ tiền`/`50k`–`500k` + tự động cảnh báo & bắt buộc SĐT/Địa chỉ khi trả thiếu + Modal xem trước & in hóa đơn khổ K80) + Lịch sử Hóa đơn bán lẻ (tìm `#id`, tên khách, SĐT, tên sản phẩm, lọc ngày & trạng thái nợ, xem & in lại K80) |
| `client/src/config/navigation.js` | Bật `ready: true` cho `/pos` |
| `client/src/App.jsx` | Khai báo route `/pos` → `BanHangPosPage` |

### Kết quả kiểm tra
- `GET /api/hoa-don` không có token → ✅ 401
- `GET /api/hoa-don/danh-muc` → ✅ 200 (22 sản phẩm, 42 ĐVT, 6 loại hàng, 3 khách hàng)
- `POST /api/hoa-don` (trả đủ có tiền thừa `10.000đ`) → ✅ 201, trừ đúng `hang_hoa.so_luong_ton` (`381 → 379`) & lô `chi_tiet_phieu_nhap` (`381 → 379`) theo FEFO
- `POST /api/hoa-don` (trả thiếu không có SĐT/Địa chỉ) → ✅ 400
- `POST /api/hoa-don` (trả thiếu có tên khách mới + SĐT) → ✅ 201, tự sinh `khach_hang` & ghi bản ghi `NO` vào `cong_no`
- `GET /api/hoa-don` (tìm `#id`, tên khách, SĐT, tên sản phẩm, lọc `CO_NO`) & `GET /api/hoa-don/:id` → ✅ 200
- `npm.cmd run build` (Vite production build) → ✅ Thành công (3.94s)

**Schema liên quan:**
```
hoa_don          : ma_hd, ngay_lap, tong_tien, tien_khach_dua, tien_thua, ma_kh, ma_nd
chi_tiet_hoa_don : ma_cthd, so_luong, don_gia, thanh_tien, ma_hd, ma_hh, ma_dv, ma_ctpn
khach_hang       : ma_kh, ten_kh, so_dien_thoai, dia_chi
cong_no          : ma_cn, loai ('NO' | 'TRA'), so_tien, ngay_ghi, ghi_chu, ma_kh, ma_hd
```

---

## ✅ Bước 9 — Quản lý Đổi trả hàng hóa (UC09 / UC10)

**Trạng thái:** ✅ Hoàn thành & đã duyệt

### Backend
| File | Mô tả |
|---|---|
| `server/models/doiTraModel.js` | `getReferenceData` (sản phẩm đang bán & ĐVT cho đổi hàng), `traCuuHoaDon` (tra cứu theo `#id`/id, tên khách hàng, SĐT; tính `so_luong_da_tra`, `so_luong_con_co_the_tra`, nợ còn lại trên hóa đơn), `create` (SQL Transaction: hỗ trợ `TRA_HOAN_TIEN`/`TRA_HANG` và `DOI_SAN_PHAM`/`DOI_HANG`, hoàn tồn `hang_hoa.so_luong_ton` & lô gần nhất `chi_tiet_phieu_nhap.so_luong_con_lai`, xuất kho hàng đổi mới chuẩn FEFO → FIFO, tính `tien_chenh_lech = tong_tien_hang_moi - tong_tien_hang_tra`, trừ bớt `cong_no` nếu hóa đơn còn nợ, lưu `phieu_doi_tra`), `getAll` (tìm kiếm `#id`, `#ma_hd`, khách hàng, sản phẩm, lọc loại & khoảng ngày), `getById` (chi tiết phiếu đổi trả, hóa đơn gốc, sản phẩm trả/đổi, trừ công nợ) |
| `server/controllers/doiTraController.js` | `getReferenceData`, `traCuuHoaDon`, `getList`, `getDetail`, `create` (dùng `req.user.ma_nd`) |
| `server/routes/doiTraRoutes.js` | `/api/doi-tra/*` (gắn `requireAuth`) |
| `server/server.js` | Khai báo route `/api/doi-tra` |

### Frontend
| File | Mô tả |
|---|---|
| `client/src/services/api.js` | Bổ sung `doiTraService` (`getReferenceData`, `traCuuHoaDon`, `create`, `getAll`, `getDetail`) |
| `client/src/pages/DoiTraPage.jsx` | 2 tab: Tiếp nhận Đổi / Trả hàng (Bước 1 tra cứu hóa đơn gốc theo mã/tên/SĐT; Bước 2 chọn Trả hàng hoàn tiền hoặc Đổi sang sản phẩm khác; Bước 3 chọn sản phẩm & SL trả có giới hạn theo SL còn lại + lý do + khung chọn sản phẩm mới khi đổi hàng; Bước 4 tổng kết tài chính nổi bật Khách trả thêm / Cửa hàng hoàn lại + tùy chọn trừ công nợ + Modal xem trước xác nhận) + Lịch sử Đổi trả hàng hóa (tìm kiếm, lọc loại & ngày, Modal xem chi tiết) |
| `client/src/config/navigation.js` | Bật `ready: true` cho `/returns` |
| `client/src/App.jsx` | Khai báo route `/returns` → `DoiTraPage` |

### Kết quả kiểm tra
- `GET /api/doi-tra` không có token → ✅ 401
- `GET /api/doi-tra/danh-muc` → ✅ 200 (22 sản phẩm, 42 ĐVT)
- `GET /api/doi-tra/tra-cuu-hoa-don` (theo `#id`, tên khách hàng, SĐT) → ✅ 200
- `POST /api/doi-tra` vượt số lượng mua → ✅ 400
- `POST /api/doi-tra` (`TRA_HANG` / `TRA_HOAN_TIEN`) → ✅ 201, hoàn tồn kho & tự động trừ `cong_no` khi hóa đơn đang còn nợ, cập nhật đúng số lượng còn có thể trả
- `POST /api/doi-tra` (`DOI_HANG` / `DOI_SAN_PHAM`) → ✅ 201, hoàn tồn sản phẩm trả & trừ tồn FEFO → FIFO sản phẩm mới chính xác, tính đúng `chenh_lech`
- `GET /api/doi-tra` (lọc theo loại & từ khóa) & `GET /api/doi-tra/:id` → ✅ 200
- `npm.cmd run build` (Vite production build) → ✅ Thành công (3.85s)

**Schema liên quan:**
```
phieu_doi_tra : ma_dt, ngay_doi_tra, loai_doi_tra ('TRA_HOAN_TIEN' | 'DOI_SAN_PHAM'), so_luong_tra, so_luong_doi, tien_chenh_lech, ly_do, ma_hd, ma_hh_tra, ma_dv_tra, ma_hh_doi, ma_dv_doi, ma_nd
```

---

## ✅ Bước 10 — Quản lý Khách hàng & Công nợ (UC10–UC13)

**Trạng thái:** ✅ Hoàn thành & đã duyệt

### Backend
| File | Mô tả |
|---|---|
| `server/models/khachHangModel.js` | `getAll` (tìm kiếm tên/SĐT/địa chỉ, lọc `TAT_CA`/`DANG_NO`/`KHONG_NO`, tổng hợp `so_giao_dich`, `tong_tien_da_mua`, `tong_no` & `summary` toàn tiệm), `getById` (thông tin khách hàng, lịch sử mua hàng gộp `hoa_don` + `phieu_xuat` kèm chi tiết sản phẩm, phân bổ công nợ `khoan_no` gồm nợ ban đầu/đã trả/còn nợ & `lich_su_tra_no`), `update` (kiểm tra `ten_kh` bắt buộc & cập nhật SĐT/địa chỉ), `traNo` (SQL Transaction khóa `cong_no WITH (UPDLOCK, HOLDLOCK)`, hỗ trợ thu theo `ma_cn` cụ thể hoặc tự động phân bổ FIFO từ khoản nợ cũ nhất, kiểm tra `so_tien_tra > 0` và không vượt nợ, ghi nhận dòng `TRA` vào `cong_no` kèm `ngay_tra` thực tế & `ghi_chu`) |
| `server/controllers/khachHangController.js` | `getList`, `getDetail`, `update`, `traNo` (dùng `req.user.ma_nd`) |
| `server/routes/khachHangRoutes.js` | `/api/khach-hang/*` (gắn `requireAuth`) |
| `server/server.js` | Khai báo route `/api/khach-hang` |

### Frontend
| File | Mô tả |
|---|---|
| `client/src/services/api.js` | Bổ sung `khachHangService` (`getAll`, `getDetail`, `update`, `traNo`) |
| `client/src/pages/KhachHangCongNoPage.jsx` | 3 thẻ thống kê tổng quan (Tổng số khách hàng, Số khách đang có nợ, Tổng dư nợ phải thu) + Thanh tìm kiếm tên/SĐT/địa chỉ & lọc `Tất cả` / `Đang có nợ` / `Đã thanh toán đủ` + Bảng khách hàng & công nợ (nút `Thu nợ` nổi bật + Modal thu nợ tự tính số tiền còn nợ sau trả, hỗ trợ chọn khoản nợ hoặc trừ FIFO từ nợ cũ nhất + nút `Chi tiết / Lịch sử` mở Drawer 3 phần: Sửa thông tin, Lịch sử mua hàng & tra cứu hóa đơn, Chi tiết từng khoản nợ & lịch sử các lần trả nợ kèm ngày trả) |
| `client/src/config/navigation.js` | Cập nhật đường dẫn `/customers` và bật `ready: true` |
| `client/src/App.jsx` | Khai báo route `/customers` → `KhachHangCongNoPage` |

### Kết quả kiểm tra
- `GET /api/khach-hang` không có token → ✅ 401
- `GET /api/khach-hang` (đầy đủ + `summary`, lọc `DANG_NO`/`KHONG_NO`, tìm kiếm) → ✅ 200
- `GET /api/khach-hang/:id` (kiểm tra gộp `hoa_don` + `phieu_xuat`, danh sách sản phẩm, `khoan_no`) → ✅ 200
- `PUT /api/khach-hang/:id` (`ten_kh` rỗng → ✅ 400; cập nhật hợp lệ → ✅ 200)
- `POST /api/khach-hang/:id/tra-no` (`so_tien_tra <= 0` hoặc vượt nợ → ✅ 400; trả từng phần theo `ma_cn` & trả tổng phân bổ FIFO qua nhiều khoản nợ → ✅ 201, đối chiếu SQL Server giảm đúng dư nợ về `0` và lưu đầy đủ lịch sử `TRA`)
- `npm.cmd run build` (Vite production build) → ✅ Thành công (4.11s)

**Schema liên quan:**
```
khach_hang : ma_kh, ten_kh, so_dien_thoai, dia_chi
cong_no    : ma_cn, loai ('NO' | 'TRA'), so_tien, ngay_ghi, ghi_chu, ma_kh, ma_hd
```

---

## ✅ Bước 11 — Báo cáo Thống kê & Sao lưu Dữ liệu Hệ thống (UC14, UC15)

**Trạng thái:** ✅ Hoàn thành (11/11 bước) · ⏳ Đang chờ bạn duyệt giao diện cuối dự án

### Backend
| File | Mô tả |
|---|---|
| `server/models/baoCaoModel.js` | `getDoanhThu` (lọc `tu_ngay`–`den_ngay`, nhóm `NGAY`/`THANG`, tính doanh thu bán lẻ `hoa_don`, bán sỉ `phieu_xuat` `XUAT_SI`, hoàn trả `phieu_doi_tra`, doanh thu thuần, tổn thất xuất hủy `XUAT_HUY_HET_HAN`, giá vốn & lợi nhuận ước tính, chuỗi `doanhThuTheoThoiGian[]`), `getDoanhThuSanPham` (quy đổi đơn vị cơ sở từ `chi_tiet_hoa_don` + `chi_tiet_phieu_xuat`, lọc tên/mã vạch & `ma_loai`, xếp theo doanh thu giảm dần), `getTonKho` (định giá vốn chính xác theo lô & đơn vị cơ sở, tổng hợp theo khu vực kho & trạng thái `BINH_THUONG`/`SAP_HET`/`HET_HANG`), `getCongNo` (dư nợ phải thu & danh sách khách hàng `tong_no > 0` kèm SĐT, địa chỉ, số khoản nợ chưa tất toán, ngày phát sinh gần nhất), `backupDatabase` (thực thi SQL Server `BACKUP DATABASE [ql_taphoa] TO DISK = ...` vào `server/backups/`, tự động fallback JSON 15 bảng nếu bị giới hạn quyền), `getBackupHistory`, `resolveBackupFilePath` |
| `server/controllers/baoCaoController.js` | `getDoanhThu`, `getDoanhThuSanPham`, `getTonKho`, `getCongNo`, `getBackups`, `backupDatabase` (dùng `req.user.ma_nd`), `downloadBackup` |
| `server/routes/baoCaoRoutes.js` | `/api/bao-cao/*` (gắn `requireAuth`) |
| `server/server.js` | Khai báo route `/api/bao-cao` |

### Frontend
| File | Mô tả |
|---|---|
| `client/src/services/api.js` | Bổ sung `baoCaoService` (`getDoanhThu`, `getDoanhThuSanPham`, `getTonKho`, `getCongNo`, `getBackups`, `backupDatabase`, `downloadBackup`) |
| `client/src/pages/BaoCaoSaoLuuPage.jsx` | Bộ lọc nhanh (`Hôm nay`, `7 ngày qua`, `Tháng này`, `Tháng trước`) & tùy chỉnh `Từ ngày → Đến ngày` + nhóm `Ngày`/`Tháng`, nút `Sao lưu dữ liệu (Backup)` & Modal lịch sử/tải file sao lưu; 4 thẻ KPI (Doanh thu thuần & LN ước tính, Doanh thu bán lẻ & bán sỉ, Tổn thất hủy & hoàn trả, Tổng dư nợ khách hàng); 3 Tab kèm nút `Xuất Excel (CSV)` & `In báo cáo`: Tab 1 (Biểu đồ cột doanh thu theo ngày/tháng + Bảng doanh thu chi tiết từng sản phẩm), Tab 2 (Thống kê hàng tồn kho theo khu vực & sản phẩm), Tab 3 (Danh sách khách hàng đang nợ & tổng hợp dư nợ) |
| `client/src/config/navigation.js` | Bật `ready: true` cho `/reports` (Bước 11) |
| `client/src/App.jsx` | Khai báo route `/reports` → `BaoCaoSaoLuuPage` |
| `client/src/components/layout/Sidebar.jsx` | Đồng bộ tiến độ `Bước 11 / 11` |
| `client/src/pages/TongQuanPage.jsx` | Đồng bộ badge hoàn tất `BƯỚC 11 / 11 — Hoàn tất Toàn bộ Hệ thống (UC01–UC15)` |
| `client/src/index.css` | Bổ sung quy tắc `@media print` hỗ trợ in báo cáo nhiều trang |

### Kết quả kiểm tra
- `GET /api/bao-cao/doanh-thu` không có token → ✅ 401
- `GET /api/bao-cao/doanh-thu?tu_ngay=2026-12-01&den_ngay=2026-11-01` → ✅ 400
- `GET /api/bao-cao/doanh-thu` (`kieu_xem=NGAY` & `THANG`) → ✅ 200 (Doanh thu bán lẻ `1.358.000 đ` từ 6 HĐ, bán sỉ `1.903.000 đ` từ 7 phiếu, hoàn trả `48.000 đ` từ 2 lượt, doanh thu thuần `3.213.000 đ`, tổn thất xuất hủy `2.251.000 đ`, chuỗi 30 ngày / 1 tháng)
- `GET /api/bao-cao/san-pham` (đầy đủ & lọc `search=Tiger`) → ✅ 200 (14 mặt hàng đã bán, tổng 154 ĐV cơ sở, tổng doanh thu `3.261.000 đ`)
- `GET /api/bao-cao/ton-kho` (đầy đủ & lọc `SAP_HET`) → ✅ 200 (22 mặt hàng, 2.719 ĐV cơ sở, tổng giá trị vốn `32.642.645 đ` qua 4 khu vực kho, 15 bình thường / 5 sắp hết / 2 hết hàng)
- `GET /api/bao-cao/cong-no` → ✅ 200 (2 khách hàng đang nợ, 3 khoản chưa tất toán, tổng dư nợ `634.000 đ`)
- `POST /api/bao-cao/backup` → ✅ 201 (`ql_taphoa_backup_20261130_205643.bak` lưu tại `server/backups/`, dung lượng `7.40 MB` = `7.758.336` bytes), `GET /api/bao-cao/backups` → ✅ 200, `GET /api/bao-cao/backup/:fileName/download` → ✅ 200
- `npm.cmd run build` (Vite production build) → ✅ Thành công (4.43s)

---

## 📊 Tổng kết Kiến trúc 11/11 Bước Hoàn thành

| Bước | File FE chính | File BE chính |
|---|---|---|
| 4 — Hàng hóa & ĐVT | `HangHoaPage.jsx` | `sanPhamModel.js`, `loaiHangModel.js` |
| 5 — Nhập kho | `NhapKhoPage.jsx` | `phieuNhapModel.js` |
| 6 — Xuất kho | `XuatKhoPage.jsx` | `phieuXuatModel.js` |
| 7 — Tồn kho & Cảnh báo | `TonKhoPage.jsx` | `tonKhoModel.js` |
| 8 — Bán hàng POS | `BanHangPosPage.jsx` | `hoaDonModel.js` |
| 9 — Đổi trả | `DoiTraPage.jsx` | `doiTraModel.js` |
| 10 — Khách hàng & Công nợ | `KhachHangCongNoPage.jsx` | `khachHangModel.js` |
| 11 — Báo cáo & Sao lưu | `BaoCaoSaoLuuPage.jsx` | `baoCaoModel.js` |

---

## 🔧 Ghi chú kỹ thuật quan trọng

| Vấn đề | Giải pháp |
|---|---|
| Node.js PATH không persist | Luôn prefix: `$env:PATH = "C:\Program Files\nodejs;$env:PATH"` |
| npm.ps1 bị block bởi ExecutionPolicy | Dùng `npm.cmd` thay vì `npm` trong PowerShell |
| SQL Server không tự khởi động | Chạy `Start-Service MSSQLSERVER` trước khi start server |
| Windows Auth cho SQL Server | Dùng `mssql/msnodesqlv8` driver (không dùng standard `mssql`) |
| msnodesqlv8 phiên bản | `@6.2.2` tương thích Node 26 (`@4.4.3` không tương thích) |
| Multer phiên bản | `@2.0.2` (tránh lỗ hổng bảo mật của `@1.x`) |
| Tailwind CSS | v4 — dùng `@tailwindcss/vite` plugin, không dùng PostCSS |

## 🚀 Khởi động server & client

```powershell
# Khởi động SQL Server (nếu chưa chạy)
Start-Service MSSQLSERVER

# Backend (cổng 5000)
$env:PATH = "C:\Program Files\nodejs;$env:PATH"
cd /d "d:\Lương An Vinh\TapHoa\server"
node server.js

# Frontend (cổng 5173) — mở terminal mới
$env:PATH = "C:\Program Files\nodejs;$env:PATH"
cd /d "d:\Lương An Vinh\TapHoa\client"
npm.cmd run dev
```

---

## 📌 Nhắc nhở cuối dự án

> Khi hoàn thành **tất cả 11 bước**, nhắc tác giả:
> - Ẩn hoặc xóa tab **"Tiến độ dự án & Kiểm tra kỹ thuật"** trong `TongQuanPage.jsx`
> - Cân nhắc redirect `/` thẳng vào màn hình POS hoặc Dashboard báo cáo

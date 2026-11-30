# 🛒 HỆ THỐNG QUẢN LÝ KHO VÀ HỖ TRỢ BÁN HÀNG CỬA HÀNG TẠP HÓA

> **📌 QUY TẮC BẮT BUỘC DÀNH CHO AI CODING ASSISTANT (VIBE CODE RULES):**
> 1. **TUYỆT ĐỐI KHÔNG** tự ý code nhiều chức năng cùng lúc. Phải thực hiện tuần tự **từng Bước (Step)** theo đúng lộ trình bên dưới.
> 2. Sau khi hoàn thành xong code của **01 Bước**, AI phải **DỪNG LẠI**, tóm tắt những file đã tạo/sửa, hướng dẫn cách chạy thử nghiệm (test) và chờ lệnh xác nhận từ người dùng (ví dụ: *"OK, làm tiếp bước tiếp theo"*).
> 3. **KHÔNG ĐƯỢC PHÉP** chuyển sang bước kế tiếp khi chưa có sự đồng ý kiểm duyệt của người dùng.
> 4. Mọi truy vấn dữ liệu, tên bảng, tên cột và logic nghiệp vụ phải tuân thủ **100%** đặc tả cơ sở dữ liệu và quy tắc nghiệp vụ trong tài liệu này.

---

## 1. Kiến trúc & Công nghệ (Tech Stack)
- **Mô hình kiến trúc:** MVC (Model – View – Controller), tách biệt rõ ràng Frontend và Backend RESTful API (hoặc Fullstack MVC).
- **Frontend:** ReactJS (hoặc HTML5/CSS3/JS + Bootstrap 5 / Tailwind CSS) – Giao diện hiện đại, trực quan, thao tác nhanh bằng bàn phím & máy quét mã vạch (Barcode Scanner), hỗ trợ xuất hóa đơn in nhiệt/PDF.
- **Backend:** Node.js (ExpressJS) hoặc ASP.NET Core MVC (tổ chức chuẩn thư mục `Models/`, `Views/`, `Controllers/`).
- **Database:** Microsoft SQL Server (`ql_taphoa`) – Sử dụng T-SQL.
- **Lưu trữ hình ảnh:** Lưu file ảnh vào thư mục tĩnh trên server (ví dụ: `/public/uploads/products/`) và chỉ lưu đường dẫn chuỗi (`VARCHAR(255)`) vào cột `hinh_anh` trong CSDL.

---

## 2. Cấu trúc Cơ sở dữ liệu (`ql_taphoa` - SQL Server)

Hệ thống gồm **15 bảng** đã khởi tạo trong SQL Server:

1. `nguoi_dung` (`ma_nd`, `ten_dang_nhap`, `mat_khau`, `ho_ten`)
2. `nha_cung_cap` (`ma_ncc`, `ten_ncc`, `so_dien_thoai`, `dia_chi`, `san_pham_thuong_hieu`, `nhom_hang`)
3. `khu_vuc_kho` (`ma_khu_vuc`, `ten_khu_vuc`, `mo_ta`)
4. `loai_hang` (`ma_loai`, `ten_loai`, `co_han_su_dung` [BIT: 1/0], `mo_ta`)
5. `hang_hoa` (`ma_hh`, `ma_vach`, `ten_hh`, `hinh_anh`, `so_luong_ton`, `ton_toi_thieu`, `trang_thai` ['DANG_BAN'/'NGUNG_BAN'], `ma_loai`, `ma_khu_vuc`)
6. `don_vi_tinh` (`ma_dv`, `ten_dv`, `he_so_quy_doi`, `gia_ban`, `la_don_vi_co_so` [BIT], `ma_hh`)
7. `phieu_nhap` (`ma_pn`, `ngay_nhap`, `tong_tien`, `ghi_chu`, `ma_ncc`, `ma_nd`)
8. `chi_tiet_phieu_nhap` (`ma_ctpn`, `so_luong`, `gia_nhap`, `han_su_dung`, `so_luong_con_lai`, `ma_pn`, `ma_hh`, `ma_dv`)
9. `phieu_xuat` (`ma_px`, `ngay_xuat`, `loai_xuat` ['XUAT_SI'/'XUAT_HUY_HET_HAN'], `tong_tien`, `ghi_chu`, `ma_nd`)
10. `chi_tiet_phieu_xuat` (`ma_ctpx`, `so_luong`, `don_gia`, `thanh_tien`, `ma_px`, `ma_hh`, `ma_dv`, `ma_ctpn`)
11. `khach_hang` (`ma_kh`, `ten_kh`, `so_dien_thoai`, `dia_chi`)
12. `hoa_don` (`ma_hd`, `ngay_lap`, `tong_tien`, `tien_khach_dua`, `tien_thua`, `ma_kh`, `ma_nd`)
13. `chi_tiet_hoa_don` (`ma_cthd`, `so_luong`, `don_gia`, `thanh_tien`, `ma_hd`, `ma_hh`, `ma_dv`, `ma_ctpn`)
14. `cong_no` (`ma_cn`, `loai` ['NO'/'TRA'], `so_tien`, `ngay_ghi`, `ghi_chu`, `ma_kh`, `ma_hd`)
15. `phieu_doi_tra` (`ma_dt`, `ngay_doi_tra`, `loai_doi_tra` ['DOI_SAN_PHAM'/'TRA_HOAN_TIEN'], `so_luong_tra`, `so_luong_doi`, `tien_chenh_lech`, `ly_do`, `ma_hd`, `ma_hh_tra`, `ma_dv_tra`, `ma_hh_doi`, `ma_dv_doi`, `ma_nd`)

---

## 3. Quy tắc nghiệp vụ cốt lõi (Bắt buộc tuân thủ)

1. **Quy đổi đơn vị tính cơ sở:**
   - Mọi số lượng tồn kho (`hang_hoa.so_luong_ton` và `chi_tiet_phieu_nhap.so_luong_con_lai`) **luôn lưu theo đơn vị cơ sở nhỏ nhất** (có `he_so_quy_doi = 1`, ví dụ: Chai, Gói).
   - Khi nhập/bán/xuất theo đơn vị lớn hơn (Lốc, Thùng), hệ thống tự động nhân với `he_so_quy_doi` để cộng/trừ tồn kho chính xác.
2. **Thuật toán xuất trừ tồn kho ưu tiên (FEFO $\rightarrow$ FIFO):**
   - Áp dụng cho cả **Lập hóa đơn bán hàng** và **Lập phiếu xuất kho**.
   - Truy vấn các lô còn tồn (`so_luong_con_lai > 0`) sắp xếp theo:
     1. Ưu tiên hàng có hạn sử dụng (`han_su_dung IS NOT NULL`) trước, `han_su_dung ASC` (**FEFO** – Hết hạn trước xuất trước).
     2. Nếu cùng hạn sử dụng hoặc hàng lâu dài (`han_su_dung IS NULL`), sắp xếp `ma_pn ASC` (**FIFO** – Nhập kho trước xuất trước).
   - Lưu vết `ma_ctpn` vào `chi_tiet_hoa_don` / `chi_tiet_phieu_xuat`. Nếu 1 dòng bán cần trừ qua 2 lô, tách thành 2 bản ghi chi tiết tương ứng.
3. **Ngừng kinh doanh thay cho xóa vật lý:**
   - Không `DELETE` hàng hóa đã phát sinh giao dịch; chuyển `trang_thai = 'NGUNG_BAN'` để ẩn khỏi màn hình bán hàng mới nhưng vẫn giữ nguyên lịch sử hóa đơn cũ.
4. **Quy trình Bán hàng, Khách hàng & Công nợ tại quầy:**
   - Từ `ten_kh` nhập trên hóa đơn: tự động tìm hoặc khởi tạo hồ sơ trong `khach_hang`.
   - Tính `tien_thua = tien_khach_dua - tong_tien`:
     - Nếu `tien_thua > 0`: Trả tiền thừa cho khách và tự động mở hộp thoại **In hóa đơn**.
     - Nếu `tien_thua == 0`: Lưu hóa đơn bình thường (chỉ in nếu khách yêu cầu).
     - Nếu `tien_thua < 0`: Khách thanh toán thiếu $\rightarrow$ **Bắt buộc** nhập `so_dien_thoai` hoặc `dia_chi` khách hàng, tự động tạo bản ghi `loai = 'NO'`, `so_tien = ABS(tien_thua)` trong bảng `cong_no` (cộng dồn vào tổng dư nợ của khách).
5. **Quy trình Đổi trả hàng hóa:**
   - Tra cứu hóa đơn gốc bằng `ma_hd` hoặc `ten_kh` (trường hợp khách làm mất hóa đơn giấy).
   - Cộng lại tồn kho sản phẩm khách trả (`hang_hoa.so_luong_ton` và lô nhập).
   - Nếu `DOI_SAN_PHAM`: Lấy giá trị hàng trả trừ giá trị hàng mới để tính tiền khách phải bù thêm hoặc tiền cửa hàng hoàn lại, đồng thời trừ tồn kho sản phẩm mới theo FEFO/FIFO.

---

## 4. Lộ trình triển khai từng bước (BẮT BUỘC CHỜ KIỂM DUYỆT SAU MỖI BƯỚC)

### 🚦 BƯỚC 1: Khởi tạo cấu trúc dự án & Kết nối SQL Server
- Tạo khung thư mục chuẩn mô hình MVC (`client` và `server`).
- Cấu hình kết nối tới SQL Server database `ql_taphoa`, cấu hình middleware upload hình ảnh (`multer`) vào thư mục `/uploads/products`.
- Tạo Layout giao diện chính (Sidebar menu điều hướng đầy đủ các phân hệ, Header hiển thị tài khoản).
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT.**

### 🚦 BƯỚC 2: Quản lý tài khoản (`UC01`)
- Xây dựng trang **Đăng nhập** (`ten_dang_nhap`, `mat_khau`), xác thực với bảng `nguoi_dung` (hỗ trợ kiểm tra bcrypt / mật khẩu mẫu).
- Xây dựng chức năng **Đổi mật khẩu** (nhập mật khẩu cũ, mật khẩu mới, xác nhận mật khẩu mới) và **Đăng xuất**.
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT.**

### 🚦 BƯỚC 3: Quản lý Nhà cung cấp & Khu vực kho (`UC03`)
- CRUD **Khu vực kho** (`khu_vuc_kho`: mã khu vực, tên khu vực, mô tả).
- CRUD **Nhà cung cấp** (`nha_cung_cap`: tên, SĐT, địa chỉ, sản phẩm thương hiệu, nhóm hàng).
- Bộ lọc hiển thị danh sách nhà cung cấp theo **nhóm ngành hàng** (Đồ uống, Bánh kẹo, Gia vị...) và hiển thị toàn bộ.
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT.**

### 🚦 BƯỚC 4: Quản lý Hàng hóa & Đa đơn vị tính (`UC02`)
- CRUD **Loại hàng** (`loai_hang`: phân biệt hàng lâu dài và hàng có hạn sử dụng `co_han_su_dung`).
- CRUD **Hàng hóa** (`hang_hoa` + `don_vi_tinh`):
  - Upload và hiển thị **hình ảnh sản phẩm** (`hinh_anh`).
  - Nhập/quét **mã vạch riêng** (`ma_vach`), chọn khu vực kho, mức tồn tối thiểu.
  - Cấu hình **nhiều đơn vị tính** (1 đơn vị cơ sở `he_so_quy_doi = 1` + các đơn vị quy đổi Lốc/Thùng kèm giá bán riêng).
  - Cập nhật giá bán linh hoạt theo thị trường.
  - Nút **Ngừng bán / Mở bán lại** (`trang_thai = 'NGUNG_BAN' / 'DANG_BAN'`).
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT.**

### 🚦 BƯỚC 5: Quản lý Nhập kho & Phân khu (`UC04`)
- Giao diện lập **Phiếu nhập kho** (`phieu_nhap` + `chi_tiet_phieu_nhap`) từ phiếu giao của nhà cung cấp.
- Hỗ trợ thêm nhanh sản phẩm mới nếu phiếu giao có hàng mới.
- Phân loại sản phẩm về đúng khu vực kho, bắt buộc nhập `han_su_dung` nếu thuộc loại hàng có HSD.
- Lưu phiếu nhập $\rightarrow$ Tự động quy đổi về đơn vị cơ sở, lưu `so_luong_con_lai` cho từng lô và cộng dồn `hang_hoa.so_luong_ton`.
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT.**

### 🚦 BƯỚC 6: Quản lý Xuất kho (`UC05`)
- Giao diện lập **Phiếu xuất kho** (`phieu_xuat` + `chi_tiet_phieu_xuat`) cho 2 trường hợp:
  1. **Xuất bán số lượng lớn** (mua theo thùng, lấy dữ liệu lọc theo khu vực kho).
  2. **Xuất hủy hàng hết hạn sử dụng** (tự động gợi ý các lô đã quá HSD).
- Áp dụng chuẩn thuật toán trừ tồn kho ưu tiên **FEFO $\rightarrow$ FIFO**.
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT.**

### 🚦 BƯỚC 7: Theo dõi Tồn kho & Hệ thống Cảnh báo (`UC06`, `UC07`)
- Trang **Theo dõi tồn kho**: Hiển thị tồn kho theo khu vực, bấm vào từng mặt hàng để xem chi tiết từng lô nhập (`ngay_nhap`, `gia_nhap`, `han_su_dung`, `so_luong_con_lai`).
- Trang **Cảnh báo** (và widget trên Dashboard):
  - Cảnh báo **hàng sắp hết** (`so_luong_ton <= ton_toi_thieu`).
  - Cảnh báo **lô hàng sắp hết hạn sử dụng** (trong vòng 30 ngày tới hoặc đã quá hạn).
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT.**

### 🚦 BƯỚC 8: Bán hàng tại quầy POS & In hóa đơn (`UC08`, `UC09`)
- Màn hình **Bán hàng POS**:
  - Hỗ trợ **quét mã vạch** thêm nhanh sản phẩm vào giỏ, chọn đơn vị tính, tăng/giảm số lượng, xóa dòng bấm nhầm.
  - Tự động tính tổng tiền, nhập tên khách hàng và tiền khách đưa $\rightarrow$ tính `tien_thua`.
  - Xử lý lưu hóa đơn (`hoa_don` + `chi_tiet_hoa_don`), trừ kho theo **FEFO $\rightarrow$ FIFO**.
  - Nếu `tien_thua < 0`: Bắt buộc nhập SĐT/Địa chỉ khách và tự động ghi nợ vào `cong_no`.
- Mẫu **In hóa đơn** (Preview & Print / Xuất PDF) hiển thị đầy đủ thông tin phiếu, tiền thừa/tiền nợ; hỗ trợ tra cứu và in lại hóa đơn cũ.
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT.**

### 🚦 BƯỚC 9: Quản lý Đổi trả hàng hóa (`UC10`)
- Tra cứu hóa đơn gốc theo **mã hóa đơn** hoặc **tên khách hàng** (khi mất hóa đơn giấy).
- Chọn sản phẩm đổi/trả, nhập số lượng và **lý do đổi trả**.
- Xử lý 2 luồng:
  - **Đổi sang sản phẩm khác:** Tính tiền chênh lệch (khách bù thêm hoặc cửa hàng hoàn lại), cộng tồn kho SP cũ và trừ tồn kho SP mới (FEFO/FIFO).
  - **Trả hàng hoàn tiền:** Hiển thị tiền hoàn cho khách và cộng lại tồn kho SP trả.
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT.**

### 🚦 BƯỚC 10: Quản lý Khách hàng & Công nợ (`UC11`, `UC12`, `UC13`)
- Danh sách **Khách hàng** (tự động sinh từ hóa đơn + cho phép thêm/sửa SĐT, địa chỉ) và tab **Xem lịch sử mua hàng** chi tiết từng hóa đơn của khách.
- Trang **Quản lý công nợ**: Hiển thị danh sách khách còn dư nợ, ngày phát sinh nợ, chi tiết lịch sử các lần ghi nợ & trả nợ; form **Ghi nhận trả nợ** (trả từng phần hoặc trả hết) tự động cập nhật số dư nợ còn lại.
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT.**

### 🚦 BƯỚC 11: Báo cáo thống kê & Sao lưu / Khôi phục dữ liệu (`UC14`, `UC15`)
- **Báo cáo thống kê** (lọc từ ngày đến ngày, từ tháng đến tháng):
  - Thống kê doanh thu tổng & doanh thu chi tiết trên từng mặt sản phẩm.
  - Thống kê số lượng hàng tồn kho & danh sách khách hàng còn công nợ.
- **Sao lưu & Khôi phục dữ liệu:** Xuất file sao lưu dữ liệu và nạp khôi phục dữ liệu từ tệp sao lưu.
- 🛑 **DỪNG LẠI CHỜ KIỂM DUYỆT HOÀN TẤT DỰ ÁN.**

---

## 5. Câu lệnh khởi động phiên Vibe Code (Prompt mẫu)
Khi bắt đầu làm việc với AI, bạn chỉ cần nhắn:
> *"Đọc kỹ file `README.md`. Hãy thực hiện **BƯỚC 1** theo đúng quy tắc kiểm duyệt từng bước. Sau khi xong Bước 1, dừng lại báo cáo để tôi kiểm tra trước khi làm Bước 2."*
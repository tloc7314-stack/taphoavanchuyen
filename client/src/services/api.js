import axios from 'axios';

const TOKEN_STORAGE_KEY = 'taphoa_auth_token';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 10000,
});

let onUnauthorizedCallback = null;

export function setUnauthorizedHandler(callback) {
  onUnauthorizedCallback = callback;
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error?.config?.url || '';
    if (error?.response?.status === 401 && !requestUrl.includes('/tai-khoan/dang-nhap')) {
      setStoredToken(null);
      if (onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
    }
    return Promise.reject(error);
  }
);

export const tongQuanService = {
  getHealth: () => api.get('/tong-quan/health').then((res) => res.data),
  getDbStatus: () => api.get('/tong-quan/db-status').then((res) => res.data),
  getDashboard: () => api.get('/tong-quan/dashboard').then((res) => res.data),
  uploadTestImage: (file) => {
    const formData = new FormData();
    formData.append('image', file);
    return api
      .post('/tong-quan/upload-test', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => res.data);
  },
};

export const taiKhoanService = {
  dangNhap: (credentials) =>
    api.post('/tai-khoan/dang-nhap', credentials).then((res) => res.data),
  layThongTin: () => api.get('/tai-khoan/thong-tin').then((res) => res.data),
  doiMatKhau: (payload) =>
    api.put('/tai-khoan/doi-mat-khau', payload).then((res) => res.data),
  dangXuat: () => api.post('/tai-khoan/dang-xuat').then((res) => res.data),
};

export const khuVucKhoService = {
  getAll: (params = {}) => api.get('/khu-vuc-kho', { params }).then((res) => res.data),
  getById: (id) => api.get(`/khu-vuc-kho/${id}`).then((res) => res.data),
  create: (payload) => api.post('/khu-vuc-kho', payload).then((res) => res.data),
  update: (id, payload) => api.put(`/khu-vuc-kho/${id}`, payload).then((res) => res.data),
  remove: (id) => api.delete(`/khu-vuc-kho/${id}`).then((res) => res.data),
};

export const nhaCungCapService = {
  getAll: (params = {}) => api.get('/nha-cung-cap', { params }).then((res) => res.data),
  getNhomHangList: () => api.get('/nha-cung-cap/nhom-hang').then((res) => res.data),
  getById: (id) => api.get(`/nha-cung-cap/${id}`).then((res) => res.data),
  create: (payload) => api.post('/nha-cung-cap', payload).then((res) => res.data),
  update: (id, payload) => api.put(`/nha-cung-cap/${id}`, payload).then((res) => res.data),
  remove: (id) => api.delete(`/nha-cung-cap/${id}`).then((res) => res.data),
};

export const loaiHangService = {
  getAll: (params = {}) => api.get('/loai-hang', { params }).then((res) => res.data),
  getById: (id) => api.get(`/loai-hang/${id}`).then((res) => res.data),
  create: (payload) => api.post('/loai-hang', payload).then((res) => res.data),
  update: (id, payload) => api.put(`/loai-hang/${id}`, payload).then((res) => res.data),
  remove: (id) => api.delete(`/loai-hang/${id}`).then((res) => res.data),
};

export const sanPhamService = {
  getAll: (params = {}) => api.get('/san-pham', { params }).then((res) => res.data),
  getById: (id) => api.get(`/san-pham/${id}`).then((res) => res.data),
  create: (formData) =>
    api
      .post('/san-pham', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => res.data),
  update: (id, formData) =>
    api
      .put(`/san-pham/${id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => res.data),
  toggleStatus: (id, trang_thai) =>
    api.patch(`/san-pham/${id}/trang-thai`, { trang_thai }).then((res) => res.data),
  remove: (id) => api.delete(`/san-pham/${id}`).then((res) => res.data),
  addUnit: (id, payload) => api.post(`/san-pham/${id}/don-vi`, payload).then((res) => res.data),
  updateUnit: (id, unitId, payload) =>
    api.put(`/san-pham/${id}/don-vi/${unitId}`, payload).then((res) => res.data),
  removeUnit: (id, unitId) =>
    api.delete(`/san-pham/${id}/don-vi/${unitId}`).then((res) => res.data),
};

export const phieuNhapService = {
  getAll: (params = {}) => api.get('/phieu-nhap', { params }).then((res) => res.data),
  getDetail: (id) => api.get(`/phieu-nhap/${id}`).then((res) => res.data),
  parsePdf: (file) => {
    const formData = new FormData();
    formData.append('pdf', file);
    return api
      .post('/phieu-nhap/parse-pdf', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30000,
      })
      .then((res) => res.data);
  },
  create: (payload) => api.post('/phieu-nhap', payload).then((res) => res.data),
};

export const phieuXuatService = {
  getAll: (params = {}) => api.get('/phieu-xuat', { params }).then((res) => res.data),
  getDetail: (id) => api.get(`/phieu-xuat/${id}`).then((res) => res.data),
  getReferenceData: () => api.get('/phieu-xuat/danh-muc').then((res) => res.data),
  create: (payload) => api.post('/phieu-xuat', payload).then((res) => res.data),
};

export const tonKhoService = {
  getThongKe: () => api.get('/ton-kho/thong-ke').then((res) => res.data),
  getSanPhamTonKho: (params = {}) =>
    api.get('/ton-kho/san-pham', { params }).then((res) => res.data),
  getLoHang: (params = {}) => api.get('/ton-kho/lo-hang', { params }).then((res) => res.data),
  updateTonToiThieu: (id, ton_toi_thieu) =>
    api.patch(`/ton-kho/san-pham/${id}/ton-toi-thieu`, { ton_toi_thieu }).then((res) => res.data),
};

export const hoaDonService = {
  getReferenceData: () => api.get('/hoa-don/danh-muc').then((res) => res.data),
  getAll: (params = {}) => api.get('/hoa-don', { params }).then((res) => res.data),
  getDetail: (id) => api.get(`/hoa-don/${id}`).then((res) => res.data),
  create: (payload) => api.post('/hoa-don', payload).then((res) => res.data),
};

export const doiTraService = {
  getReferenceData: () => api.get('/doi-tra/danh-muc').then((res) => res.data),
  traCuuHoaDon: (params = {}) =>
    api.get('/doi-tra/tra-cuu-hoa-don', { params }).then((res) => res.data),
  create: (payload) => api.post('/doi-tra', payload).then((res) => res.data),
  getAll: (params = {}) => api.get('/doi-tra', { params }).then((res) => res.data),
  getDetail: (id) => api.get(`/doi-tra/${id}`).then((res) => res.data),
};

export const khachHangService = {
  getAll: (params = {}) => api.get('/khach-hang', { params }).then((res) => res.data),
  getDetail: (id) => api.get(`/khach-hang/${id}`).then((res) => res.data),
  update: (id, payload) => api.put(`/khach-hang/${id}`, payload).then((res) => res.data),
  traNo: (id, payload) => api.post(`/khach-hang/${id}/tra-no`, payload).then((res) => res.data),
};

export const baoCaoService = {
  getDoanhThu: (params = {}) => api.get('/bao-cao/doanh-thu', { params }).then((res) => res.data),
  getDoanhThuSanPham: (params = {}) =>
    api.get('/bao-cao/san-pham', { params }).then((res) => res.data),
  getTonKho: (params = {}) => api.get('/bao-cao/ton-kho', { params }).then((res) => res.data),
  getCongNo: (params = {}) => api.get('/bao-cao/cong-no', { params }).then((res) => res.data),
  getBackups: () => api.get('/bao-cao/backups').then((res) => res.data),
  backupDatabase: () =>
    api.post('/bao-cao/backup', {}, { timeout: 60000 }).then((res) => res.data),
  downloadBackup: (fileName) =>
    api
      .get(`/bao-cao/backup/${encodeURIComponent(fileName)}/download`, {
        responseType: 'blob',
        timeout: 60000,
      })
      .then((res) => res.data),
};

export default api;

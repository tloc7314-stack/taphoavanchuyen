import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  taiKhoanService,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../services/api';

const TaiKhoanContext = createContext(null);

export function TaiKhoanProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    taiKhoanService
      .layThongTin()
      .then((res) => {
        if (!cancelled) {
          setUser(res?.data?.user || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearSession();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  const login = useCallback(async (ten_dang_nhap, mat_khau) => {
    const res = await taiKhoanService.dangNhap({ ten_dang_nhap, mat_khau });
    const { token, user: loggedInUser } = res.data;
    setStoredToken(token);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await taiKhoanService.dangXuat();
      }
    } catch {
      // Bỏ qua lỗi mạng khi đăng xuất phía server; luôn xóa phiên ở client
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const changePassword = useCallback((payload) => taiKhoanService.doiMatKhau(payload), []);

  return (
    <TaiKhoanContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        login,
        logout,
        changePassword,
      }}
    >
      {children}
    </TaiKhoanContext.Provider>
  );
}

export function useTaiKhoan() {
  const context = useContext(TaiKhoanContext);
  if (!context) {
    throw new Error('useTaiKhoan phải được sử dụng bên trong TaiKhoanProvider');
  }
  return context;
}

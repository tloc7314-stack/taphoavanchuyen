import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { TaiKhoanProvider } from './context/TaiKhoanContext.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TaiKhoanProvider>
      <App />
    </TaiKhoanProvider>
  </StrictMode>
);

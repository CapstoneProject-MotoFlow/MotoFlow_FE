/**
 * File: app/router.tsx
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Data router (createBrowserRouter) với một route splat duy nhất chứa toàn bộ cây ứng dụng hiện có.
 * Chỉ đổi sang data router để useBlocker (cảnh báo rời trang khi chưa lưu) dùng được; cấu trúc <Routes> cũ trong App vẫn giữ nguyên.
 */
import { createBrowserRouter, createRoutesFromElements, Route } from 'react-router-dom'
import App from './App'

const router = createBrowserRouter(
  createRoutesFromElements(<Route path="*" element={<App />} />),
)

export default router

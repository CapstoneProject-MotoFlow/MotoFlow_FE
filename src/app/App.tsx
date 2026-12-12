/**
 * File: app/App.tsx
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Component gốc ghép AuthProvider và AppRoutes; đặt tiêu đề tab trình duyệt theo trang đang mở.
 */
import { useEffect } from 'react'
import AuthProvider from './AuthProvider'
import AppRoutes from './routes/AppRoutes'

/**
 * PageTitle: Đặt tên tab = tên trang + " | MotoFlow". Trang chi tiết lấy h1; trang danh sách không có h1 thì lấy
 * mục menu đang mở, rồi tới h2 đầu tiên. MutationObserver bắt cả lúc tên đổi sau khi tải xong dữ liệu;
 * document.title nằm trong <head>, ngoài phần quan sát nên không tự kích lại.
 */
const titleSources = ['h1', '.sidebar-link.is-active', 'main h2']
function PageTitle() {
  useEffect(() => {
    let last = ''
    const apply = () => {
      const text = titleSources
        .map((source) => document.querySelector(source)?.textContent?.trim())
        .find(Boolean)
      if (text && text !== last) {
        last = text
        document.title = text + ' | MotoFlow'
      }
    }
    apply()
    const observer = new MutationObserver(apply)
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    return () => observer.disconnect()
  }, [])
  return null
}

/** App: Component gốc ghép AuthProvider và AppRoutes. */
export default function App() {
  return (
    <>
      <PageTitle />
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </>
  )
}

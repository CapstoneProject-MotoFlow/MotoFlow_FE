/**
 * File: shared/hooks/useUnsavedGuard.tsx
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Hỏi lại khi rời trang còn dữ liệu chưa lưu (menu, link trong app, nút Back, F5/đóng tab).
 * Gọi hook với danh sách giá trị cần theo dõi (y hệt mảng deps của useEffect) và cờ `ready` (true khi
 * form đã có dữ liệu thật để so sánh — mới thì luôn true, sửa/mở nháp/mở theo yêu cầu thì true sau khi
 * tải xong). Mốc "chưa đổi" chỉ chốt một lần, lúc ready lần đầu, nên form mở sẵn dữ liệu (nháp, yêu cầu,
 * bản ghi đang sửa) không bị tính nhầm là đã đổi. Gọi allowLeave() ngay trước navigate ở nhánh lưu thành
 * công để không hỏi lại; cờ dirty giữ trong ref nên blocker/beforeunload đọc được ngay trong cùng tick,
 * không phải chờ render lại — tránh lỗi vẫn hỏi sau khi lưu thành công. Lưu lỗi thì đừng gọi allowLeave,
 * cờ dirty còn giữ nguyên.
 * Cần data router (createBrowserRouter) để useBlocker chặn được điều hướng — xem app/router.tsx.
 */
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import ConfirmDialog from '../ui/ConfirmDialog'

function sameDeps(a: unknown[], b: unknown[]) {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]))
}

export function useUnsavedGuard(deps: unknown[], ready = true) {
  // Chốt mốc so sánh một lần, lúc ready lần đầu — không dùng ref "đã mount chưa" (StrictMode chạy
  // effect mount hai lần ở dev, ref đó sẽ lầm lần chạy thứ hai là "đã có người sửa").
  const baseline = useRef<unknown[] | undefined>(undefined)
  const dirtyRef = useRef(false)
  // Chỉ so sánh dữ liệu đã hiển thị, trước khi người dùng có thể rời trang.
  useLayoutEffect(() => {
    if (ready && !baseline.current) baseline.current = deps
    dirtyRef.current = !!baseline.current && !sameDeps(baseline.current, deps)
  })

  // Phiên hết hạn: AuthProvider bắn sự kiện này trước khi điều hướng về /login — không hỏi lúc đó.
  const sessionExpired = useRef(false)
  useEffect(() => {
    const onExpired = () => {
      sessionExpired.current = true
    }
    window.addEventListener('auth-session-expired', onExpired)
    return () => window.removeEventListener('auth-session-expired', onExpired)
  }, [])

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirtyRef.current &&
      !sessionExpired.current &&
      currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current || sessionExpired.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  /** Gọi ngay trước navigate() ở nhánh lưu thành công. Đọc được ngay (ref), không chờ render lại. */
  function allowLeave() {
    dirtyRef.current = false
    baseline.current = deps
  }

  const dialog =
    blocker.state === 'blocked' ? (
      <ConfirmDialog
        danger
        title="Rời trang khi chưa lưu?"
        message="Thông tin vừa nhập sẽ mất."
        cancelLabel="Ở lại"
        confirmLabel="Rời trang"
        onCancel={() => blocker.reset()}
        onConfirm={async () => {
          blocker.proceed()
        }}
      />
    ) : null

  return { dialog, allowLeave }
}

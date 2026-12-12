/**
 * File: app/AuthProvider.tsx
 * Loại: THÀNH PHẦN / XỬ LÝ HỖ TRỢ — không phải màn hình độc lập.
 * Công dụng: Quản lý user đăng nhập trong React Context; khôi phục phiên; xử lý hết phiên, đăng nhập, đăng xuất và hoàn tất đổi mật khẩu; bổ sung tên cửa hàng từ dữ liệu home.
 */
import { getHome } from '../shared/api/homeService'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthContext } from '../shared/hooks/useAuth'
import type { AuthUser } from '../shared/types/auth'
import { homePath } from '../shared/utils/roles'
import { logout, restoreSession } from '../modules/auth/services/authService'
import axiosClient from '../shared/api/axiosClient'
import { clearAllSalesTabs } from '../modules/sales/salesTabsStore'

/** AuthProvider: Quản lý user đăng nhập trong React Context; khôi phục phiên; xử lý hết phiên, đăng nhập, đăng xuất và hoàn tất đổi mật khẩu; bổ sung tên cửa hàng từ dữ liệu home. */
export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [signedOutByChoice, setSignedOutByChoice] = useState(false)
  const [sessionEndedMessage, setSessionEndedMessage] = useState('')
  const currentUser = useRef(user)
  currentUser.current = user
  const navigate = useNavigate()
  const [restoring, setRestoring] = useState(true)
  useEffect(() => {
    let active = true,
      busy = false
    const refresh = async () => {
      const previous = currentUser.current
      if (!previous || busy) return
      busy = true
      try {
        const { data } = await axiosClient.get<AuthUser>('/auth/me')
        if (active && data.id === previous.id && data.role)
          setUser((current) =>
            current?.id === previous.id ? { ...current, ...data } : current,
          )
      } catch {
        /* Authentication handling remains with the API client. */
      } finally {
        busy = false
      }
    }
    window.addEventListener('focus', refresh)
    window.addEventListener('auth-user-refresh', refresh)
    return () => {
      active = false
      window.removeEventListener('focus', refresh)
      window.removeEventListener('auth-user-refresh', refresh)
    }
  }, [])
  useEffect(() => {
    let active = true
    restoreSession()
      .then((nextUser) => {
        if (active) setUser(nextUser)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setRestoring(false)
      })
    return () => {
      active = false
    }
  }, [])
  useEffect(() => {
    const expired = (event: Event) => {
      if (!currentUser.current) return
      setUser(null)
      // Giữ lý do ở đây, không ở state của route: RequireAuth cũng chuyển về /login và sẽ ghi đè state đó.
      setSessionEndedMessage(
        (event as CustomEvent<string | undefined>).detail ||
          'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
      )
      // Phiên hết hạn giữa chừng: đăng nhập lại xong thì quay về đúng trang đang mở.
      navigate('/login', {
        replace: true,
        state: {
          from:
            window.location.pathname +
            window.location.search +
            window.location.hash,
        },
      })
    }
    window.addEventListener('auth-session-expired', expired)
    return () => window.removeEventListener('auth-session-expired', expired)
  }, [navigate])
  useEffect(() => {
    if (!user?.storeId) return
    let active = true
    const accountId = user.id
    getHome()
      .then((response) => {
        if (active && response.data.storeName)
          setUser((current) =>
            current && current.id === accountId
              ? { ...current, storeName: response.data.storeName! }
              : current,
          )
      })
      .catch(() => {
        /* Keep authentication valid if store display lookup fails. */
      })
    return () => {
      active = false
    }
  }, [user?.id, user?.storeId])
  const value = useMemo(
    () => ({
      user,
      signedOutByChoice,
      sessionEndedMessage,
      signIn: (nextUser: AuthUser) => {
        setSignedOutByChoice(false)
        setSessionEndedMessage('')
        setUser(nextUser)
      },
      signOut: async () => {
        try {
          await logout()
        } catch {
          /* End the local session even when the API is unavailable. */
        } finally {
          try {
            clearAllSalesTabs(window.localStorage)
          } catch {
            /* Storage unavailable: no tab state to clear. */
          }
          // Cùng một lần render: user = null và cờ đăng xuất chủ động, nên trang cũ không ghi làm điểm quay lại.
          setSignedOutByChoice(true)
          setSessionEndedMessage('')
          setUser(null)
          navigate('/login')
        }
      },
      finishPasswordChange: () => {
        setUser((current) =>
          current ? { ...current, mustChangePassword: false } : current,
        )
        navigate(homePath(user))
      },
    }),
    [user, signedOutByChoice, sessionEndedMessage, navigate],
  )
  if (restoring)
    return (
      <main className="empty-state" role="status">
        Đang khôi phục phiên đăng nhập…
      </main>
    )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

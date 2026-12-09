/**
 * File: modules/profile/pages/ProfilePage.tsx
 * Loại: MÀN HÌNH — Thông tin cá nhân.
 * Đường dẫn: /profile.
 * Công dụng: Đọc thông tin tài khoản hiện tại, vai trò/quyền, tên cửa hàng; mở đổi mật khẩu; xem và đăng xuất
 * các thiết bị đang đăng nhập.
 */
import { useAuth } from '../../../shared/hooks/useAuth'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../../../shared/api/axiosClient'
import type { Session } from '../../../shared/types/session'
import { formatDateTime } from '../../../shared/utils/format'
import { roleLabel } from '../../../shared/utils/roles'
import { managerPermissionLabel } from '../../owner/managerPermissions'
import MySessionsPanel from '../components/MySessionsPanel'
import {
  accountStatusInfo,
  latestSessionSignIn,
  type AccountProfile,
} from '../profileInfo'
import '../profile.css'

/** ProfilePage: Đọc thông tin tài khoản hiện tại, vai trò/quyền, tên cửa hàng; mở đổi mật khẩu. */
export default function ProfilePage() {
  const { user } = useAuth()
  const [profile, setProfile] = useState<AccountProfile | null>(null)
  const [sessionSignIn, setSessionSignIn] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const handleSessionsLoaded = useCallback((sessions: Session[]) => {
    setSessionSignIn(latestSessionSignIn(sessions))
  }, [])
  useEffect(() => {
    let active = true
    axiosClient
      .get<AccountProfile>('/accounts/me')
      .then((response) => {
        if (active) setProfile(response.data)
      })
      .catch(() => {
        if (active)
          setError('Không tải được thông tin cá nhân. Vui lòng thử lại.')
      })
    return () => {
      active = false
    }
  }, [retry])
  const statusInfo = profile
    ? accountStatusInfo(profile.status, profile.state)
    : null
  const lastLogin = profile?.lastLoginAt || sessionSignIn
  return (
    <main className="dashboard-content profile-info-content">
      <div className="profile-password-heading">
        <h1>Thông tin cá nhân</h1>
      </div>
      {error ? (
        <div className="dashboard-banner error-banner" role="alert">
          {error}{' '}
          <button
            type="button"
            onClick={() => {
              setError('')
              setRetry((value) => value + 1)
            }}
          >
            Thử lại
          </button>
        </div>
      ) : !profile ? (
        <p role="status">Đang tải thông tin…</p>
      ) : (
        <section
          className="profile-info-panel"
          aria-label="Thông tin tài khoản"
        >
          <div className="profile-password-panel-title">
            <h2>Thông tin tài khoản</h2>
          </div>
          <dl className="profile-info-list">
            <div>
              <dt>Họ và tên</dt>
              <dd>{profile.fullName || 'Chưa có thông tin'}</dd>
            </div>
            <div>
              <dt>Tên đăng nhập</dt>
              <dd>{profile.username}</dd>
            </div>
            <div>
              <dt>Số điện thoại</dt>
              <dd
                className={
                  profile.phone ? 'profile-info-num' : 'profile-info-muted'
                }
              >
                {profile.phone || 'Chưa cập nhật'}
              </dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd className={profile.email ? undefined : 'profile-info-muted'}>
                {profile.email || 'Chưa cập nhật'}
              </dd>
            </div>
            <div>
              <dt>Vai trò</dt>
              <dd>
                {roleLabel(profile.role, profile.central ?? user?.central) ||
                  'Chưa có thông tin'}
              </dd>
            </div>
            <div>
              <dt>Cửa hàng / phạm vi làm việc</dt>
              <dd>
                {profile.storeName ||
                  user?.storeName ||
                  (profile.storeId != null
                    ? '(không rõ tên)'
                    : profile.role === 'OWNER' || profile.role === 'ADMIN'
                      ? 'Toàn chuỗi'
                      : 'Chưa được phân công cửa hàng')}
              </dd>
            </div>
            {statusInfo && (
              <div>
                <dt>Trạng thái tài khoản</dt>
                <dd>
                  <span
                    className={`profile-status-badge profile-status-badge--${statusInfo.tone}`}
                  >
                    {statusInfo.label}
                  </span>
                </dd>
              </div>
            )}
            <div>
              <dt>Quyền được cấp thêm</dt>
              <dd>
                {profile.permissions === undefined ? (
                  'Chưa có thông tin quyền được cấp'
                ) : profile.permissions.length ? (
                  <ul>
                    {profile.permissions.map((permission) => (
                      <li key={permission}>
                        {managerPermissionLabel(permission)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  'Không có quyền được cấp thêm'
                )}
                <p className="profile-info-hint">
                  Quyền theo vai trò được áp dụng riêng.
                </p>
              </dd>
            </div>
            <div>
              <dt>Đăng nhập gần nhất</dt>
              <dd
                className={
                  lastLogin ? 'profile-info-num' : 'profile-info-muted'
                }
              >
                {lastLogin ? formatDateTime(lastLogin) : 'Chưa có thông tin'}
              </dd>
            </div>
            <div>
              <dt>Ngày tạo tài khoản</dt>
              <dd
                className={
                  profile.createdAt ? 'profile-info-num' : 'profile-info-muted'
                }
              >
                {profile.createdAt
                  ? formatDateTime(profile.createdAt)
                  : 'Chưa cập nhật'}
              </dd>
            </div>
          </dl>
        </section>
      )}
      <section className="profile-info-panel profile-security">
        <div>
          <h2>Bảo mật tài khoản</h2>
          <p>Thay đổi mật khẩu đăng nhập của bạn.</p>
        </div>
        <Link className="profile-password-link" to="/profile/change-password">
          Đổi mật khẩu
        </Link>
      </section>
      <MySessionsPanel onSessionsLoaded={handleSessionsLoaded} />
    </main>
  )
}

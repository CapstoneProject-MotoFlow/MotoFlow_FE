import { isAxiosError } from 'axios'

/**
 * Chuyển lỗi API thành câu hiển thị cho người dùng. BE trả fieldErrors khi sai ô nhập, ưu tiên hơn message.
 */
export function apiError(error: unknown) {
  if (
    isAxiosError<{
      message?: string
      code?: string
      fieldErrors?: Record<string, string>
    }>(error)
  ) {
    if (error.response?.data?.code === 'MSG70')
      return 'Chức năng hiện chưa sẵn sàng. Vui lòng thử lại sau.'
    const fields = error.response?.data?.fieldErrors
    if (fields && Object.keys(fields).length)
      return Object.values(fields).join(' ')
    const status = error.response?.status
    if (error.code === 'ERR_NETWORK' || [502, 503, 504].includes(status ?? 0))
      return 'Kết nối đến máy chủ bị gián đoạn.'
    if (status === 500 && error.config?.method?.toLowerCase() === 'get')
      return 'Không tải được dữ liệu do lỗi máy chủ. Vui lòng thử lại sau.'
    return (
      error.response?.data?.message ??
      'Không tải được dữ liệu. Vui lòng thử lại.'
    )
  }
  return error instanceof Error
    ? error.message
    : 'Không thực hiện được. Vui lòng thử lại.'
}

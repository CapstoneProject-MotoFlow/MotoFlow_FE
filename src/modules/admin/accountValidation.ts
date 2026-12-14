const phonePattern = /^(?=(?:[^0-9]*[0-9]){8})[0-9+ ]{8,20}$/

/** Số điện thoại không bắt buộc: để trống thì hợp lệ. */
export function phoneError(phone: string) {
  const value = phone.trim()
  return value && !phonePattern.test(value)
    ? 'Số điện thoại chỉ gồm số, dấu + và khoảng trắng (8–20 ký tự)'
    : ''
}

/**
 * File: modules/receiving/LotDatesDialog.tsx
 * Loại: FORM / POPUP — mở từ nút "Có HSD" ở bảng kiểm từng phụ tùng.
 * Công dụng: Mục 9 (PM 19/11): bảng kiểm nhận tạm ẩn 2 cột Ngày sản xuất và Hạn dùng. Phụ tùng có
 * hạn sử dụng thì người kiểm bấm "Có HSD" để nhập 2 ngày này trong popup.
 */
import { useState, type FormEvent } from 'react'
import FormDialog from '../../shared/ui/FormDialog'
import { manufactureDateError } from './receivingRules'

/** Hôm nay theo máy khách, YYYY-MM-DD (ô ngày không kèm múi giờ). */
function today() {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
function yesterday() {
  const now = new Date()
  now.setDate(now.getDate() - 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export type LotDates = {
  manufacturerLotNo: string
  manufactureDate: string
  expiryDate: string
}

export default function LotDatesDialog({
  sku,
  partName,
  value,
  onClose,
  onSave,
}: {
  sku: string
  partName: string
  value: LotDates | undefined
  onClose: () => void
  onSave: (dates: LotDates) => void
}) {
  const [manufacturerLotNo, setManufacturerLotNo] = useState(
    value?.manufacturerLotNo ?? '',
  )
  const [manufactureDate, setManufactureDate] = useState(
    value?.manufactureDate ?? '',
  )
  const [expiryDate, setExpiryDate] = useState(value?.expiryDate ?? '')
  const [error, setError] = useState('')
  const hadInfo = !!(
    value?.manufacturerLotNo ||
    value?.manufactureDate ||
    value?.expiryDate
  )

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Popup nằm trong cây React của form kiểm nhận: không để sự kiện submit lan ra form đó.
    event.stopPropagation()
    const lotNo = manufacturerLotNo.trim()
    if (!lotNo && !expiryDate && !manufactureDate) {
      setError('Nhập số lô NSX hoặc hạn dùng.')
      return
    }
    if (manufactureDate && !expiryDate) {
      setError('Vui lòng nhập hạn dùng khi có ngày sản xuất.')
      return
    }
    const manufactureError = manufactureDateError(manufactureDate, today())
    if (manufactureError) {
      setError(manufactureError)
      return
    }
    if (manufactureDate && expiryDate < manufactureDate) {
      setError('Hạn dùng không được trước ngày sản xuất.')
      return
    }
    onSave({ manufacturerLotNo: lotNo, manufactureDate, expiryDate })
  }

  return (
    <FormDialog
      title={'Thông tin lô & HSD · ' + sku}
      formId="receipt-lot-dates"
      submitLabel="Lưu"
      onClose={onClose}
      footerExtra={
        hadInfo && (
          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              onSave({ manufacturerLotNo: '', manufactureDate: '', expiryDate: '' })
            }
          >
            Xóa thông tin lô
          </button>
        )
      }
    >
      <form id="receipt-lot-dates" noValidate onSubmit={submit}>
        <p>{partName}</p>
        <label>
          Số lô NSX
          <input
            type="text"
            maxLength={50}
            placeholder="Ví dụ: LOT-2026-01"
            value={manufacturerLotNo}
            onChange={(event) => {
              setManufacturerLotNo(event.target.value)
              setError('')
            }}
          />
        </label>
        <label>
          Ngày sản xuất
          <input
            type="date"
            max={yesterday()}
            value={manufactureDate}
            onChange={(event) => {
              setManufactureDate(event.target.value)
              setError('')
            }}
          />
        </label>
        <label>
          <span>Hạn dùng</span>
          <input
            type="date"
            aria-invalid={!!error}
            value={expiryDate}
            onChange={(event) => {
              setExpiryDate(event.target.value)
              setError('')
            }}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </FormDialog>
  )
}

/**
 * File: modules/sales/EInvoiceDialog.tsx
 * Loại: FORM / POPUP — mở từ chi tiết đơn bán (nút "Xuất HĐĐT" / "Sửa và xuất lại").
 * Công dụng: Nhập thông tin người mua (tab "Khách có MST" hoặc "Cá nhân" ghi tên), xem lại hàng và tiền, rồi lưu và tải
 * file Excel HDDT cho kế toán.
 * MotoFlow không phát hành hóa đơn; file này chỉ là dữ liệu để kế toán nhập sang MISA meInvoice.
 */
import { isAxiosError } from 'axios'
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import FormDialog from '../../shared/ui/FormDialog'
import FieldError from '../../shared/ui/FieldError'
import SegmentTabs from '../../shared/ui/SegmentTabs'
import { inventoryError } from '../inventory/api'
import { InventoryNotice } from '../inventory/components'
import { formatMoney } from '../../shared/utils/format'
import { downloadBlob } from '../../shared/utils/xlsx'
import {
  exportEInvoice,
  exportIndividualEInvoice,
  getEInvoice,
  type EInvoiceData,
  type EInvoiceExport,
  type EInvoiceField,
} from './einvoiceApi'
import {
  buildBuyerBody,
  buildIndividualBody,
  consumerMoveNotice,
  defaultTab,
  einvoiceOpenCorrectionReason,
  einvoiceTabLabels,
  errorToShow,
  hasPrefilledBuyer,
  markTouched,
  moveNoticeShown,
  normalizeTaxCode,
  switchTaxCode,
  reasonFieldLabel,
  saveResultMessage,
  typeChangeNotice,
  validateEInvoiceBuyer,
  validateIndividualBuyer,
  type EInvoiceTab,
} from './einvoiceBuyer'
import { buildOrderEInvoiceFile, paymentMethodText } from './einvoiceFiles'
import type { SalesOrder } from './salesModel'

type BuyerKey = EInvoiceField | 'reason'

const tabKeys: EInvoiceTab[] = ['COMPANY', 'INDIVIDUAL']

const buyerKeys: BuyerKey[] = [
  'name',
  'taxCode',
  'address',
  'contact',
  'phone',
  'email',
  'reason',
]

/** Lỗi 400 của BE gắn theo từng ô (fieldErrors), đọc đúng khóa ô. */
function serverFieldErrors(error: unknown): Partial<Record<BuyerKey, string>> {
  if (!isAxiosError<{ fieldErrors?: Record<string, string> }>(error)) return {}
  const fields = error.response?.data?.fieldErrors ?? {}
  return Object.fromEntries(
    Object.entries(fields).filter(([key]) =>
      buyerKeys.includes(key as BuyerKey),
    ),
  ) as Partial<Record<BuyerKey, string>>
}

/** Dựng file từ kết quả đã lưu và tải về; false khi không tạo hoặc tải được. */
function downloadSaved(saved: EInvoiceExport) {
  try {
    const file = buildOrderEInvoiceFile(saved.data, saved)
    downloadBlob(file.name, file.blob)
    return true
  } catch {
    return false
  }
}

/** Một ô của form: nhãn chiếm dòng riêng, ô nhập đầy đủ chiều rộng, lỗi nằm dưới ô. */
function Field({
  label,
  required,
  error,
  wide,
  children,
}: {
  label: string
  required?: boolean
  error?: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <label className={wide ? 'sales-einvoice-wide' : undefined}>
      <span>
        {label}
        {required && <span className="sales-required"> *</span>}
      </span>
      {children}
      <FieldError message={error} />
    </label>
  )
}

export default function EInvoiceDialog({
  order,
  onClose,
  onDone,
}: {
  order: SalesOrder
  onClose: () => void
  onDone: () => void
}) {
  const [loaded, setLoaded] = useState<{
    data?: EInvoiceData
    error?: string
  }>({})
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    getEInvoice(order.id)
      .then((data) => {
        if (active) setLoaded({ data })
      })
      .catch((error) => {
        if (active) setLoaded({ error: inventoryError(error) })
      })
    return () => {
      active = false
    }
  }, [order.id, attempt])

  if (!loaded.data)
    return (
      <FormDialog
        title={'Xuất HĐĐT · ' + order.code}
        formId="einvoice-form"
        submitLabel="Lưu và tải file"
        hideSubmit
        closeLabel="Đóng"
        onClose={onClose}
      >
        <InventoryNotice loading={!loaded.error} error={loaded.error} />
        {loaded.error && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setLoaded({})
              setAttempt((n) => n + 1)
            }}
          >
            Thử lại
          </button>
        )}
      </FormDialog>
    )
  return (
    <EInvoiceEditor
      key={order.id}
      order={order}
      data={loaded.data}
      onClose={onClose}
      onDone={onDone}
    />
  )
}

/** Form đã có dữ liệu: điền sẵn người mua từ data.buyer, kiểm tra và lưu. */
function EInvoiceEditor({
  order,
  data,
  onClose,
  onDone,
}: {
  order: SalesOrder
  data: EInvoiceData
  onClose: () => void
  onDone: () => void
}) {
  const exported = data.exportCount >= 1
  // Đơn khách lẻ (đã nằm trong đợt) được xuất riêng (có MST hoặc cá nhân): popup có cảnh báo riêng.
  const move = data.buyerType === 'CONSUMER'
  // Tab loại người mua: "Khách có MST" hoặc "Cá nhân" (đơn đã xuất thì mở đúng loại đã lưu).
  const [tab, setTab] = useState<EInvoiceTab>(() => defaultTab(data))
  const individual = tab === 'INDIVIDUAL'
  const [buyer, setBuyer] = useState({
    name: data.buyer.name ?? '',
    taxCode: data.buyer.taxCode ?? '',
    address: data.buyer.address ?? '',
    contact: data.buyer.contact ?? '',
    phone: data.buyer.phone ?? '',
    email: data.buyer.email ?? '',
  })
  // MST cất tạm theo tab khi đổi tab (chỉ trong popup này): quay lại tab cũ thì điền lại.
  const [taxCodeStash, setTaxCodeStash] = useState<
    Partial<Record<EInvoiceTab, string>>
  >({})
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  // dirty: ô đã được người dùng sửa; touched: ô đã sửa và đã rời. Chỉ focus/blur không tính là đã sửa.
  const [dirty, setDirty] = useState<Partial<Record<BuyerKey, boolean>>>({})
  const [touched, setTouched] = useState<Partial<Record<BuyerKey, boolean>>>({})
  const [attempted, setAttempted] = useState(false)
  const [serverErrors, setServerErrors] = useState<
    Partial<Record<BuyerKey, string>>
  >({})
  const [formError, setFormError] = useState('')
  // Kết quả PUT đã lưu; file dựng lại từ đây khi tải lại, không gọi PUT lần nữa.
  const [saved, setSaved] = useState<EInvoiceExport>()
  const [fileFailed, setFileFailed] = useState(false)
  const resultRef = useRef<HTMLDivElement>(null)

  const clientErrors = individual
    ? validateIndividualBuyer({ ...buyer, reason })
    : validateEInvoiceBuyer({ ...buyer, reason })
  const shownError = (key: BuyerKey) =>
    serverErrors[key] ??
    errorToShow(clientErrors[key], {
      attempted,
      touched: !!touched[key],
    })
  const hasErrors = Object.values(clientErrors).some(Boolean)
  const locked = data.openCorrection
  const done = !!saved
  const message = saved ? saveResultMessage(saved) : undefined

  useEffect(() => {
    if (saved) resultRef.current?.scrollIntoView?.({ block: 'start' })
  }, [saved])

  const blur = (key: BuyerKey) =>
    setTouched((current) => markTouched(current, dirty, key))

  const setField = (key: EInvoiceField, value: string) => {
    setBuyer((current) => ({ ...current, [key]: value }))
    setDirty((current) => ({ ...current, [key]: true }))
    setServerErrors((current) => ({ ...current, [key]: undefined }))
    setFormError('')
  }

  // Đổi tab giữ nguyên dữ liệu đã gõ, trừ MST không hợp tab mới (cất lại, quay lại thì điền lại);
  // lỗi trả về từ tab trước không kẹt lại ở tab mới.
  const switchTab = (next: EInvoiceTab) => {
    if (busy || done || next === tab) return
    const moved = switchTaxCode(tab, next, buyer.taxCode, taxCodeStash)
    if (moved.taxCode !== buyer.taxCode)
      setBuyer((current) => ({ ...current, taxCode: moved.taxCode }))
    setTaxCodeStash(moved.stash)
    setTab(next)
    setServerErrors({})
    setFormError('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || locked || done) return
    setAttempted(true)
    if (hasErrors) return
    setBusy(true)
    setFormError('')
    let result: EInvoiceExport
    try {
      result = individual
        ? await exportIndividualEInvoice(
            order.id,
            buildIndividualBody(buyer, reason, exported),
          )
        : await exportEInvoice(
            order.id,
            buildBuyerBody(buyer, reason, exported),
          )
    } catch (error) {
      const fields = serverFieldErrors(error)
      if (Object.keys(fields).length) setServerErrors(fields)
      else setFormError(inventoryError(error))
      setBusy(false)
      return
    }
    // Đã lưu xong: cập nhật popup và trang chi tiết trước, rồi mới dựng/tải file.
    setSaved(result)
    setBusy(false)
    onDone()
    setFileFailed(!downloadSaved(result))
  }

  const lines = data.lines
  const showPrefilled = hasPrefilledBuyer(data)
  return (
    <FormDialog
      className="sales-einvoice-dialog"
      title={
        (move
          ? 'Xuất riêng HĐĐT'
          : exported
            ? 'Sửa và xuất lại HĐĐT'
            : 'Xuất HĐĐT') +
        ' · ' +
        order.code
      }
      formId="einvoice-form"
      busy={busy}
      submitLabel={busy ? 'Đang lưu…' : 'Lưu và tải file'}
      submitDisabled={locked || done}
      hideSubmit={done}
      closeLabel={done ? 'Đóng' : 'Hủy'}
      onClose={onClose}
    >
      <form
        id="einvoice-form"
        className="sales-form"
        noValidate
        onSubmit={save}
      >
        {message && (
          <div
            ref={resultRef}
            role="status"
            className="mf-success-notice sales-einvoice-result"
          >
            <p>{fileFailed ? 'Đã lưu dữ liệu HĐĐT.' : message.message}</p>
            {message.warning && (
              <p className="sales-einvoice-warning" role="alert">
                {message.warning}
              </p>
            )}
            {fileFailed && (
              <p className="sales-einvoice-warning" role="alert">
                Đã lưu nhưng không tạo được file. Bấm Tải lại file.
              </p>
            )}
            {fileFailed && (
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  if (saved) setFileFailed(!downloadSaved(saved))
                }}
              >
                Tải lại file
              </button>
            )}
          </div>
        )}
        {moveNoticeShown(move, done) && (
          <p className="sales-einvoice-move-notice" role="alert">
            {consumerMoveNotice(data.batch, tab)}
          </p>
        )}
        {!done &&
          (data.buyerType === 'COMPANY' || data.buyerType === 'INDIVIDUAL') &&
          tab !== data.buyerType && (
            <p className="sales-einvoice-move-notice" role="alert">
              {typeChangeNotice(data.buyerType, tab)}
            </p>
          )}
        {locked && (
          <p className="stock-notice" role="status">
            {einvoiceOpenCorrectionReason}
          </p>
        )}
        {showPrefilled && (
          <p className="sales-einvoice-note">
            Thông tin điền sẵn từ hồ sơ khách hàng, kiểm tra lại trước khi lưu.
          </p>
        )}
        <SegmentTabs
          label="Loại người mua"
          tabs={tabKeys.map((key) => ({
            value: key,
            label: einvoiceTabLabels[key],
          }))}
          value={tab}
          onChange={switchTab}
          disabled={busy || done}
        />
        <fieldset className="sales-einvoice-buyer">
          <legend>Người mua</legend>
          <Field
            label={individual ? 'Họ tên người mua' : 'Tên đơn vị mua'}
            required
            wide
            error={shownError('name')}
          >
            <input
              name="name"
              maxLength={400}
              value={buyer.name}
              disabled={busy || done}
              onChange={(e) => setField('name', e.target.value)}
              onBlur={() => blur('name')}
            />
          </Field>
          <Field
            label={individual ? 'Số định danh / MST cá nhân' : 'Mã số thuế'}
            required={!individual}
            error={shownError('taxCode')}
          >
            <input
              name="taxCode"
              inputMode="numeric"
              placeholder={
                individual
                  ? '12 số định danh hoặc 10 số MST cá nhân'
                  : '10 số hoặc 0123456789-001'
              }
              value={buyer.taxCode}
              disabled={busy || done}
              onChange={(e) => setField('taxCode', e.target.value)}
              onBlur={() => {
                blur('taxCode')
                setBuyer((current) => ({
                  ...current,
                  taxCode: individual
                    ? current.taxCode.trim()
                    : normalizeTaxCode(current.taxCode),
                }))
              }}
            />
          </Field>
          {!individual && (
            <Field label="Họ tên người mua hàng" error={shownError('contact')}>
              <input
                name="contact"
                maxLength={100}
                value={buyer.contact}
                disabled={busy || done}
                onChange={(e) => setField('contact', e.target.value)}
                onBlur={() => blur('contact')}
              />
            </Field>
          )}
          <Field
            label="Địa chỉ"
            required={!individual}
            wide
            error={shownError('address')}
          >
            <input
              name="address"
              maxLength={500}
              value={buyer.address}
              disabled={busy || done}
              onChange={(e) => setField('address', e.target.value)}
              onBlur={() => blur('address')}
            />
          </Field>
          <Field label="Số điện thoại" error={shownError('phone')}>
            <input
              name="phone"
              type="tel"
              value={buyer.phone}
              disabled={busy || done}
              onChange={(e) => setField('phone', e.target.value)}
              onBlur={() => blur('phone')}
            />
          </Field>
          <Field label="Email nhận hóa đơn" error={shownError('email')}>
            <input
              name="email"
              type="email"
              maxLength={100}
              value={buyer.email}
              disabled={busy || done}
              onChange={(e) => setField('email', e.target.value)}
              onBlur={() => blur('email')}
            />
          </Field>
        </fieldset>

        {exported && (
          <Field
            label={reasonFieldLabel(move)}
            wide
            error={shownError('reason')}
          >
            <textarea
              name="reason"
              maxLength={500}
              rows={2}
              value={reason}
              disabled={busy || done}
              onChange={(e) => {
                setReason(e.target.value)
                setDirty((current) => ({ ...current, reason: true }))
                setServerErrors((current) => ({
                  ...current,
                  reason: undefined,
                }))
              }}
              onBlur={() => blur('reason')}
            />
          </Field>
        )}
        {exported && !move && (
          <p className="sales-einvoice-note">
            Nếu kế toán đã lập hóa đơn cho đơn này, báo kế toán lập hóa đơn điều
            chỉnh hoặc thay thế trên MISA.
          </p>
        )}

        <div className="sales-einvoice-preview">
          <div className="sales-einvoice-table-wrap">
            <table className="stock-table">
              <thead>
                <tr>
                  <th>STT</th>
                  <th>Tên</th>
                  <th>ĐVT</th>
                  <th>SL</th>
                  <th>Đơn giá</th>
                  <th>Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.productId + '-' + line.no}>
                    <td>{line.no}</td>
                    <td>{line.partName}</td>
                    <td>{line.unit}</td>
                    <td>{line.quantity}</td>
                    <td>{formatMoney(line.unitPrice)}</td>
                    <td>{formatMoney(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            <span>Cộng tiền hàng</span>
            <strong>{formatMoney(data.total)}</strong>
          </p>
          <p>
            <span>Hình thức thanh toán</span>
            <strong>{paymentMethodText(data.paymentMethod)}</strong>
          </p>
        </div>

        {formError && <FieldError message={formError} />}
      </form>
    </FormDialog>
  )
}

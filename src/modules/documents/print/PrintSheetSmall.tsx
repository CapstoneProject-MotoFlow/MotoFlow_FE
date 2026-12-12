import { formatDateTime, formatMoney } from '../../../shared/utils/format'
import { numberToVietnameseWords } from '../../../shared/utils/numberToVietnameseWords'
import type { DocumentPrint } from '../types'
import {
  RETAIL_SHOP_NAME,
  amountAfterDeposit,
  businessLocationLabel,
  retailBranchLabel,
  retailContactPhone,
  settlementRows,
} from './printLayout'

type TotalRow = {
  label: string
  value: number | null | undefined
  /** Luôn hiện dù giá trị rỗng hoặc 0. */
  always?: boolean
  /** Không đặt thì hiện khi giá trị khác 0. */
  show?: boolean
  strong?: boolean
}

/** Phiếu nhiệt 80 mm cho bán lẻ: tên cửa hàng, chi nhánh, SĐT liên hệ, bảng hàng và số tiền bằng chữ; không logo, không QR. */
export default function PrintSheetSmall({ data }: { data: DocumentPrint }) {
  const totals = data.totals
  const due = amountAfterDeposit(totals)
  const branch = retailBranchLabel(data.store.name)
  const contactPhone = retailContactPhone(data)
  const rows: TotalRow[] = [
    { label: 'Chiết khấu', value: totals?.discountAmount },
    { label: 'Tổng tiền', value: totals?.total, always: true },
    { label: 'Đã cọc', value: totals?.deposit },
    {
      label: 'Khách phải trả',
      value: due,
      always: true,
      strong: true,
    },
    ...settlementRows(totals),
  ]
  return (
    <article className="print-small" aria-label={'Bản in ' + data.number}>
      <p className="print-center">
        <strong>{RETAIL_SHOP_NAME}</strong>
      </p>
      {branch && <p className="print-center">{branch}</p>}
      {contactPhone && <p className="print-center">MS.Nga: {contactPhone}</p>}
      {data.store.address && (
        <p className="print-center">{data.store.address}</p>
      )}
      {data.store.taxCode && (
        <p className="print-center">Mã số thuế: {data.store.taxCode}</p>
      )}
      {data.store.businessLocationCode && (
        <p className="print-center">{businessLocationLabel(data.store)}</p>
      )}
      <p className="print-center">{data.title ?? 'Phiếu bán hàng'}</p>
      <p className="print-center">{data.number}</p>
      <p className="print-center">{formatDateTime(data.documentDate)}</p>
      {data.counterpart && <p>Khách: {data.counterpart.name}</p>}
      <div className="print-divider" />
      {data.lines.map((line) => (
        <div className="print-line" key={line.no}>
          <p>{line.partName}</p>
          <div className="print-row">
            <span>
              {line.quantity} × {formatMoney(line.unitPrice)}
            </span>
            <span>{formatMoney(line.amount)}</span>
          </div>
        </div>
      ))}
      <div className="print-divider" />
      {rows
        .filter(
          (row) =>
            row.always ||
            (row.show ?? (row.value != null && row.value !== 0)),
        )
        .map((row) => (
          <div
            className={row.strong ? 'print-row print-strong' : 'print-row'}
            key={row.label}
          >
            <span>{row.label}</span>
            <span>{formatMoney(row.value)}</span>
          </div>
        ))}
      <p className="print-words">Bằng chữ: {numberToVietnameseWords(due)}</p>
      <div className="print-divider" />
      <p>Người in: {data.printedBy}</p>
      <p className="print-center">Cảm ơn quý khách!</p>
    </article>
  )
}

/**
 * File: modules/sales/SalesVersionsDialog.tsx
 * Loại: POPUP — mở từ chi tiết đơn bán (Owner và Quản lý chi nhánh).
 * Công dụng: PM 06/12, xem mọi phiên bản đã lưu của đơn, mới nhất trước; phần khác phiên bản ngay trước được tô.
 */
import { useEffect, useState, type ReactNode } from 'react'
import FormDialog from '../../shared/ui/FormDialog'
import axiosClient from '../../shared/api/axiosClient'
import { inventoryError } from '../inventory/api'
import { dateTime, money } from '../inventory/presentation'
import {
  compareVersion,
  lineAmount,
  versionCauseLabel,
  type SalesOrderVersionDto,
} from './salesVersions'

/** Giá trị cũ gạch ngang trước giá trị mới. */
function Changed({
  before,
  children,
}: {
  before?: ReactNode
  children: ReactNode
}) {
  if (before === undefined) return <>{children}</>
  return (
    <>
      <del className="sales-versions-old">{before}</del> <ins>{children}</ins>
    </>
  )
}

function priceLabel(version: SalesOrderVersionDto) {
  return version.priceType === 'WHOLESALE'
    ? 'Bán buôn · chiết khấu ' + Number(version.discountRate ?? 0) + '%'
    : 'Bán lẻ'
}

export default function SalesVersionsDialog({
  orderId,
  code,
  onClose,
}: {
  orderId: number
  code: string
  onClose: () => void
}) {
  const [versions, setVersions] = useState<SalesOrderVersionDto[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    axiosClient
      .get<SalesOrderVersionDto[]>(`/sales-orders/${orderId}/versions`, {
        signal: controller.signal,
      })
      .then(({ data }) => setVersions(data))
      .catch((cause) => {
        if (!controller.signal.aborted) setError(inventoryError(cause))
      })
    return () => controller.abort()
  }, [orderId])
  return (
    <FormDialog
      title={'Các phiên bản đơn ' + code}
      formId="sales-versions"
      submitLabel=""
      hideSubmit
      closeLabel="Đóng"
      className="sales-versions-dialog"
      onClose={onClose}
    >
      {error ? (
        <p role="alert" className="sales-versions-message">
          {error}
        </p>
      ) : !versions ? (
        <p role="status" className="sales-versions-message">
          Đang tải các phiên bản…
        </p>
      ) : !versions.length ? (
        <p className="sales-versions-message">Đơn chưa có phiên bản nào.</p>
      ) : (
        <ol className="sales-versions">
          {versions
            .map((version, index) => ({
              version,
              diff: compareVersion(version, versions[index - 1]),
            }))
            .reverse()
            .map(({ version, diff }) => (
              <li key={version.version}>
                <h3>
                  Phiên bản {version.version} ·{' '}
                  {versionCauseLabel[version.cause] ?? version.cause}
                  <small>
                    {version.savedBy ?? '—'} · {dateTime(version.savedAt)}
                  </small>
                </h3>
                <p className="sales-versions-facts">
                  <span className={diff.customerChanged ? 'changed' : ''}>
                    Khách:{' '}
                    {version.customerName
                      ? version.customerName +
                        (version.customerPhone
                          ? ' · ' + version.customerPhone
                          : '')
                      : 'Khách lẻ'}
                  </span>
                  <span
                    className={
                      diff.priceTypeChanged || diff.discountChanged
                        ? 'changed'
                        : ''
                    }
                  >
                    {priceLabel(version)}
                  </span>
                </p>
                <div className="sales-versions-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Mã</th>
                        <th>Tên</th>
                        <th>SL yêu cầu</th>
                        <th>SL giao</th>
                        <th>Đơn giá</th>
                        <th>Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diff.lines.map((line) => (
                        <tr
                          key={line.productId}
                          className={
                            'sales-versions-' +
                            line.state +
                            (line.short ? ' sales-versions-short' : '')
                          }
                        >
                          <td>{line.sku}</td>
                          <td>
                            <span>{line.partName}</span>
                            {line.state === 'added' && <small>Thêm mới</small>}
                            {line.state === 'removed' && <small>Đã bỏ</small>}
                          </td>
                          <td>
                            <Changed before={line.previousRequestedQty}>
                              {line.requestedQty}
                            </Changed>
                          </td>
                          <td>
                            <Changed before={line.previousDeliveredQty}>
                              {line.deliveredQty ?? '—'}
                            </Changed>
                          </td>
                          <td>
                            <Changed
                              before={
                                line.previousUnitPrice === undefined
                                  ? undefined
                                  : money.format(line.previousUnitPrice)
                              }
                            >
                              {money.format(line.actualUnitPrice)}
                            </Changed>
                          </td>
                          <td>
                            {line.state === 'removed'
                              ? '—'
                              : money.format(lineAmount(line))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th colSpan={5}>Tổng tham chiếu</th>
                        <td>{money.format(version.referenceTotal)}</td>
                      </tr>
                      <tr>
                        <th colSpan={5}>Tổng</th>
                        <td>{money.format(version.total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </li>
            ))}
        </ol>
      )}
    </FormDialog>
  )
}

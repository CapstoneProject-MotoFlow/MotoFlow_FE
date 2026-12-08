/**
 * File: modules/reports/EInvoiceReportPanel.tsx
 * Loại: THÀNH PHẦN — tab "HĐĐT theo ngày" trong màn Báo cáo bán hàng (không phải màn hình độc lập).
 * Công dụng: Danh sách đơn hoàn tất trong khoảng ngày kèm trạng thái xuất HĐĐT (GET /reports/einvoices),
 * lọc Chưa xuất / Đã xuất, xuất danh sách ra Excel cho kế toán đối chiếu, và đường khách lẻ: gom đợt,
 * tải lại file đợt, xuất lại một đơn khách lẻ sau điều chỉnh.
 */
import { useCallback, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { Link } from 'react-router-dom'
import axiosClient from '../../shared/api/axiosClient'
import ConfirmDialog from '../../shared/ui/ConfirmDialog'
import Icon from '../../shared/ui/Icon'
import InfoTip from '../../shared/ui/InfoTip'
import SearchableFilter from '../../shared/ui/SearchableFilter'
import { formatDateTime, formatMoney } from '../../shared/utils/format'
import { createXlsx, downloadBlob } from '../../shared/utils/xlsx'
import {
  batchResultMessage,
  consumerReexportMessage,
  createEInvoiceBatchFile,
  downloadEInvoiceBatch,
  reexportConsumerOrderFile,
} from '../sales/einvoiceActions'
import { inventoryError, useInventoryScope } from '../inventory/api'
import { defaultTo, useLoad } from './reportData'
import {
  batchConfirmMessage,
  batchDisabledReason,
  batchErrorTone,
  batchFromDate,
  buildEInvoiceListRows,
  canReexportConsumer,
  einvoiceListFileName,
  einvoiceRangeError,
  einvoiceTotalsText,
  exportPathLabel,
  type EInvoiceReport,
} from './einvoiceReport'

type ExportedFilter = '' | 'false' | 'true'

/** Thông báo sau một thao tác: xanh (thành công), xanh nhạt/trung tính (info), đỏ (lỗi). */
type Notice = { tone: 'success' | 'info' | 'error'; lines: string[] }

/** "2026-12-07" -> "07/12/2026". */
const dmy = (date: string) => date.slice(0, 10).split('-').reverse().join('/')

/** Ngày trên một dòng, giờ ở dòng nhỏ bên dưới, để cột ngày trong bảng hẹp lại. */
function DateTimeCell({ value }: { value: string | null }) {
  const [date, time] = formatDateTime(value).split(' ')
  return (
    <>
      {date}
      {time && <small>{time}</small>}
    </>
  )
}

/** Lỗi API thành thông báo: MSG380 là info, còn lại là lỗi đỏ. */
function failureNotice(error: unknown): Notice {
  const code = isAxiosError<{ code?: string }>(error)
    ? error.response?.data?.code
    : undefined
  return { tone: batchErrorTone(code), lines: [inventoryError(error)] }
}

/** Số đợt ở cột Đợt: bấm để tải lại file của đợt (GET, không ghi gì). */
function BatchButton({
  batchId,
  disabled,
  onDownload,
}: {
  batchId: number
  disabled: boolean
  onDownload: (batchId: number) => void
}) {
  return (
    <button
      type="button"
      className="einv-link-button"
      title="Tải lại file đợt"
      disabled={disabled}
      onClick={() => onDownload(batchId)}
    >
      #{batchId}
    </button>
  )
}

export function EInvoiceReportPanel() {
  const scope = useInventoryScope()
  const today = defaultTo()
  const [range, setRange] = useState({ from: today, to: today })
  const [exportedFilter, setExportedFilter] = useState<ExportedFilter>('')
  // Ngày bắt đầu danh sách do BE trả về; biết sau lần tải đầu nên lưu cả state (hiển thị) và ref (khi gọi API).
  const [startDate, setStartDate] = useState<string | undefined>()
  const startRef = useRef<string | undefined>(undefined)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const { from, to } = range
  const rangeError = einvoiceRangeError(from, to, startDate)
  const showStore = Boolean(scope.owner && !scope.storeId)
  // Owner chọn cửa hàng ở bộ lọc; BM dùng cửa hàng của chính mình (BE cũng ép như vậy).
  const batchStoreId = scope.owner
    ? scope.storeId
      ? Number(scope.storeId)
      : null
    : (scope.user?.storeId ?? null)
  const batchReason = batchDisabledReason({
    owner: Boolean(scope.owner),
    storeId: batchStoreId,
    rangeError,
  })

  const load = useCallback(
    async (signal: AbortSignal) => {
      if (einvoiceRangeError(from, to, startRef.current)) return null
      const report = await axiosClient
        .get<EInvoiceReport>('/reports/einvoices', {
          params: {
            from,
            to,
            storeId: scope.storeId || undefined,
            exported:
              exportedFilter === '' ? undefined : exportedFilter === 'true',
          },
          signal,
        })
        .then((response) => response.data)
      if (!signal.aborted) {
        startRef.current = report.startDate
        setStartDate(report.startDate)
      }
      return report
    },
    [from, to, exportedFilter, scope.storeId],
  )
  const state = useLoad(
    `einvoice:${from}:${to}:${exportedFilter}:${scope.storeId}`,
    load,
  )
  const data = rangeError ? null : (state.data ?? null)

  /** Chạy một thao tác có khóa nút; kết quả hoặc lỗi hiện ở thông báo, rồi tải lại bảng nếu cần. */
  async function run(task: () => Promise<Notice | null>, reload: boolean) {
    setBusy(true)
    try {
      setNotice(await task())
    } catch (error) {
      setNotice(failureNotice(error))
    } finally {
      setBusy(false)
      if (reload) state.reload()
    }
  }

  /** Đổi khoảng ngày, trạng thái hoặc cửa hàng thì bỏ thông báo của thao tác cũ (không để sang cửa hàng khác). */
  function changeDate(field: 'from' | 'to', value: string) {
    setNotice(null)
    setRange((current) => ({ ...current, [field]: value }))
  }

  function downloadBatch(batchId: number) {
    void run(async () => {
      await downloadEInvoiceBatch(batchId)
      return null
    }, false)
  }

  function exportExcel() {
    if (!data) return
    downloadBlob(
      einvoiceListFileName(data.from, data.to),
      createXlsx([
        { name: 'HDDT', rows: buildEInvoiceListRows(data, showStore) },
      ]),
    )
  }

  return (
    <>
      <section className="sr-filters" aria-label="Bộ lọc HĐĐT">
        <div className="sr-field">
          <span>Từ ngày – đến ngày</span>
          <div className="sr-range">
            <input
              type="date"
              aria-label="Từ ngày"
              value={from}
              min={startDate}
              max={to || undefined}
              onChange={(event) => changeDate('from', event.target.value)}
            />
            <span aria-hidden="true">–</span>
            <input
              type="date"
              aria-label="Đến ngày"
              value={to}
              min={startDate}
              onChange={(event) => changeDate('to', event.target.value)}
            />
          </div>
        </div>
        <label className="sr-field">
          <span>Trạng thái xuất</span>
          <select
            value={exportedFilter}
            onChange={(event) => {
              setNotice(null)
              setExportedFilter(event.target.value as ExportedFilter)
            }}
          >
            <option value="">Tất cả</option>
            <option value="false">Chưa xuất</option>
            <option value="true">Đã xuất</option>
          </select>
        </label>
        <div className="sr-field sr-store-field">
          <span>Cửa hàng</span>
          {scope.owner ? (
            <SearchableFilter
              label="Cửa hàng"
              value={scope.storeId}
              options={[
                { value: '', label: 'Mọi cửa hàng' },
                ...scope.stores.map((store) => ({
                  value: String(store.id),
                  label: store.storeName,
                })),
              ]}
              searchPlaceholder="Tìm cửa hàng..."
              onChange={(storeId) => {
                setNotice(null)
                scope.filter({ storeId })
              }}
            />
          ) : (
            <strong className="sr-store-name">{scope.warehouse}</strong>
          )}
        </div>
      </section>
      {startDate && (
        <p className="einv-note">
          Danh sách tính từ ngày {dmy(startDate)}. Tiền hàng đã trừ các điều
          chỉnh đã áp dụng.
        </p>
      )}
      {notice && (
        <div
          className={`einv-notice einv-notice--${notice.tone}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          {notice.lines.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </div>
      )}
      {rangeError ? (
        <div className="report-error einv-error" role="alert">
          {rangeError}
        </div>
      ) : state.error ? (
        <div className="report-error einv-error" role="alert">
          {state.error}
          <button type="button" onClick={state.reload}>
            Thử lại
          </button>
        </div>
      ) : !data ? (
        <div className="report-state">Đang tải dữ liệu…</div>
      ) : (
        <section className="sr-panel">
          <header className="einv-toolbar">
            <h2>Hóa đơn điện tử theo ngày</h2>
            <button
              type="button"
              className="mf-btn mf-btn--secondary"
              disabled={busy || batchReason !== null}
              title={batchReason ?? (busy ? 'Đang xử lý…' : undefined)}
              onClick={() => setConfirming(true)}
            >
              <Icon name="download" />
              Xuất file khách lẻ
            </button>
            <button
              type="button"
              className="mf-btn mf-btn--secondary"
              disabled={data.rows.length === 0}
              onClick={exportExcel}
            >
              <Icon name="download" />
              Xuất danh sách
            </button>
          </header>
          {data.rows.length === 0 ? (
            <p className="report-state">
              Không có đơn hoàn tất trong khoảng ngày này.
            </p>
          ) : (
            <div className="report-table-wrap einv-table-wrap">
              <table className="einv-table">
                <thead>
                  <tr>
                    <th>Ngày hoàn tất</th>
                    <th>Mã đơn</th>
                    {showStore && <th>Cửa hàng</th>}
                    <th>Đường</th>
                    <th>Người mua</th>
                    <th>MST</th>
                    <th>Lần xuất gần nhất</th>
                    <th>Số lần xuất</th>
                    <th>Đợt</th>
                    <th>Tiền hàng</th>
                    <th>% GTGT</th>
                    <th>
                      Cảnh báo{' '}
                      <InfoTip text="Đang điều chỉnh: đơn còn yêu cầu điều chỉnh chưa áp dụng, chưa xuất được. Điều chỉnh sau khi xuất: cần xuất lại HĐĐT." />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.orderId}>
                      <td>
                        <DateTimeCell value={row.completedAt} />
                      </td>
                      <td>
                        <Link to={`/sales-orders/${row.orderId}`}>
                          SO-{row.orderId}
                        </Link>
                      </td>
                      {showStore && (
                        <td>
                          <div className="einv-store">{row.storeName}</div>
                        </td>
                      )}
                      <td>{exportPathLabel(row)}</td>
                      <td>
                        <div className="einv-buyer">{row.buyerName ?? '—'}</div>
                      </td>
                      <td>{row.buyerTaxCode ?? '—'}</td>
                      <td>
                        <DateTimeCell value={row.lastExportedAt} />
                      </td>
                      <td>{row.exportCount}</td>
                      <td>
                        {row.batchId == null ? (
                          ''
                        ) : (
                          <BatchButton
                            batchId={row.batchId}
                            disabled={busy}
                            onDownload={downloadBatch}
                          />
                        )}
                      </td>
                      <td>{formatMoney(row.amount)}</td>
                      <td>{row.vatRate == null ? '—' : `${row.vatRate}%`}</td>
                      <td>
                        <div className="einv-warnings">
                          {row.openCorrection && (
                            <span className="einv-flag einv-flag--warn">
                              Đang điều chỉnh
                            </span>
                          )}
                          {row.correctedAfterExport && (
                            <span className="einv-flag einv-flag--alert">
                              Điều chỉnh sau khi xuất
                            </span>
                          )}
                          {canReexportConsumer(row) && (
                            <button
                              type="button"
                              className="einv-link-button"
                              disabled={busy}
                              onClick={() =>
                                run(
                                  async () => ({
                                    tone: 'success',
                                    lines: [
                                      consumerReexportMessage(
                                        await reexportConsumerOrderFile(
                                          row.orderId,
                                        ),
                                      ),
                                    ],
                                  }),
                                  true,
                                )
                              }
                            >
                              Xuất lại đơn này
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={showStore ? 9 : 8}>
                      {einvoiceTotalsText(data)}
                    </th>
                    <td>{formatMoney(data.totals.amount)}</td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      )}
      {confirming && batchStoreId != null && (
        <ConfirmDialog
          title="Xuất file khách lẻ"
          confirmLabel="Xuất file"
          message={batchConfirmMessage(
            scope.warehouse,
            batchFromDate(from, startDate),
            to,
          )}
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            setConfirming(false)
            await run(async () => {
              const batch = await createEInvoiceBatchFile({
                storeId: batchStoreId,
                from: batchFromDate(from, startDate),
                to,
              })
              const result = batchResultMessage(batch)
              return {
                tone: 'success',
                lines: result.skipped
                  ? [result.message, result.skipped]
                  : [result.message],
              }
            }, true)
          }}
        />
      )}
    </>
  )
}

/**
 * File: modules/reports/EInvoiceReportPanel.tsx
 * Loại: THÀNH PHẦN — tab "HĐĐT theo ngày" trong màn Báo cáo bán hàng (không phải màn hình độc lập).
 * Công dụng: Danh sách đơn hoàn tất trong khoảng ngày kèm trạng thái xuất HĐĐT (GET /reports/einvoices),
 * lọc Chưa xuất / Đã xuất, và xuất danh sách ra Excel cho kế toán đối chiếu.
 */
import { useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../../shared/api/axiosClient'
import Icon from '../../shared/ui/Icon'
import InfoTip from '../../shared/ui/InfoTip'
import SearchableFilter from '../../shared/ui/SearchableFilter'
import { formatDateTime, formatMoney } from '../../shared/utils/format'
import { createXlsx, downloadBlob } from '../../shared/utils/xlsx'
import { useInventoryScope } from '../inventory/api'
import { defaultTo, useLoad } from './reportData'
import {
  buildEInvoiceListRows,
  buyerTypeLabel,
  einvoiceListFileName,
  einvoiceRangeError,
  type EInvoiceReport,
} from './einvoiceReport'

type ExportedFilter = '' | 'false' | 'true'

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

export function EInvoiceReportPanel() {
  const scope = useInventoryScope()
  const today = defaultTo()
  const [range, setRange] = useState({ from: today, to: today })
  const [exportedFilter, setExportedFilter] = useState<ExportedFilter>('')
  // Ngày bắt đầu danh sách do BE trả về; biết sau lần tải đầu nên lưu cả state (hiển thị) và ref (khi gọi API).
  const [startDate, setStartDate] = useState<string | undefined>()
  const startRef = useRef<string | undefined>(undefined)
  const { from, to } = range
  const rangeError = einvoiceRangeError(from, to, startDate)
  const showStore = Boolean(scope.owner && !scope.storeId)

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

  function changeDate(field: 'from' | 'to', value: string) {
    setRange((current) => ({ ...current, [field]: value }))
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
            onChange={(event) =>
              setExportedFilter(event.target.value as ExportedFilter)
            }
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
              onChange={(storeId) => scope.filter({ storeId })}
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
                      <td>{buyerTypeLabel(row.buyerType)}</td>
                      <td>
                        <div className="einv-buyer">{row.buyerName ?? '—'}</div>
                      </td>
                      <td>{row.buyerTaxCode ?? '—'}</td>
                      <td>
                        <DateTimeCell value={row.lastExportedAt} />
                      </td>
                      <td>{row.exportCount}</td>
                      <td>{row.batchId == null ? '' : `#${row.batchId}`}</td>
                      <td>{formatMoney(row.amount)}</td>
                      <td>{row.vatRate == null ? '—' : `${row.vatRate}%`}</td>
                      <td>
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
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={showStore ? 9 : 8}>
                      Tổng: {data.totals.orders} đơn · đã xuất{' '}
                      {data.totals.exported} · chưa xuất{' '}
                      {data.totals.notExported}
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
    </>
  )
}

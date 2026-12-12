/**
 * File: modules/reports/EInvoiceReportPanel.tsx
 * Loại: THÀNH PHẦN — tab "HĐĐT theo ngày" trong màn Báo cáo bán hàng (không phải màn hình độc lập).
 * Công dụng: Danh sách đơn hoàn tất trong khoảng ngày kèm trạng thái xuất HĐĐT (GET /reports/einvoices),
 * lọc Chưa xuất / Đã xuất, xuất danh sách ra Excel cho kế toán đối chiếu, và đường khách lẻ: người bán tick
 * các đơn chưa xuất rồi gom thành một đợt, tải lại file đợt, xuất lại một đơn khách lẻ sau điều chỉnh.
 */
import { useCallback, useMemo, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { Link } from 'react-router-dom'
import axiosClient from '../../shared/api/axiosClient'
import ConfirmDialog from '../../shared/ui/ConfirmDialog'
import Icon from '../../shared/ui/Icon'
import InfoTip from '../../shared/ui/InfoTip'
import SearchableFilter from '../../shared/ui/SearchableFilter'
import {
  FilterBar,
  FilterField,
  ListCard,
  StatusBadge,
  type StatusTone,
} from '../../shared/ui/list'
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
  batchBlockReason,
  batchConfirmMessage,
  batchDisabledReason,
  batchErrorTone,
  batchFromDate,
  buildEInvoiceListRows,
  buyerTypeCell,
  canReexportConsumer,
  canSelectForBatch,
  einvoiceListFileName,
  einvoiceRangeError,
  einvoiceStatus,
  einvoiceTotalsText,
  keepSelectable,
  onlyCorrectedAfterExport,
  MAX_BATCH_ORDERS,
  selectBlockReason,
  type EInvoiceReport,
} from './einvoiceReport'

type ExportedFilter = '' | 'false' | 'true' | 'corrected'

/** Thông báo sau một thao tác: xanh (thành công), xanh nhạt/trung tính (info), đỏ (lỗi). */
type Notice = { tone: 'success' | 'info' | 'error'; lines: string[] }

const NO_ORDERS: ReadonlySet<number> = new Set()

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

/** Số đợt ở cột Trạng thái: bấm để tải lại file của đợt (GET, không ghi gì). */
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
      className="mf-btn mf-btn--sm mf-btn--secondary"
      title={`Tải lại file đợt #${batchId}`}
      disabled={disabled}
      onClick={() => onDownload(batchId)}
    >
      {`Đợt #${batchId}`}
    </button>
  )
}

/** Trạng thái HĐĐT: đã xuất xanh, chưa xuất vàng, không cần xuất (đơn 0 đ) xám. */
const einvoiceStatusTones: Record<
  ReturnType<typeof einvoiceStatus>['tone'],
  StatusTone
> = {
  done: 'success',
  todo: 'warning',
  none: 'muted',
}

function EInvoiceStatusBadge({
  row,
}: {
  row: Parameters<typeof einvoiceStatus>[0]
}) {
  const status = einvoiceStatus(row)
  return (
    <StatusBadge tone={einvoiceStatusTones[status.tone]}>
      {status.label}
    </StatusBadge>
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
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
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
              exportedFilter === ''
                ? undefined
                : exportedFilter !== 'false',
          },
          signal,
        })
        .then((response) => response.data)
      if (!signal.aborted) {
        startRef.current = report.startDate
        setStartDate(report.startDate)
      }
      return exportedFilter === 'corrected'
        ? onlyCorrectedAfterExport(report)
        : report
    },
    [from, to, exportedFilter, scope.storeId],
  )
  const state = useLoad(
    `einvoice:${from}:${to}:${exportedFilter}:${scope.storeId}`,
    load,
  )
  const data = rangeError ? null : (state.data ?? null)
  // Chỉ tính các đơn đã tick mà vẫn còn trong danh sách và vẫn gom được; không cần đồng bộ bằng effect.
  const chosen = useMemo(
    () => (data ? keepSelectable(selected, data.rows) : NO_ORDERS),
    [selected, data],
  )
  const selectable = data ? data.rows.filter(canSelectForBatch) : []
  const allChosen =
    selectable.length > 0 && selectable.every((row) => chosen.has(row.orderId))
  const someChosen = chosen.size > 0 && !allChosen
  // Đã tick đủ số đơn tối đa của một đợt: các ô chưa tick khóa lại.
  const full = chosen.size >= MAX_BATCH_ORDERS
  // Lý do không tick được (chưa chọn cửa hàng, lỗi khoảng ngày); cả cột tick khóa và hiện lý do này.
  const tickBlock = batchBlockReason({
    owner: Boolean(scope.owner),
    storeId: batchStoreId,
    rangeError,
  })
  const batchReason = batchDisabledReason({
    owner: Boolean(scope.owner),
    storeId: batchStoreId,
    rangeError,
    selected: chosen.size,
  })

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

  /** Đổi ngày, trạng thái hoặc cửa hàng: bỏ thông báo cũ và các đơn đã tick (không để sang cửa hàng/kỳ khác). */
  function resetChoices() {
    setNotice(null)
    setSelected(new Set())
  }

  function changeDate(field: 'from' | 'to', value: string) {
    resetChoices()
    setRange((current) => ({ ...current, [field]: value }))
  }

  function toggleOrder(orderId: number, on: boolean) {
    // Dựa trên các đơn còn tick được (chosen), nên đơn đã rời danh sách không còn tính vào giới hạn.
    const next = new Set(chosen)
    if (on && next.size < MAX_BATCH_ORDERS) next.add(orderId)
    else next.delete(orderId)
    setSelected(next)
  }

  /** Lý do ô tick của một dòng bị khóa (cả cột khóa, đơn không gom được, đã đủ tối đa), hoặc null. */
  function rowTickReason(row: EInvoiceReport['rows'][number]) {
    if (tickBlock) return tickBlock
    const blocked = selectBlockReason(row)
    if (blocked) return blocked
    return full && !chosen.has(row.orderId)
      ? `Mỗi đợt tối đa ${MAX_BATCH_ORDERS} đơn.`
      : null
  }

  /** Ô "chọn tất cả": đang tick hết hoặc đã đủ tối đa thì bỏ hết, còn lại tick tới tối đa một đợt. */
  function toggleAll() {
    setSelected(
      allChosen || full
        ? new Set()
        : new Set(
            selectable.slice(0, MAX_BATCH_ORDERS).map((row) => row.orderId),
          ),
    )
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
      <FilterBar label="Bộ lọc HĐĐT">
        <FilterField as="div" label="Từ ngày – đến ngày">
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
        </FilterField>
        <FilterField label="Trạng thái xuất">
          <select
            value={exportedFilter}
            onChange={(event) => {
              resetChoices()
              setExportedFilter(event.target.value as ExportedFilter)
            }}
          >
            <option value="">Tất cả</option>
            <option value="false">Chưa xuất</option>
            <option value="true">Đã xuất</option>
            <option value="corrected">Điều chỉnh sau khi xuất</option>
          </select>
        </FilterField>
        <FilterField as="div" label="Cửa hàng" className="sr-store-field">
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
                resetChoices()
                scope.filter({ storeId })
              }}
            />
          ) : (
            <strong className="sr-store-name">{scope.warehouse}</strong>
          )}
        </FilterField>
      </FilterBar>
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
        <ListCard
          title="Hóa đơn điện tử theo ngày"
          actions={
            <>
              <button
                type="button"
                className="mf-btn mf-btn--secondary"
                disabled={busy || batchReason !== null}
                title={batchReason ?? (busy ? 'Đang xử lý…' : undefined)}
                onClick={() => setConfirming(true)}
              >
                <Icon name="download" />
                Xuất file khách lẻ
                {chosen.size > 0 && ` (${chosen.size})`}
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
            </>
          }
        >
          {data.rows.length === 0 ? (
            <p className="report-state">
              {exportedFilter === 'corrected'
                ? 'Không có đơn điều chỉnh sau khi xuất trong khoảng ngày này.'
                : 'Không có đơn hoàn tất trong khoảng ngày này.'}
            </p>
          ) : (
            <div className="mf-table-scroll report-table-wrap einv-table-wrap">
              <table className="mf-table einv-table">
                <thead>
                  <tr>
                    <th className="einv-check">
                      <input
                        type="checkbox"
                        aria-label="Chọn tất cả đơn chưa xuất"
                        ref={(element) => {
                          if (element) element.indeterminate = someChosen
                        }}
                        checked={allChosen}
                        disabled={
                          busy || tickBlock !== null || selectable.length === 0
                        }
                        title={
                          tickBlock ??
                          (selectable.length === 0
                            ? 'Không có đơn nào chưa xuất để chọn.'
                            : undefined)
                        }
                        onChange={toggleAll}
                      />
                    </th>
                    <th>Ngày hoàn tất</th>
                    <th>Mã đơn</th>
                    {showStore && <th>Cửa hàng</th>}
                    <th>Người mua</th>
                    <th>MST</th>
                    <th>Trạng thái</th>
                    <th>
                      Loại{' '}
                      <InfoTip text="Có MST: xuất riêng cho đơn vị có MST. Cá nhân: xuất riêng, có tên. Khách lẻ: gom đợt, không tên." />
                    </th>
                    <th>Lần xuất gần nhất</th>
                    <th className="mf-num">Số lần xuất</th>
                    <th className="mf-num">Tiền hàng</th>
                    <th>
                      Cảnh báo{' '}
                      <InfoTip text="Đang điều chỉnh: đơn còn yêu cầu điều chỉnh chưa áp dụng, chưa xuất được. Điều chỉnh sau khi xuất: cần xuất lại HĐĐT." />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.orderId}>
                      <td className="einv-check">
                        <input
                          type="checkbox"
                          aria-label={'Chọn SO-' + row.orderId}
                          checked={chosen.has(row.orderId)}
                          disabled={busy || rowTickReason(row) !== null}
                          title={rowTickReason(row) ?? undefined}
                          onChange={(event) =>
                            toggleOrder(row.orderId, event.target.checked)
                          }
                        />
                      </td>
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
                      <td>
                        <div className="einv-buyer">{row.buyerName ?? '—'}</div>
                      </td>
                      <td>{row.buyerTaxCode ?? '—'}</td>
                      <td>
                        <div className="mf-badges">
                          <EInvoiceStatusBadge row={row} />
                          {row.batchId != null && (
                            <div className="mf-row-actions">
                              <BatchButton
                                batchId={row.batchId}
                                disabled={busy}
                                onDownload={downloadBatch}
                              />
                            </div>
                          )}
                        </div>
                      </td>
                      <td>{buyerTypeCell(row)}</td>
                      <td>
                        <DateTimeCell value={row.lastExportedAt} />
                      </td>
                      <td className="mf-num">{row.exportCount}</td>
                      <td className="mf-num">{formatMoney(row.amount)}</td>
                      <td>
                        <div className="mf-badges">
                          {row.openCorrection && (
                            <StatusBadge tone="warning">
                              Đang điều chỉnh
                            </StatusBadge>
                          )}
                          {row.correctedAfterExport && (
                            <StatusBadge tone="danger">
                              Điều chỉnh sau khi xuất
                            </StatusBadge>
                          )}
                        </div>
                        {canReexportConsumer(row) && (
                          <div className="mf-row-actions">
                            <button
                              type="button"
                              className="mf-btn mf-btn--sm mf-btn--secondary"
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
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={showStore ? 10 : 9}>
                      {einvoiceTotalsText(data)}
                    </th>
                    <td className="mf-num">
                      {formatMoney(data.totals.amount)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </ListCard>
      )}
      {confirming && batchStoreId != null && (
        <ConfirmDialog
          title="Xuất file khách lẻ"
          confirmLabel="Xuất file"
          message={batchConfirmMessage(scope.warehouse, chosen.size)}
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            const orderIds = [...chosen].sort((a, b) => a - b)
            setConfirming(false)
            await run(async () => {
              const batch = await createEInvoiceBatchFile({
                storeId: batchStoreId,
                from: batchFromDate(from, startDate),
                to,
                orderIds,
              })
              const result = batchResultMessage(batch)
              return {
                tone: 'success',
                lines: result.skipped
                  ? [result.message, result.skipped]
                  : [result.message],
              }
            }, true)
            // Sau mỗi lần gom (dù thành công hay lỗi) bỏ tick, để không gom lại nhầm các đơn cũ.
            setSelected(new Set())
          }}
        />
      )}
    </>
  )
}

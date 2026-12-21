import PageBackLink from '../../shared/ui/PageBackLink'
import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import axiosClient from '../../shared/api/axiosClient'
import { useAuth } from '../../shared/hooks/useAuth'
import { apiMessage } from '../suppliers/supplierService'
import ReceiptActionDialog from './ReceiptActionDialog'
import ConfirmDialog from '../../shared/ui/ConfirmDialog'
import {
  excessDecisionBody,
  expiredGoodsError,
  excessUndecidedCount,
  inspectionCountFields,
  inspectionResult,
  inspectionResultFields,
  receiptDateLimits,
} from './receivingRules'
import LotDatesDialog, { type LotDates } from './LotDatesDialog'
import ReceiptDocuments, { type ReceiptDocument } from './ReceiptDocuments'
import PassAllButton from './PassAllButton'
import InspectionNoteField from './InspectionNoteField'
import { documentCode } from '../../shared/utils/documentCode'
import { formatDate, formatMoney } from '../../shared/utils/format'
import { useLiveReloadPause, useQuietRefresh } from '../../shared/live/useLiveReload'
import ProductQuickView from '../catalog/components/ProductQuickView'
import './receiving.css'

type Line = {
  id: number
  productId: number
  sku: string
  partName: string
  binLocation: string | null
  expectedQty: number | null
  documentQty: number
  deliveredQty: number
  passedQty: number
  wrongItemQty: number
  damagedQty: number
  shortQty: number
  toStockQty: number
  excessQty: number
  excessDecision: string
  /** W-02 (05/12): lý do Owner từ chối hàng thừa, null khi chưa từ chối. */
  excessRejectReason?: string | null
  unitPrice?: number | null
  manufacturerLotNo: string | null
  manufactureDate: string | null
  expiryDate: string | null
}

type Receipt = {
  id: number
  replacement: boolean
  purchaseOrderId: number
  deliveryDocumentNo: string | null
  arrivedAt: string
  recordedById: number | null
  recordedByName?: string | null
  supplierName: string
  storeName: string
  status: string
  recountReason: string | null
  inspectionNote?: string | null
  canRecord: boolean
  canConfirm: boolean
  canReturnForRecount: boolean
  canDecideExcess: boolean
  assignee: { fullName: string } | null
  lines: Line[]
  documents: ReceiptDocument[]
}

type CountField = (typeof inspectionCountFields)[number][0]
type Counts = Record<number, Partial<Record<CountField, string>>>
type Screen = 'inspection' | 'confirmation' | 'excess'

const excessDecisionLabels: Record<string, string> = {
  AWAITING_OWNER: 'Chờ Owner duyệt',
  ACCEPTED: 'Chấp nhận',
  REJECTED: 'Từ chối',
}

export default function LiveReceiptPage({
  id,
  screen,
}: {
  id?: string
  screen?: Screen
}) {
  const { user } = useAuth()
  const location = useLocation()
  const backTo = (location.state as { backTo?: string } | null)?.backTo
  const [receipt, setReceipt] = useState<Receipt>()
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const validId = /^[1-9]\d*$/.test(id ?? '')
  const back =
    backTo ??
    (user?.role !== 'STAFF' && receipt
      ? '/purchase-orders/' + receipt.purchaseOrderId
      : '/purchase-orders')

  useEffect(() => {
    if (!validId) return
    const controller = new AbortController()
    const signal = controller.signal
    void axiosClient
      .get<Receipt>('/goods-receipt-notes/' + id, { signal })
      .then(({ data }) => {
        if (!signal.aborted) {
          setReceipt(data)
          setError('')
        }
      })
      .catch((error) => {
        if (!signal.aborted) setError(apiMessage(error))
      })
    return () => controller.abort()
  }, [id, validId, version])

  useQuietRefresh((signal) => {
    if (!validId) return
    return axiosClient
      .get<Receipt>('/goods-receipt-notes/' + id, { signal })
      .then(({ data }) => {
        if (!signal.aborted) {
          setReceipt(data)
          setError('')
        }
      })
      .catch(() => {})
  }, validId, `${id}:${version}`)

  return (
    <main className="dashboard-content receiving-page">
      <PageBackLink to={back} />
      <header className="receiving-heading">
        <h1>
          {user?.role === 'STAFF' && receipt?.canRecord
            ? `Kiểm nhận phiếu ${documentCode('PN', id)} (của ${documentCode('DNH', receipt.purchaseOrderId)})`
            : `Phiếu nhập ${id ? documentCode('PN', id) : ''}`}
        </h1>
      </header>
      {!validId || error ? (
        <p role="alert">{error || 'Không tìm thấy phiếu.'}</p>
      ) : receipt && String(receipt.id) === id ? (
        <ReceiptForm
          key={`${id}:${version}`}
          receipt={receipt}
          back={back}
          screen={
            screen ??
            (receipt.canDecideExcess
              ? 'excess'
              : receipt.canConfirm || receipt.canReturnForRecount
                ? 'confirmation'
                : 'inspection')
          }
          onAssigned={() => setVersion((value) => value + 1)}
        />
      ) : (
        <p role="status">Đang tải phiếu nhập…</p>
      )}
    </main>
  )
}

function ReceiptForm({
  receipt,
  back,
  screen,
  onAssigned,
}: {
  receipt: Receipt
  back: string
  screen: Screen
  onAssigned: () => void
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // Góp ý cô Hoài: BM lập phiếu nhập xong thì giao ngay cho nhân viên kiểm nhận, không phải quay lại tìm phiếu.
  const [assignment, setAssignment] = useState(
    () =>
      !!(location.state as { assignNow?: boolean } | null)?.assignNow &&
      user?.role === 'BRANCH_MANAGER' &&
      ['AWAITING_INSPECTION', 'AWAITING_RECOUNT'].includes(receipt.status) &&
      !receipt.assignee,
  )
  function closeAssignment() {
    setAssignment(false)
    if ((location.state as { assignNow?: boolean } | null)?.assignNow)
      navigate(location.pathname + location.search, {
        replace: true,
        state: null,
      })
  }
  const [counts, setCounts] = useState<Counts>({})
  const [noteEdit, setNoteEdit] = useState<string | null>(null)
  const inspectionNote = noteEdit ?? receipt.inspectionNote ?? ''
  const setInspectionNote = (value: string) => setNoteEdit(value === (receipt.inspectionNote ?? '') ? null : value)
  const [lotEdits, setLotEdits] = useState<Record<number, LotDates>>({})
  const lotDates: Record<number, LotDates> = {
    ...Object.fromEntries(
      receipt.lines.map((line) => [
        line.id,
        {
          manufacturerLotNo: line.manufacturerLotNo ?? '',
          manufactureDate: line.manufactureDate ?? '',
          expiryDate: line.expiryDate ?? '',
        },
      ]),
    ),
    ...lotEdits,
  }
  const [arrivalEdit, setArrivalEdit] = useState<string | null>(null)
  const arrivedAt = arrivalEdit ?? receipt.arrivedAt?.slice(0, 16) ?? ''
  const setArrivedAt = (value: string) => setArrivalEdit(value === (receipt.arrivedAt?.slice(0, 16) ?? '') ? null : value)
  const [lotDialog, setLotDialog] = useState<number>()
  const lotDialogLine = receipt.lines.find((line) => line.id === lotDialog)
  const [onlyUnchecked, setOnlyUnchecked] = useState(false)
  const [focusedLine, setFocusedLine] = useState<number>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [recountOpen, setRecountOpen] = useState(false)
  const [excessDecisions, setExcessDecisions] = useState<
    Record<number, string>
  >({})
  const [excessReasons, setExcessReasons] = useState<Record<number, string>>({})
  const dirty =
    Object.keys(counts).length > 0 ||
    Object.values(excessDecisions).some(Boolean) ||
    Object.values(excessReasons).some(Boolean) ||
    inspectionNote !== (receipt.inspectionNote ?? '') ||
    arrivedAt !== (receipt.arrivedAt?.slice(0, 16) ?? '') ||
    receipt.lines.some((line) => {
      const info = lotDates[line.id]
      return (
        (info?.manufacturerLotNo ?? '') !== (line.manufacturerLotNo ?? '') ||
        (info?.manufactureDate ?? '') !== (line.manufactureDate ?? '') ||
        (info?.expiryDate ?? '') !== (line.expiryDate ?? '')
      )
    })
  useLiveReloadPause(
    dirty ||
      saving ||
      assignment ||
      confirmOpen ||
      recountOpen ||
      lotDialog != null,
  )
  const editing =
    screen === 'inspection' && receipt.canRecord && receipt.lines.length > 0
  const reviewing = screen === 'excess' && receipt.canDecideExcess
  const confirming = screen === 'confirmation' && receipt.canConfirm
  const recounting = screen === 'confirmation' && receipt.canReturnForRecount
  const showRecount = recounting && recountOpen
  const assignable =
    user?.role === 'BRANCH_MANAGER' &&
    ['AWAITING_INSPECTION', 'AWAITING_RECOUNT'].includes(receipt.status)
  const rows = reviewing
    ? receipt.lines.filter((line) => line.excessDecision === 'AWAITING_OWNER')
    : receipt.lines
  const undecidedExcess = reviewing
    ? excessUndecidedCount(rows, excessDecisions)
    : 0

  function originalCount(line: Line, field: CountField) {
    if (receipt.recordedById != null) return String(line[field])
    return field === 'wrongItemQty' || field === 'damagedQty' ? '0' : ''
  }

  function countValue(line: Line, field: CountField) {
    return counts[line.id]?.[field] ?? originalCount(line, field)
  }

  function editCounts(line: Line, change: Counts[number]) {
    setCounts((previous) => {
      const next = { ...previous }
      const edits = { ...previous[line.id], ...change }
      for (const [field] of inspectionCountFields)
        if (edits[field] === originalCount(line, field)) delete edits[field]
      if (Object.keys(edits).length) next[line.id] = edits
      else delete next[line.id]
      return next
    })
  }

  function resultFor(line: Line) {
    return inspectionResult(
      inspectionCountFields.map(([field]) => countValue(line, field)),
      line.expectedQty ?? 0,
    )
  }
  function hasInvalidLotDates(line: Line) {
    const dates = lotDates[line.id]
    return !!(
      dates?.manufactureDate &&
      dates.expiryDate &&
      dates.expiryDate < dates.manufactureDate
    )
  }
  function expiredGoodsMessage(line: Line) {
    return expiredGoodsError(
      lotDates[line.id]?.expiryDate,
      receiptDateLimits().date,
      resultFor(line)?.passedQty ?? 0,
    )
  }

  const inspectionTotals = editing
    ? rows.reduce(
        (totals, line) => {
          const result = resultFor(line)
          if (result) {
            totals.checked++
            totals.short += result.shortQty
            totals.excess += result.excessQty
            totals.wrongItem += result.wrongItemQty
            totals.damaged += result.damagedQty
          }
          return totals
        },
        { checked: 0, short: 0, excess: 0, wrongItem: 0, damaged: 0 },
      )
    : null
  const noteRequired = editing && rows.some((row) => {
    const result = resultFor(row)
    return !!result && (
      result.deliveredQty !== result.documentQty ||
      result.excessQty > 0 ||
      result.wrongItemQty > 0 ||
      result.damagedQty > 0
    )
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    if (event.target !== event.currentTarget) return
    event.preventDefault()
    if (saving || !(editing || reviewing || confirming || recounting)) return
    const fields = new FormData(event.currentTarget)
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const recount =
      submitter instanceof HTMLButtonElement && submitter.value === 'recount'
    if (
      recount
        ? !showRecount
        : !(editing || reviewing || (confirming && !showRecount))
    )
      return
    if (confirming && !recount) {
      setConfirmOpen(true)
      return
    }
    const reason = String(fields.get('reason') ?? '').trim()
    if (inspectionTotals && inspectionTotals.checked !== receipt.lines.length) {
      setError(
        'Nhập đủ số lượng cho từng phụ tùng. Tổng giao sai và hư hỏng không được vượt số thực giao.',
      )
      return
    }
    if (editing && receipt.lines.some(hasInvalidLotDates)) {
      setError('Hạn dùng không được trước ngày sản xuất. Hãy sửa ngày ở dòng báo lỗi.')
      return
    }
    if (editing && receipt.lines.some((line) => expiredGoodsMessage(line))) {
      setError('Có dòng hàng hết hạn còn số Đạt. Hãy sửa số ở dòng báo lỗi.')
      return
    }
    if (noteRequired && !inspectionNote.trim()) {
      setError('Nhập ghi chú kiểm hàng trước khi gửi kết quả.')
      return
    }
    if (recount && !reason) {
      setError('Nhập lý do trả về kiểm lại.')
      return
    }
    const excessBody = reviewing
      ? excessDecisionBody(rows, excessDecisions, excessReasons)
      : null
    if (typeof excessBody === 'string') {
      setError(excessBody)
      return
    }
    setError('')
    setSaving(true)
    try {
      const path = '/goods-receipt-notes/' + receipt.id
      if (editing) {
        await axiosClient.post(path + '/result', {
          inspectionNote: inspectionNote.trim() || null,
          lines: receipt.lines.map((line) => ({
            lineId: line.id,
            ...Object.fromEntries(
              inspectionCountFields.map(([field]) => [
                field,
                Number(countValue(line, field)),
              ]),
            ),
            manufacturerLotNo:
              lotDates[line.id]?.manufacturerLotNo.trim() || null,
            manufactureDate: lotDates[line.id]?.manufactureDate || null,
            expiryDate: lotDates[line.id]?.expiryDate || null,
          })),
          arrivedAt: arrivedAt || null,
        })
      } else if (reviewing) {
        await axiosClient.post(path + '/excess-decision', excessBody)
      } else if (recount) {
        await axiosClient.post(path + '/recount', { reason })
      } else {
        await axiosClient.post(path + '/confirm')
      }
      navigate(back)
    } catch (error) {
      setError(apiMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className={`receiving-stack${editing ? ' receiving-staff-inspection' : ''}`}
      onSubmit={submit}
    >
      <section className="receiving-panel">
        <header className="receiving-panel-head">
          <h2>
            {editing
              ? 'Chứng từ giao hàng'
              : receipt.deliveryDocumentNo
                ? `Chứng từ giao hàng · ${receipt.deliveryDocumentNo}`
                : 'Chứng từ giao hàng'}
          </h2>
          {assignable && (
            <button
              type="button"
              className="receiving-layout-primary"
              onClick={() => setAssignment(true)}
            >
              {receipt.assignee ? 'Đổi người kiểm nhận' : 'Giao việc'}
            </button>
          )}
        </header>
        <dl
          className={`receiving-info${editing ? ' receiving-staff-receipt-info' : ''}`}
        >
          {editing && (
            <div>
              <dt>Số chứng từ</dt>
              <dd>{receipt.deliveryDocumentNo || '—'}</dd>
            </div>
          )}
          <div>
            <dt>Nhà cung cấp</dt>
            <dd>{receipt.supplierName}</dd>
          </div>
          {!editing && (
            <>
              <div>
                <dt>Mã đơn nhập hàng</dt>
                <dd>{documentCode('DNH', receipt.purchaseOrderId)}</dd>
              </div>
              <div>
                <dt>Kho nhận</dt>
                <dd>{receipt.storeName}</dd>
              </div>
              <div>
                <dt>Người kiểm nhận</dt>
                <dd>{receipt.assignee?.fullName ?? receipt.recordedByName ?? '—'}</dd>
              </div>
            </>
          )}
        </dl>
        {editing && (
          <div className="receiving-layout-fields receiving-staff-controls">
            <div className="receiving-arrival-control">
              <label>
                <span>
                  Thời điểm hàng đến <b aria-hidden="true">*</b>
                </span>
                <input
                  type="datetime-local"
                  required={editing}
                  value={arrivedAt}
                  onChange={(event) => setArrivedAt(event.target.value)}
                />
              </label>
            </div>
          </div>
        )}
        {receipt.recountReason && receipt.status !== 'CONFIRMED' && (
          <p>Yêu cầu kiểm lại: {receipt.recountReason}</p>
        )}
        {editing ? (
          <div className="receiving-staff-files-block">
            <strong>Ảnh chứng từ</strong>
            {/* PM 17/11: Staff xem ảnh giống BM, bằng nút "Xem ảnh chứng từ" (link tải luôn mới). */}
            {receipt.documents?.length ? (
              <ReceiptDocuments
                receiptId={receipt.id}
                documents={receipt.documents}
              />
            ) : (
              <span className="receiving-staff-no-file">
                Chưa có ảnh chứng từ đính kèm.
              </span>
            )}
          </div>
        ) : (
          <ReceiptDocuments
            receiptId={receipt.id}
            documents={receipt.documents}
          />
        )}
      </section>
      <section className="receiving-panel">
        <header className="receiving-panel-head">
          <h2>
            {screen === 'excess'
              ? 'Các dòng hàng nhận thừa'
              : editing
                ? 'Kiểm từng phụ tùng'
                : 'Kết quả kiểm nhận theo phụ tùng'}
          </h2>
          {editing && (
            <label className="receiving-inline">
              <input
                type="checkbox"
                checked={onlyUnchecked}
                onChange={(event) => setOnlyUnchecked(event.target.checked)}
              />{' '}
              Chỉ phụ tùng chưa kiểm
            </label>
          )}
        </header>
        {!rows.length && <p>Phiếu này chưa có dòng phụ tùng để xử lý.</p>}
        {editing &&
          onlyUnchecked &&
          inspectionTotals?.checked === rows.length &&
          focusedLine === undefined && <p>Đã kiểm hết các dòng.</p>}
        <div
          className={`table-scroll${editing ? ' receiving-staff-table-scroll' : ''}`}
        >
          {editing && (
            <p className="receiving-staff-summary">
              Nhập số lượng ghi trên chứng từ của đợt giao này; nhập 0 nếu mã hàng không có trên chứng từ.
            </p>
          )}
          <table>
            <thead>
              <tr>
                <th>Phụ tùng</th>
                <th className={editing ? undefined : 'mf-num'}>Còn chờ nhận</th>
                {[...inspectionCountFields, ...inspectionResultFields].map(
                  ([field, label]) => (
                    <th key={field} className={editing ? undefined : 'mf-num'}>
                      {label}
                    </th>
                  ),
                )}
                {editing && <th>Đạt đủ</th>}
                {reviewing && <th>Quyết định</th>}
                {screen === 'excess' && !reviewing && <th>Quyết định</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((line) => {
                const result = editing ? resultFor(line) : line
                const dates = editing
                  ? lotDates[line.id]
                  : {
                      manufacturerLotNo: line.manufacturerLotNo ?? '',
                      manufactureDate: line.manufactureDate ?? '',
                      expiryDate: line.expiryDate ?? '',
                    }
                const document = countValue(line, 'documentQty')
                const canFill =
                  editing && inspectionResult([document, document, '0', '0'], 0)
                return (
                  <tr
                    key={line.id}
                    hidden={
                      editing &&
                      onlyUnchecked &&
                      result !== null &&
                      focusedLine !== line.id
                    }
                    className={
                      editing && focusedLine === line.id
                        ? 'receiving-focused-line'
                        : undefined
                    }
                    onFocus={
                      editing ? () => setFocusedLine(line.id) : undefined
                    }
                    onBlur={
                      editing
                        ? (event) => {
                            if (
                              !event.currentTarget.contains(event.relatedTarget)
                            )
                              setFocusedLine(undefined)
                          }
                        : undefined
                    }
                  >
                    <td>
                      {/* Mục 9 (PM 19/11): tạm ẩn cột NSX/HSD; nhập qua nút "Lô / HSD", ghi ngày trong cửa sổ chi tiết. */}
                      <ProductQuickView
                        productId={line.productId}
                        sku={line.sku}
                        partName={line.partName}
                        extraFacts={[
                          ...(editing && line.binLocation
                            ? [['Kệ', line.binLocation] as [string, string]]
                            : []),
                          ...(user?.role === 'OWNER' && line.unitPrice != null
                            ? [['Đơn giá nhập', formatMoney(line.unitPrice)] as [string, string]]
                            : []),
                          ...(dates?.manufacturerLotNo
                            ? [['Số lô NSX', dates.manufacturerLotNo] as [string, string]]
                            : []),
                          ...(dates?.manufactureDate
                            ? [['NSX', formatDate(dates.manufactureDate)] as [string, string]]
                            : []),
                          ...(dates?.expiryDate
                            ? [['HSD', formatDate(dates.expiryDate)] as [string, string]]
                            : []),
                        ]}
                      />
                      {editing && hasInvalidLotDates(line) && (
                        <small className="receiving-field-error" role="alert">
                          Hạn dùng không được trước ngày sản xuất.
                        </small>
                      )}
                      {editing && expiredGoodsMessage(line) && (
                        <small className="receiving-field-error" role="alert">
                          {expiredGoodsMessage(line)}
                        </small>
                      )}
                      {editing && (
                        <button
                          type="button"
                          className="mf-btn mf-btn--sm receiving-lot-button"
                          aria-label={'Nhập lô và hạn sử dụng ' + line.sku}
                          disabled={saving}
                          onClick={() => setLotDialog(line.id)}
                        >
                          {dates?.manufacturerLotNo || dates?.expiryDate
                            ? 'Sửa lô / HSD'
                            : 'Lô / HSD'}
                        </button>
                      )}
                    </td>
                    <td className={editing ? undefined : 'mf-num'}>
                      {line.expectedQty ?? '—'}
                    </td>
                    {inspectionCountFields.map(([field, label]) => (
                      <td key={field} className={editing ? undefined : 'mf-num'}>
                        {editing ? (
                          <input
                            type="number"
                            min={0}
                            max={1_000_000}
                            required
                            aria-label={`${label} ${line.sku}`}
                            value={countValue(line, field)}
                            onChange={(event) => editCounts(line, { [field]: event.target.value })}
                          />
                        ) : (
                          line[field]
                        )}
                      </td>
                    ))}
                    {inspectionResultFields.map(([field]) => (
                      <td key={field} className={editing ? undefined : 'mf-num'}>
                        {result?.[field] ?? '—'}
                      </td>
                    ))}
                    {editing && (
                      <td>
                        <PassAllButton
                          sku={line.sku}
                          disabled={!canFill}
                          pressed={
                            result !== null &&
                            result.documentQty === result.deliveredQty &&
                            result.wrongItemQty === 0 &&
                            result.damagedQty === 0
                          }
                          onToggle={(full) => {
                            editCounts(line, {
                              deliveredQty: full ? document : '',
                              wrongItemQty: '0',
                              damagedQty: '0',
                            })
                          }}
                        />
                      </td>
                    )}
                    {reviewing && (
                      <td>
                        <select
                          name={'decision' + line.id}
                          aria-label={'Quyết định ' + line.sku}
                          required
                          value={excessDecisions[line.id] ?? ''}
                          onChange={(event) =>
                            setExcessDecisions((previous) => ({
                              ...previous,
                              [line.id]: event.target.value,
                            }))
                          }
                        >
                          <option value="">Chọn quyết định</option>
                          <option value="ACCEPTED">Chấp nhận</option>
                          <option value="REJECTED">Từ chối</option>
                        </select>
                        {excessDecisions[line.id] === 'REJECTED' && (
                          <input
                            name={'reason' + line.id}
                            aria-label={'Lý do từ chối ' + line.sku}
                            required
                            maxLength={255}
                            placeholder="Bắt buộc"
                            value={excessReasons[line.id] ?? ''}
                            onChange={(event) =>
                              setExcessReasons((previous) => ({
                                ...previous,
                                [line.id]: event.target.value,
                              }))
                            }
                          />
                        )}
                      </td>
                    )}
                    {screen === 'excess' && !reviewing && (
                      <td>
                        {excessDecisionLabels[line.excessDecision] ?? '—'}
                        {line.excessDecision === 'REJECTED' &&
                        line.excessRejectReason
                          ? ' · Lý do: ' + line.excessRejectReason
                          : null}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
      {editing ? (
        <section className="receiving-panel">
          <div className="receiving-layout-fields">
            <InspectionNoteField
              value={inspectionNote}
              onChange={setInspectionNote}
              required={noteRequired}
              disabled={saving}
            />
          </div>
        </section>
      ) : receipt.inspectionNote && (
        <p><strong>Ghi chú kiểm hàng:</strong> {receipt.inspectionNote}</p>
      )}
      {editing && lotDialogLine && (
        <LotDatesDialog
          key={lotDialogLine.id}
          sku={lotDialogLine.sku}
          partName={lotDialogLine.partName}
          value={lotDates[lotDialogLine.id]}
          onClose={() => setLotDialog(undefined)}
          onSave={(dates) => {
            setLotEdits((previous) => {
              const next = { ...previous }
              if (dates.manufacturerLotNo === (lotDialogLine.manufacturerLotNo ?? '') &&
                  dates.manufactureDate === (lotDialogLine.manufactureDate ?? '') &&
                  dates.expiryDate === (lotDialogLine.expiryDate ?? '')) delete next[lotDialogLine.id]
              else next[lotDialogLine.id] = dates
              return next
            })
            setLotDialog(undefined)
          }}
        />
      )}
      {showRecount && (
        <section className="receiving-panel">
          <h2>Trả về kiểm lại</h2>
          <div className="receiving-layout-fields">
            <label>
              Lý do kiểm lại
              <textarea
                name="reason"
                autoFocus
                required
                disabled={saving}
                maxLength={255}
                rows={2}
              />
            </label>
          </div>
        </section>
      )}
      {error && <p role="alert" className="receiving-inline-error">{error}</p>}
      {(editing || recounting || reviewing || confirming) && (
        <div
          className={`receiving-layout-actions${editing ? ' receiving-staff-footer' : ''}`}
        >
          {inspectionTotals && (
            <>
              <label className="receiving-inline receiving-staff-attestation">
                <input type="checkbox" required /> Tôi đã kiểm đếm thực tế và
                chịu trách nhiệm về kết quả này
              </label>
              <p className="receiving-staff-summary">
                Đã kiểm{' '}
                <b>{inspectionTotals.checked}/{receipt.lines.length}</b>{' '}
                · thiếu <b>{inspectionTotals.short}</b>{' '}
                · thừa <b>{inspectionTotals.excess}</b>{' '}
                · giao sai <b>{inspectionTotals.wrongItem}</b>{' '}
                · hư hỏng <b>{inspectionTotals.damaged}</b>
                . {arrivedAt ? '' : 'Chọn thời điểm hàng đến.'}
              </p>
            </>
          )}
          {recounting &&
            (showRecount ? (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setRecountOpen(false)
                    setError('')
                  }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  value="recount"
                  className="receiving-layout-primary"
                  disabled={saving}
                >
                  {saving ? 'Đang lưu…' : 'Gửi yêu cầu kiểm lại'}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setRecountOpen(true)
                  setError('')
                }}
              >
                Trả về kiểm lại
              </button>
            ))}
          {undecidedExcess > 0 && (
            <p className="receiving-replacement-hint" role="status">
              Còn dòng chưa chọn cách xử lý
            </p>
          )}
          {(editing || reviewing || (confirming && !showRecount)) && (
            <button
              type="submit"
              className="receiving-layout-primary"
              disabled={saving || undecidedExcess > 0}
            >
              {saving
                ? 'Đang lưu…'
                : editing
                  ? 'Gửi kết quả'
                  : reviewing
                    ? 'Lưu quyết định'
                    : 'Xác nhận phiếu nhập'}
            </button>
          )}
        </div>
      )}
      {assignment && (
        <ReceiptActionDialog
          receiptId={receipt.id}
          documentNo={documentCode('PN', receipt.id)}
          mode="assign"
          onClose={closeAssignment}
          onSaved={() => {
            closeAssignment()
            onAssigned()
          }}
        />
      )}
      {confirmOpen && (
        <ConfirmDialog
          title="Xác nhận phiếu nhập?"
          message="Hàng đạt sẽ được ghi nhận vào tồn kho. Phần hàng thừa chờ chủ cửa hàng quyết định."
          onCancel={() => setConfirmOpen(false)}
          onConfirm={async () => {
            if (saving) return
            setSaving(true)
            setError('')
            try {
              await axiosClient.post(
                '/goods-receipt-notes/' + receipt.id + '/confirm',
              )
              navigate(back)
            } catch (error) {
              setError(apiMessage(error))
              setConfirmOpen(false)
            } finally {
              setSaving(false)
            }
          }}
        />
      )}
    </form>
  )
}

export function GoodsReceiptPage() {
  const { id } = useParams()
  return <LiveReceiptPage key={id} id={id} />
}

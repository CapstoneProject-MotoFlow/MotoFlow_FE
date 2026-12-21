import PageBackLink from '../../shared/ui/PageBackLink'
import LocalizedFileInput from '../../shared/ui/LocalizedFileInput'
import WarehouseAssignmentDialog from '../operations/WarehouseAssignmentDialog'
import ExcessDispatchEditor from './ExcessDispatchEditor'
import { uploadAttachment } from '../../shared/api/upload'
import {
  EXCESS_TIP,
  receiptAcceptsResult,
  receiptQuantityLimit,
  staffMayRecordReceipt,
  receiptExcess,
  receiptShortage,
  WRONG_ITEM_TIP,
} from './transferRules'
import { dateTime } from '../inventory/presentation'
import { formatDate } from '../../shared/utils/format'
import { useLiveReloadPause } from '../../shared/live/useLiveReload'
import { useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import axiosClient from '../../shared/api/axiosClient'
import InspectionNoteField from '../receiving/InspectionNoteField'
import {
  useInventoryData,
  useInventoryScope,
  inventoryError,
} from '../inventory/api'
import { InventoryNotice } from '../inventory/components'
import type { Assignment } from '../inventory/countAssignment'
import TransferAction from './TransferAction'
import CardHead, { HeadButton } from './CardHead'
import ReceiptDocumentSummary from './ReceiptDocumentSummary'
import ProductQuickView from '../catalog/components/ProductQuickView'
import PassAllButton from '../receiving/PassAllButton'
import InfoTip from '../../shared/ui/InfoTip'
import FieldError from '../../shared/ui/FieldError'
import { documentCode } from '../../shared/utils/documentCode'
import { states, type Preparation, type Receipt, type Transfer } from './types'
import './transfers.css'

const WORK_FORM = 'tf-work-form'

// Test 23/11 T-05: ô số có sẵn 0, gõ thêm thành '020'; chọn hết khi focus để gõ đè.
const selectAll = (event: { currentTarget: HTMLInputElement }) =>
  event.currentTarget.select()
export default function TransferWorkPage({
  mode = 'prepare',
}: {
  mode?: 'prepare' | 'receipt' | 'extra'
}) {
  const { id, receiptId } = useParams(),
    location = useLocation(),
    navigate = useNavigate(),
    scope = useInventoryScope(),
    [revision, setRevision] = useState(0),
    [success, setSuccess] = useState('')
  const onWorkSaved = (message: string) => {
    setSuccess(message)
    setRevision((n) => n + 1)
  }
  const prep = useInventoryData<Preparation>(
      `/transfer-orders/${id}/preparation`,
      {},
      revision,
      mode === 'prepare',
      { live: true },
    ),
    receipt = useInventoryData<Receipt>(
      `/transfer-orders/${id}/receipts/${receiptId}`,
      {},
      revision,
      mode === 'receipt',
      { live: true },
    ),
    order = useInventoryData<Transfer>(
      `/transfer-orders/${id}`,
      {},
      revision,
      mode !== 'prepare',
      { live: true },
    )
  // Vừa bấm "Hàng đã đến" ở lệnh điều chuyển: mở ngay hộp giao việc kiểm nhận (như phiếu nhập từ nhà cung cấp).
  const assignNow =
    mode === 'receipt' &&
    !!(location.state as { assignNow?: boolean } | null)?.assignNow
  const clearAssignNow = () => {
    if (assignNow)
      navigate(location.pathname + location.search, {
        replace: true,
        state: null,
      })
  }
  const manager = scope.user?.role === 'BRANCH_MANAGER'
  const receiptStoreId =
    receipt.data?.receiptType === 'RETURN_TO_SOURCE'
      ? order.data?.sourceStoreId
      : order.data?.destStoreId
  const managesReceipt =
    manager && !!receiptStoreId && scope.user?.storeId === receiptStoreId
  const taskType = mode === 'prepare' ? 'DISPATCH_PREPARATION' : 'INSPECTION'
  const documentId = Number(mode === 'prepare' ? id : receiptId)
  const assignment = useInventoryData<Assignment>(
    '/warehouse-tasks',
    { taskType, documentId },
    revision,
    (manager &&
      mode === 'prepare' &&
      prep.data?.status === 'AWAITING_DISPATCH') ||
      (mode === 'receipt' &&
        managesReceipt &&
        receiptAcceptsResult(receipt.data?.status)),
    { live: true },
  )
  const assignmentControl = assignment.data?.canAssign ? (
    <AssignmentControl
      key={'a' + revision}
      taskType={taskType}
      documentId={documentId}
      assigneeName={assignment.data.current?.assigneeName}
      autoOpen={assignNow && !assignment.data.current}
      onClose={clearAssignNow}
      onSaved={(name) => {
        clearAssignNow()
        onWorkSaved(
          (mode === 'prepare'
            ? 'Đã giao việc soạn hàng cho '
            : 'Đã giao việc kiểm nhận cho ') +
            name +
            '.',
        )
      }}
    />
  ) : null
  return (
    <main
      className={
        'dashboard-content tf-page' +
        (mode === 'receipt' ? ' tf-page--receipt' : '')
      }
    >
      <PageBackLink to={'/transfer-orders/' + id} />
      <header>
        <div>
          <h1>
            {mode === 'prepare'
              ? 'Ghi số đã soạn'
              : mode === 'extra'
                ? 'Xác nhận hàng gửi dư'
                : 'Kiểm nhận hàng chuyển'}
          </h1>
        </div>
      </header>
      <InventoryNotice
        loading={prep.loading || receipt.loading || order.loading}
        error={prep.error || receipt.error || order.error}
        onRetry={() =>
          [prep, receipt, order].forEach((source) => source.retry())
        }
      />
      {success && (
        <p className="tf-success-notice" role="status">
          {success}
        </p>
      )}
      {mode === 'prepare' && prep.data && (
        <WorkEditor
          key={'p' + revision}
          preparation={prep.data}
          headActions={assignmentControl}
          id={id!}
          mode={mode}
          onSaveStart={() => setSuccess('')}
          onSaved={onWorkSaved}
        />
      )}{' '}
      {mode === 'receipt' && receipt.data && order.data && (
        <WorkEditor
          key={'r' + revision}
          receipt={receipt.data}
          headActions={assignmentControl}
          order={order.data}
          assignment={assignment.data}
          id={id!}
          mode={mode}
          onSaveStart={() => setSuccess('')}
          onSaved={onWorkSaved}
        />
      )}{' '}
      {mode === 'extra' && order.data && (
        <ExcessDispatchEditor
          key={'e' + revision}
          order={order.data}
          onSaved={() => setRevision((n) => n + 1)}
        />
      )}{' '}
    </main>
  )
}
/** Chữ "Đang giao cho" + nút giao/đổi nhân viên, đặt trên dòng tiêu đề thẻ. */
function AssignmentControl({
  taskType,
  documentId,
  assigneeName,
  autoOpen = false,
  onClose,
  onSaved,
}: {
  taskType: 'DISPATCH_PREPARATION' | 'INSPECTION'
  documentId: number
  assigneeName?: string
  autoOpen?: boolean
  onClose: () => void
  onSaved: (name: string) => void
}) {
  const [open, setOpen] = useState(autoOpen)
  return (
    <>
      <span className="tf-head-meta">
        {assigneeName ? (
          <>
            Đang giao cho <strong>{assigneeName}</strong>
          </>
        ) : (
          'Chưa giao nhân viên'
        )}
      </span>
      <HeadButton
        action={{
          key: 'assign',
          label: assigneeName ? 'Đổi nhân viên' : 'Giao nhân viên',
          icon: 'users',
          primary: !assigneeName,
          onClick: () => setOpen(true),
        }}
      />
      {open && (
        <WarehouseAssignmentDialog
          taskType={taskType}
          documentId={documentId}
          title={
            taskType === 'INSPECTION'
              ? 'Giao việc kiểm nhận hàng chuyển'
              : 'Giao việc soạn hàng'
          }
          onClose={() => {
            setOpen(false)
            onClose()
          }}
          onSaved={onSaved}
        />
      )}
    </>
  )
}
type WorkLine =
  | Preparation['lines'][number]
  | Receipt['lines'][number]
  | Transfer['lines'][number]

function buildInitialWorkValues(lines: WorkLine[], mode: string) {
  return Object.fromEntries(
    lines.map((l) => [
      l.productId,
      {
        qty:
          mode === 'extra'
            ? 0
            : 'preparedQty' in l
              ? (l.preparedQty ?? 0)
              : 'passedQty' in l
                ? l.passedQty
                : 0,
        // PM 23/11: phiếu đã gửi hiện đủ số hỏng đã ghi, kể cả phần vượt số xuất.
        damaged:
          'damagedQty' in l
            ? (l.damagedQty ?? 0) +
              ('damagedBeyondQty' in l ? (l.damagedBeyondQty ?? 0) : 0)
            : 0,
        wrong: 'wrongItemQty' in l ? (l.wrongItemQty ?? 0) : 0,
        reason:
          mode === 'prepare' &&
          'plannedQty' in l &&
          ('preparedQty' in l ? (l.preparedQty ?? 0) : 0) >= l.plannedQty
            ? ''
            : 'shortReason' in l
              ? (l.shortReason ?? '')
              : '',
      },
    ]),
  )
}

function WorkEditor({
  preparation,
  receipt,
  order,
  assignment,
  id,
  mode,
  onSaveStart,
  onSaved,
  headActions,
}: {
  headActions?: ReactNode
  preparation?: Preparation
  receipt?: Receipt
  order?: Transfer
  assignment?: Assignment
  id: string
  mode: string
  onSaveStart: () => void
  onSaved: (message: string) => void
}) {
  const scope = useInventoryScope(),
    lines =
      preparation?.lines ??
      receipt?.lines ??
      order!.lines.filter((l) => (l.extraReceivedQty ?? 0) > 0),
    [values, setValues] = useState<
      Record<number, {
        qty: number
        damaged: number
        wrong: number
        reason: string
      }>
    >(() => buildInitialWorkValues(lines, mode)),
    [files, setFiles] = useState<File[]>([]),
    [inspectionNote, setInspectionNote] = useState(receipt?.inspectionNote ?? ''),
    [noteTouched, setNoteTouched] = useState(false),
    [submitAttempted, setSubmitAttempted] = useState(false),
    [reason, setReason] = useState(''),
    [action, setAction] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const serverSnapshot = buildInitialWorkValues(lines, mode)
  const serverNote = receipt?.inspectionNote ?? ''
  const serverKey = JSON.stringify([serverSnapshot, serverNote])
  const [snapshotKey, setSnapshotKey] = useState(serverKey)
  if (snapshotKey !== serverKey) {
    setSnapshotKey(serverKey)
    if (!files.length && !reason && JSON.stringify([values, inspectionNote]) === snapshotKey) {
      setValues(serverSnapshot)
      setInspectionNote(serverNote)
    } else {
      setValues(Object.fromEntries(Object.entries(serverSnapshot).map(([key, value]) => [key, values[Number(key)] ?? value])))
    }
  }
  const dirty =
    files.length > 0 ||
    reason !== '' ||
    inspectionNote !== (receipt?.inspectionNote ?? '') ||
    lines.some((l) => {
      const cur = values[l.productId]
      const srv = serverSnapshot[l.productId]
      return (
        !cur ||
        !srv ||
        cur.qty !== srv.qty ||
        cur.damaged !== srv.damaged ||
        cur.wrong !== srv.wrong ||
        cur.reason !== srv.reason
      )
    })
  useLiveReloadPause(dirty || busy || !!action)
  const lock = useRef(false),
    bm = scope.user?.role === 'BRANCH_MANAGER',
    resultSubmitted =
      mode === 'prepare' &&
      preparation?.preparer?.taskStatus === 'RESULT_SUBMITTED',
    // Đã giao người soạn và chưa có kết quả: tên người soạn đã hiện ở đầu thẻ nên không hiện thêm thông báo xanh.
    preparedByOther =
      !!preparation?.preparer &&
      !resultSubmitted &&
      !preparation.canRecord &&
      preparation.status === 'AWAITING_DISPATCH',
    canRecord =
      mode === 'prepare'
        ? !!preparation?.canRecord
        : mode === 'receipt'
          ? ['STAFF', 'BRANCH_MANAGER'].includes(scope.user?.role ?? '') &&
            receiptAcceptsResult(receipt?.status) &&
            (!bm || assignment?.current?.assigneeId === scope.user?.id) &&
            (scope.user?.role !== 'STAFF' ||
              staffMayRecordReceipt(
                order?.receipts.find((r) => r.id === receipt?.id),
                scope.user?.id,
              ))
          : bm && scope.user?.storeId === order?.sourceStoreId
  // BM của kho nhận duyệt kết quả kiểm nhận (trước đây khối "Duyệt kết quả kiểm nhận" ở cuối trang).
  const approver =
    !!receipt &&
    bm &&
    scope.user?.storeId ===
      (receipt.receiptType === 'RETURN_TO_SOURCE'
        ? order?.sourceStoreId
        : order?.destStoreId) &&
    receipt.status === 'AWAITING_CONFIRMATION'
  const isReturnReceipt = receipt?.receiptType === 'RETURN_TO_SOURCE'
  const orderLines = new Map(order?.lines.map((line) => [line.productId, line]))
  const receiptLimit = (line: WorkLine) =>
    'documentQty' in line && receipt?.status !== 'CONFIRMED'
      ? receiptQuantityLimit(
          orderLines.get(line.productId),
          line.documentQty,
          isReturnReceipt,
        )
      : undefined
  // PM 23/11 (plan bản 2): chỉ đạt + hỏng là hàng của phụ tùng này, khớp BE; giao sai là phụ tùng khác nên không
  // trừ vào thiếu, không cộng vào thừa và không bị giới hạn bởi số trên phiếu.
  const receivedQty = (productId: number) => {
    const { qty, damaged } = values[productId]
    return qty + damaged
  }
  const aboveLimit = (line: WorkLine) => {
    const limit = receiptLimit(line)
    return limit != null && receivedQty(line.productId) > limit
  }
  // Thiếu = Đã xuất − Đạt − Hư hỏng (tối thiểu 0), Thừa = Đạt + Hư hỏng − số trên phiếu.
  type ReceiptLine = Receipt['lines'][number]
  // Test 23/11 T-11: phiếu đã gửi cũng tính đạt + hỏng, không dùng deliveredQty (BE cộng cả giao sai).
  const shortOf = (l: ReceiptLine) =>
    canRecord
      ? Math.max(0, l.documentQty - receivedQty(l.productId))
      : receiptShortage(l)
  // PM 23/11: hỏng vượt số xuất không phải thừa; thừa chỉ là hàng đạt vượt số xuất.
  const excessOf = (l: ReceiptLine) =>
    canRecord
      ? receiptExcess({
          documentQty: l.documentQty,
          passedQty: values[l.productId].qty,
          damagedQty: values[l.productId].damaged,
        })
      : l.excessQty
  const passedAll = (l: ReceiptLine) =>
    values[l.productId].qty === l.documentQty &&
    values[l.productId].wrong === 0 &&
    values[l.productId].damaged === 0
  const receiptTotals = (receipt?.lines ?? []).reduce(
    (total, l) => ({
      document: total.document + l.documentQty,
      passed: total.passed + values[l.productId].qty,
      wrong: total.wrong + values[l.productId].wrong,
      damaged: total.damaged + values[l.productId].damaged,
      short: total.short + shortOf(l),
      excess: total.excess + excessOf(l),
    }),
    { document: 0, passed: 0, wrong: 0, damaged: 0, short: 0, excess: 0 },
  )
  const noteRequired = receipt?.lines.some((line) =>
    receivedQty(line.productId) !== line.documentQty ||
    values[line.productId].wrong > 0 ||
    values[line.productId].damaged > 0,
  ) ?? false
  const valid =
    lines.length > 0 &&
    lines.every((l) => {
      const v = values[l.productId]
      return (
        Number.isInteger(v.qty) &&
        v.qty >= 0 &&
        v.qty <=
          ('sellableQty' in l
            ? Math.min(l.plannedQty, l.sellableQty)
            : 2147483647) &&
        Number.isInteger(v.damaged) &&
        v.damaged >= 0 &&
        v.damaged <= 100000 &&
        Number.isInteger(v.wrong) &&
        v.wrong >= 0 &&
        v.wrong <= 100000 &&
        !aboveLimit(l) &&
        (mode !== 'prepare' ||
          !('plannedQty' in l) ||
          (v.qty < l.plannedQty ? !!v.reason.trim() : !v.reason.trim()))
      )
    })
  // IT-FE09-27: soạn ít hơn kế hoạch mà chưa có lý do thì báo ngay dưới ô, không chỉ khóa nút gửi.
  const missingReason = (l: (typeof lines)[number]) =>
    !!canRecord &&
    mode === 'prepare' &&
    'plannedQty' in l &&
    values[l.productId].qty < l.plannedQty &&
    !values[l.productId].reason.trim()
  async function save() {
    if (lock.current || !valid || !canRecord) return
    setSubmitAttempted(true)
    if (mode === 'receipt' && noteRequired && !inspectionNote.trim()) {
      setError('Nhập ghi chú kiểm hàng trước khi gửi kết quả.')
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    onSaveStart()
    try {
      const evidence = []
      if (mode === 'extra')
        for (const file of files) evidence.push(await uploadAttachment(file))
      const path = '/transfer-orders/' + id
      const payload =
        mode === 'prepare'
          ? {
              lines: preparation!.lines.map((l) => ({
                productId: l.productId,
                preparedQty: values[l.productId].qty,
                shortReason: values[l.productId].reason,
                expected: { preparedQty: l.preparedQty, shortReason: l.shortReason },
              })),
            }
          : mode === 'receipt'
            ? {
                inspectionNote: inspectionNote.trim() || null,
                lines: lines.map((l) => ({
                  productId: l.productId,
                  passedQty: values[l.productId].qty,
                  damagedQty: values[l.productId].damaged,
                  wrongItemQty: values[l.productId].wrong,
                  // PM 25/11 (review R-04): không điền HSD cho hàng thừa; Owner duyệt thì kho gửi trừ lô nhập trước.
                  expiryDate: null,
                })),
              }
            : {
                lines: lines.map((l) => ({
                  productId: l.productId,
                  extraQty: values[l.productId].qty,
                })),
                reason,
                evidence,
              }
      if (mode === 'extra')
        await axiosClient.post(path + '/extra-dispatch', payload)
      else
        await axiosClient.put(
          path +
            (mode === 'prepare'
              ? '/prepared-lines'
              : '/receipts/' + receipt!.id + '/result'),
          payload,
        )
      onSaved(
        mode === 'prepare'
          ? resultSubmitted
            ? 'Đã cập nhật kết quả soạn hàng.'
            : 'Đã gửi kết quả soạn hàng.'
          : mode === 'receipt'
            ? 'Đã gửi kết quả kiểm nhận.'
            : 'Đã xác nhận xuất thêm.',
      )
    } catch (e) {
      setError(inventoryError(e))
    } finally {
      setBusy(false)
      lock.current = false
    }
  }
  return (
    <>
      <section className={mode === 'receipt' ? 'tf-work-card tf-work-card--receipt' : 'tf-work-card'}>
        <CardHead
          title={
            receipt
              ? 'Phiếu nhận ' + documentCode('PN', receipt.id)
              : 'Kết quả thực tế'
          }
          status={
            receipt ? (states[receipt.status] ?? receipt.status) : undefined
          }
        >
          {headActions}
          {approver && (
            <HeadButton
              action={{
                key: 'recount',
                label: 'Yêu cầu kiểm lại',
                icon: 'clipboard',
                onClick: () => setAction('recount'),
              }}
            />
          )}
          {approver && (
            <HeadButton
              action={{
                key: 'confirm',
                label: 'Xác nhận nhận hàng',
                disabled: receipt?.lines.some(aboveLimit),
                icon: 'check',
                primary: true,
                onClick: () => setAction('confirm'),
              }}
            />
          )}
          {canRecord && (
            <HeadButton
              action={{
                key: 'submit',
                label: resultSubmitted ? 'Cập nhật kết quả' : 'Gửi kết quả',
                icon: 'check',
                primary: true,
                form: WORK_FORM,
                disabled: busy || !valid,
              }}
            />
          )}
        </CardHead>
        {receipt?.status === 'AWAITING_RECOUNT' && receipt.recountReason && (
          <p className="tf-blocker-banner" role="alert">
            <strong>Yêu cầu kiểm lại:</strong> {receipt.recountReason}
          </p>
        )}
        {bm && receipt?.submittedAt && receipt.recordedBy === scope.user?.id && (
          <p className="tf-info-banner" role="status">
            Bạn tự kiểm nhận; Chủ cửa hàng sẽ được báo để xác nhận kết quả.
          </p>
        )}
        {preparation && !preparedByOther && (
          <div className="tf-preparation-notice" role="status">
            {resultSubmitted ? (
              <>
                <strong>
                  Đã gửi kết quả soạn hàng, đang chờ quản lý kho nguồn xác nhận
                  xuất.
                </strong>
                <p>
                  Bạn vẫn có thể chỉnh sửa số đã soạn trước khi quản lý kho nguồn
                  xác nhận xuất.
                </p>
              </>
            ) : preparation.canRecord ? (
              <>
                <strong>Bạn có thể ghi kết quả soạn hàng.</strong>
                <p>
                  Nếu số soạn ít hơn kế hoạch, hãy nhập lý do thiếu trước khi
                  gửi.
                </p>
              </>
            ) : preparation.status !== 'AWAITING_DISPATCH' ? (
              <>
                <strong>Phiếu đã qua bước soạn hàng.</strong>
                <p>Kết quả hiện chỉ để xem.</p>
              </>
            ) : (
              <>
                <strong>Chưa giao người soạn hàng.</strong>
                <p>
                  Quản lý kho nguồn cần giao việc trước khi người thực hiện nhập
                  kết quả.
                </p>
              </>
            )}
          </div>
        )}
        {preparation?.canRecord && !valid && (
          <p className="tf-validation-hint">
            Số đã soạn phải là số nguyên, từ 0 đến mức thấp hơn giữa kế hoạch và
            tồn kho. Nếu soạn ít hơn kế hoạch, hãy nhập lý do.
          </p>
        )}
        {receipt && !receiptAcceptsResult(receipt.status) && (
          <div className="tf-preparation-notice" role="status">
            {receipt.status === 'AWAITING_CONFIRMATION' ? (
              <>
                <strong>
                  {bm
                    ? 'Kết quả kiểm nhận đang chờ bạn duyệt.'
                    : 'Kết quả đã gửi, đang chờ quản lý kho nhận xác nhận.'}
                </strong>
                <p>
                  {bm
                    ? 'Kiểm tra số đạt, số hỏng rồi chọn Xác nhận nhận hàng ở đầu thẻ. Nếu số liệu chưa đúng, chọn Yêu cầu kiểm lại để nhân viên cập nhật.'
                    : 'Bạn không cần gửi lại. Nếu cần sửa, quản lý kho nhận phải chọn Yêu cầu kiểm lại trước.'}
                </p>
              </>
            ) : (
              <strong>Phiếu nhận đã xác nhận; kết quả chỉ để xem.</strong>
            )}
          </div>
        )}
        {mode === 'extra' && (
          <div className="tf-note">
            <p>
              Nhập số thực tế xác nhận xuất thêm; số này không lấy từ số đã
              soạn.
            </p>
            <LocalizedFileInput
              multiple
              accept="image/jpeg,image/png,image/webp,application/pdf"
              disabled={busy || !canRecord}
              onChange={(e) => {
                const next = Array.from(e.target.files ?? [])
                if (next.length > 10) {
                  setError('Tối đa 10 chứng từ.')
                  e.target.value = ''
                  return
                }
                setFiles(next)
              }}
            />
          </div>
        )}
        {receipt && <ReceiptDocumentSummary receipt={receipt} />}
        {receipt && (
          <p className={mode === 'receipt' ? 'tf-note tf-receipt-timing' : 'tf-note'}>
            Đến: {dateTime(receipt.arrivedAt)}
            {!canRecord && (
              <span>
                {' '}
                · Thực nhận:{' '}
                {receipt.lines.reduce(
                  (n, l) => n + l.deliveredQty + (l.damagedBeyondQty ?? 0),
                  0,
                )}{' '}
                · Hàng
                thừa: {receipt.lines.reduce((n, l) => n + l.excessQty, 0)}
              </span>
            )}
            {receipt.submittedAt && (
              <>
                {' '}
                · Gửi kết quả: {dateTime(receipt.submittedAt)}
                {/* R-08: BE thêm recordedByName; khi chưa có thì giữ mã người ghi như trước. */}
                {(receipt.recordedByName || receipt.recordedBy != null) &&
                  ' · Người ghi: ' +
                    (receipt.recordedByName ?? '#' + receipt.recordedBy)}
              </>
            )}
            {receipt.confirmedAt && (
              <>
                {' '}
                · Xác nhận: {dateTime(receipt.confirmedAt)} · Người xác nhận:{' '}
                {receipt.confirmedByName ?? '#' + receipt.confirmedBy}
              </>
            )}
          </p>
        )}
        <InventoryNotice error={error} />
        {receipt?.inspectionNote && !canRecord && (
          <p className="tf-note"><strong>Ghi chú kiểm hàng:</strong> {receipt.inspectionNote}</p>
        )}
        <form
          id={WORK_FORM}
          className="tf-form"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div
            className={
              mode === 'receipt'
                ? 'tf-table tf-work-table tf-work-table--receipt' +
                  (!canRecord ? ' tf-work-table--readonly' : '')
                : 'tf-table tf-work-table'
            }
          >
            <table>
                <thead>
                  <tr>
                    <th>Phụ tùng</th>
                    <th>
                      {mode === 'receipt'
                        ? isReturnReceipt
                          ? 'Theo phiếu'
                          : 'Đã xuất'
                        : 'Kế hoạch'}
                    </th>
                    <th>
                      {mode === 'receipt'
                        ? 'Đạt'
                        : mode === 'extra'
                          ? 'Xuất thêm'
                          : 'Đã soạn'}
                    </th>
                    <th>
                      {mode === 'receipt' ? (
                        <>
                          Giao sai <InfoTip text={WRONG_ITEM_TIP} />
                        </>
                      ) : (
                        'Lý do thiếu'
                      )}
                    </th>
                    {mode === 'receipt' && (
                      <>
                        <th>Hư hỏng</th>
                        <th>Thiếu</th>
                        <th>
                          Thừa <InfoTip text={EXCESS_TIP} />
                        </th>
                        {canRecord && <th>Đạt đủ</th>}
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.productId}>
                      <td>
                        <ProductQuickView
                          productId={l.productId}
                          sku={l.sku}
                          partName={l.partName}
                          extraFacts={
                            preparation && 'storageArea' in l
                              ? (l.pickFirst ?? []).map(
                                  (lot) =>
                                    [
                                      'Lô gợi ý lấy',
                                      `${lot.manufacturerLotNo ?? lot.lotId} · Lấy ${lot.takeQty} · Hạn ${lot.expiryDate ? formatDate(lot.expiryDate) : 'Không có'}`,
                                    ] as [string, string],
                                )
                              : undefined
                          }
                        />
                        {preparation && 'storageArea' in l && (
                          <small>
                            {l.storageArea} / {l.binLocation} · Tồn kho{' '}
                            {l.sellableQty}
                            {l.sellableQty < l.plannedQty && (
                              <small className="tf-validation-hint">
                                Kho nguồn thiếu {l.plannedQty - l.sellableQty}{' '}
                                so với kế hoạch.
                              </small>
                            )}
                          </small>
                        )}
                      </td>
                      <td>
                        {'documentQty' in l ? (
                          l.documentQty
                        ) : 'plannedQty' in l ? (
                          l.plannedQty
                        ) : (
                          0
                        )}
                      </td>
                      <td>
                        <input
                          aria-label={'Số lượng ' + l.sku}
                          onFocus={selectAll}
                          disabled={busy || !canRecord}
                          required
                          type="number"
                          min={0}
                          max={
                            receiptLimit(l) ??
                              ('sellableQty' in l
                                ? Math.min(l.plannedQty, l.sellableQty)
                                : 2147483647)
                          }
                          aria-invalid={
                            aboveLimit(l) ||
                            ('sellableQty' in l &&
                              values[l.productId].qty > l.sellableQty)
                          }
                          value={values[l.productId].qty}
                          onChange={(e) => {
                            const qty = Number(e.target.value)
                            setValues({
                              ...values,
                              [l.productId]: {
                                ...values[l.productId],
                                qty,
                                reason:
                                  mode === 'prepare' &&
                                  'plannedQty' in l &&
                                  qty >= l.plannedQty
                                    ? ''
                                    : values[l.productId].reason,
                              },
                            })
                          }}
                        />
                      </td>
                      <td>
                        {mode === 'receipt' ? (
                          <input
                            aria-label={'Giao sai ' + l.sku}
                            onFocus={selectAll}
                            disabled={busy || !canRecord}
                            type="number"
                            required
                            min={0}
                            max={100000}
                            value={values[l.productId].wrong}
                            onChange={(e) =>
                              setValues({
                                ...values,
                                [l.productId]: {
                                  ...values[l.productId],
                                  wrong: Number(e.target.value),
                                },
                              })
                            }
                          />
                        ) : (
                          <>
                          <input
                            aria-label={'Lý do ' + l.sku}
                            maxLength={255}
                            required={missingReason(l)}
                            aria-invalid={missingReason(l)}
                            value={values[l.productId].reason}
                            disabled={
                              busy ||
                              !canRecord ||
                              (mode === 'prepare' &&
                                'plannedQty' in l &&
                                values[l.productId].qty >= l.plannedQty)
                            }
                            placeholder={
                              mode === 'prepare' &&
                              'plannedQty' in l &&
                              values[l.productId].qty >= l.plannedQty
                                ? 'Chỉ cần nhập khi số đã soạn còn thiếu'
                                : undefined
                            }
                            onChange={(e) =>
                              setValues({
                                ...values,
                                [l.productId]: {
                                  ...values[l.productId],
                                  reason: e.target.value,
                                },
                              })
                            }
                          />
                          <FieldError
                            message={
                              missingReason(l)
                                ? 'Nhập lý do thiếu khi số đã soạn ít hơn kế hoạch.'
                                : undefined
                            }
                          />
                          </>
                        )}
                      </td>
                      {mode === 'receipt' && (
                        <td>
                          <input
                            aria-label={'Hư hỏng ' + l.sku}
                            onFocus={selectAll}
                            disabled={busy || !canRecord}
                            type="number"
                            required
                            min={0}
                            max={100000}
                            value={values[l.productId].damaged}
                            onChange={(e) =>
                              setValues({
                                ...values,
                                [l.productId]: {
                                  ...values[l.productId],
                                  damaged: Number(e.target.value),
                                },
                              })
                            }
                          />
                          {aboveLimit(l) && (
                            <small className="tf-validation-hint">
                              Tổng đạt và hỏng không được vượt {receiptLimit(l)}.
                              {!isReturnReceipt &&
                                ' Kiểm tra số đã chọn “Nhận sau” và số kho gửi đã xác nhận xuất bù.'}
                            </small>
                          )}
                        </td>
                      )}
                      {mode === 'receipt' && 'documentQty' in l && (
                        <>
                          <td>{shortOf(l)}</td>
                          <td>
                            {excessOf(l)}
                          </td>
                          {canRecord && (
                            <td>
                              <PassAllButton
                                sku={l.sku}
                                pressed={passedAll(l)}
                                disabled={
                                  busy || !canRecord ||
                                  (receiptLimit(l) ?? l.documentQty) < l.documentQty
                                }
                                onToggle={(full) =>
                                  setValues({
                                    ...values,
                                    [l.productId]: {
                                      ...values[l.productId],
                                      qty: full ? l.documentQty : 0,
                                      wrong: 0,
                                      damaged: 0,
                                    },
                                  })
                                }
                              />
                            </td>
                          )}
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
                {mode === 'receipt' && receipt && (
                  <tfoot>
                    <tr>
                      <th scope="row">Tổng</th>
                      <td>{receiptTotals.document}</td>
                      <td>{receiptTotals.passed}</td>
                      <td>{receiptTotals.wrong}</td>
                      <td>{receiptTotals.damaged}</td>
                      <td>{receiptTotals.short}</td>
                      <td>{receiptTotals.excess}</td>
                      {canRecord && <td />}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            {receipt && canRecord && (
              <div className={mode === 'receipt' ? 'tf-note tf-inspection-note' : 'tf-note'}>
                <InspectionNoteField
                  value={inspectionNote}
                  onChange={(value) => {
                    setNoteTouched(true)
                    setInspectionNote(value)
                  }}
                  required={noteRequired}
                  disabled={busy}
                  showError={submitAttempted || noteTouched}
                />
              </div>
            )}
            {mode === 'extra' && (
              <label className="tf-note">
                Lý do (bắt buộc nếu xác nhận 0)
                <textarea
                  disabled={busy || !canRecord}
                  required={lines.some((l) => values[l.productId].qty === 0)}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            )}
        </form>
      </section>
      {action && (
        <TransferAction
          title={
            action === 'confirm' ? 'Xác nhận nhận hàng' : 'Yêu cầu kiểm lại'
          }
          path={`/transfer-orders/${id}/receipts/${receipt!.id}/${action}`}
          payload={() => (action === 'recount' ? { reason } : undefined)}
          disabled={action === 'confirm' && receipt?.lines.some(aboveLimit)}
          onClose={() => setAction('')}
          onSaved={() => {
            setAction('')
            onSaved(
              action === 'confirm'
                ? 'Đã xác nhận nhận hàng.'
                : 'Đã gửi yêu cầu kiểm lại.',
            )
          }}
        >
          {action === 'confirm' && receipt?.inspectionNote && (
            <p><strong>Ghi chú kiểm hàng:</strong> {receipt.inspectionNote}</p>
          )}
          {action === 'recount' ? (
            <label>
              Lý do
              <textarea
                required
                maxLength={255}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          ) : (
            <p>
              Xác nhận kết quả kiểm nhận và nhập kho theo các lô của phiếu
              chuyển?
            </p>
          )}
        </TransferAction>
      )}
    </>
  )
}

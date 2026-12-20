import PageBackLink from '../../shared/ui/PageBackLink'
import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useInventoryData, useInventoryScope, inventoryError } from './api'
import { InventoryHeader, InventoryPanel, InventoryNotice } from './components'
import {
  countFromDto,
  canCancelCount,
  differenceReasonLabel,
  needsDifferenceReason,
  type CountDto,
} from './countApi'
import type { Assignment } from './countAssignment'
import {
  stockCountStatusLabels as countStateNames,
  stockCountTypeLabels as countTypeNames,
} from '../../shared/labels/status'
import { date, dateTime, money, today } from './presentation'
import WarehouseAssignmentDialog from '../operations/WarehouseAssignmentDialog'
import FormDialog from '../../shared/ui/FormDialog'
import Hint from '../../shared/ui/Hint'
import axiosClient from '../../shared/api/axiosClient'
import { refreshNotifications } from '../notifications/notificationService'
import { documentCode } from '../../shared/utils/documentCode'
import ProductQuickView from '../catalog/components/ProductQuickView'
import type { OpeningCostsResponse } from './openingBalanceApi'
import CountLineTags from './CountLineTags'
import './stock-count.css'
export default function CountLiveDetail() {
  const { id } = useParams(),
    scope = useInventoryScope(),
    [revision, setRevision] = useState(0),
    [action, setAction] = useState(''),
    [reason, setReason] = useState(''),
    [selected, setSelected] = useState<number[]>([]),
    [reasons, setReasons] = useState<Record<number, string>>({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    lock = useRef(false)
  const r = useInventoryData<CountDto>(
      '/stock-counts/' + id,
      {},
      revision,
      !!id,
      { live: true },
    ),
    d = r.data,
    c = d ? countFromDto(d) : undefined,
    manager =
      scope.user?.role === 'BRANCH_MANAGER' &&
      scope.user.storeId === d?.storeId,
    staff = scope.user?.role === 'STAFF',
    assignment = useInventoryData<
      Assignment & {
        current: {
          assigneeId: number
          assigneeName: string
          status: string
          resultSubmittedAt: string | null
        } | null
      }
    >(
      '/warehouse-tasks',
      { taskType: 'COUNTING', documentId: id },
      revision,
      manager && !!d,
      { live: true },
    ),
    submitted = d?.resultSubmitted ?? (assignment.data?.current?.status === 'RESULT_SUBMITTED'),
    open = d && ['DRAFT', 'COUNTING'].includes(d.status),
    own = staff || assignment.data?.current?.assigneeId === scope.user?.id
  const openingCosts = useInventoryData<OpeningCostsResponse>(
    '/stock-counts/' + id + '/opening-costs',
    {},
    revision,
    !!d && scope.owner && d.countType === 'OPENING',
  )
  const navigate = useNavigate()
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')
  // BE chốt số sổ sách khi bắt đầu đếm; trước đó số sổ sách của dòng chỉ là 0 mặc định.
  const needsStart = !!d && (d.status === 'DRAFT' || d.awaitingBookQuantities)
  /** Mục 6 (PM 19/11): bấm "Bắt đầu đếm" là bắt đầu luôn rồi mở màn ghi số, không phải bấm lần 2. */
  async function startCounting() {
    if (lock.current || !d) return
    lock.current = true
    setStarting(true)
    setStartError('')
    try {
      await axiosClient.post(`/stock-counts/${d.id}/start`)
      refreshNotifications()
      navigate(`/stock-counts/${d.id}/record`)
    } catch (e) {
      setStartError(inventoryError(e))
      setRevision((n) => n + 1)
    } finally {
      lock.current = false
      setStarting(false)
    }
  }
  function choose(value: string) {
    setAction(value)
    setSelected([])
    setReason('')
    setReasons(
      Object.fromEntries((d?.lines ?? []).map((l) => [l.id, l.reason ?? ''])),
    )
    setError('')
  }
  // BE skips difference reasons for OPENING counts (BR-86).
  const opening = d?.countType === 'OPENING'
  async function save() {
    if (lock.current || !d) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const body =
        action === 'recount'
          ? { lineIds: selected, reason: reason.trim() }
          : action === 'confirm'
            ? {
                removedLineIds: selected,
                reasons: d.lines
                  .filter((l) => needsDifferenceReason(l, opening))
                  .map((l) => ({
                    lineId: l.id,
                    reason: reasons[l.id]?.trim(),
                  })),
              }
            : action === 'cancel'
              ? { reason: reason.trim() }
              : { decisionReason: reason.trim() || undefined }
      await axiosClient.post(`/stock-counts/${d.id}/${action}`, body)
      setAction('')
      setRevision((n) => n + 1)
      refreshNotifications()
    } catch (e) {
      setError(inventoryError(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const valid =
    action === 'recount'
      ? selected.length > 0 && !!reason.trim()
      : action === 'cancel'
        ? !!reason.trim()
        : action === 'confirm'
          ? d &&
            selected.length < d.lines.length &&
            (!d.confirmedAt || selected.length === 0) &&
            d.lines.every(
              (l) => l.countedQty != null || selected.includes(l.id),
            ) &&
            d.lines.every(
              (l) => !needsDifferenceReason(l, opening) || !!reasons[l.id]?.trim(),
            )
          : true
  // Lý do ngắn bên cạnh nút Xác nhận khi xác minh chưa đủ điều kiện (theo đúng thứ tự kiểm tra của valid).
  const confirmBlocked =
    action === 'confirm' && d && !valid
      ? d.lines.some((l) => l.countedQty == null && !selected.includes(l.id))
        ? 'Đếm hoặc bỏ chọn các dòng chưa đếm để xác nhận.'
        : selected.length >= d.lines.length
          ? 'Không thể bỏ hết mọi dòng của phiếu.'
          : d.confirmedAt && selected.length > 0
            ? 'Phiếu đếm lại phải đếm đủ các dòng, không được bỏ dòng chưa đếm.'
            : d.lines.some(
                  (l) => needsDifferenceReason(l, opening) && !reasons[l.id]?.trim(),
                )
              ? 'Nhập lý do cho mọi dòng chênh lệch để xác nhận.'
              : ''
      : ''
  const openingReady = d?.countType !== 'OPENING' || openingCosts.data?.complete === true
  return (
    <main className="inventory-workspace count-workspace">
      <PageBackLink to="/stock-counts" />
      <InventoryHeader
        title={c ? 'Phiếu kiểm kê ' + c.code : 'Phiếu kiểm kê'}
      />
      <InventoryNotice loading={r.loading} error={r.error} />
      {d && c && (
        <>
          <InventoryPanel
            title={d.storeName + ' · ' + countStateNames[d.status]}
          >
            <dl className="stock-facts">
              <div>
                <dt>Loại / Phạm vi</dt>
                <dd>
                  {countTypeNames[d.countType]} · {c.scopeLabel}
                </dd>
              </div>
              <div>
                <dt>Ngày kiểm</dt>
                <dd>{date(d.countDate)}</dd>
              </div>
              <div>
                <dt>Người tạo</dt>
                <dd>
                  {d.createdByName} · {dateTime(d.createdAt)}
                </dd>
              </div>
              {manager && (
                <div>
                  <dt>Người đếm</dt>
                  <dd>
                    {assignment.data?.current?.assigneeName ??
                      (d.status === 'COMPLETED' ? '—' : 'Chưa giao')}
                  </dd>
                </div>
              )}
            </dl>
            {d.request && (
              <p className="stock-notice">
                Yêu cầu {documentCode('YCKK', d.request.id)} ·{' '}
                {d.request.reason}
              </p>
            )}
            {c.recountReason &&
              d.status !== 'COMPLETED' &&
              d.status !== 'CANCELLED' && (
              <p className="count-unavailable">
                Yêu cầu đếm lại: {c.recountReason}
              </p>
            )}
            {d.cancellationReason && (
              <p className="count-unavailable">
                Lý do hủy: {d.cancellationReason}
              </p>
            )}
            {d.decisionReason && (
              <p className="stock-notice">Ghi chú duyệt: {d.decisionReason}</p>
            )}
            <InventoryNotice
              loading={assignment.loading}
              error={assignment.error}
            />
            <div className="count-buttons stock-filters">
              {manager && open && assignment.data?.canAssign && (
                <button
                  className="count-primary"
                  onClick={() => choose('assign')}
                >
                  Giao / đổi người đếm
                </button>
              )}
              {open &&
                own &&
                !submitted &&
                (needsStart ? (
                  <button
                    type="button"
                    className="count-primary"
                    disabled={starting || d.countDate > today()}
                    title={
                      d.countDate > today() ? 'Chưa tới ngày kiểm kê' : undefined
                    }
                    onClick={() => void startCounting()}
                  >
                    {starting ? 'Đang bắt đầu…' : 'Bắt đầu đếm'}
                  </button>
                ) : (
                  <Link
                    className="count-primary"
                    to={`/stock-counts/${id}/record`}
                  >
                    Ghi số đếm
                  </Link>
                ))}
              {manager && d.status === 'COUNTING' && submitted && (
                <>
                  {/* Mục 15 (PM 19/11, giữ K1): BM tự đếm vẫn được tự xác minh; BE báo cho chủ cửa hàng,
                      còn chênh lệch thì chủ cửa hàng duyệt. Trước đây nút bị ẩn nên phiếu kẹt. */}
                  <button
                    className="count-primary"
                    disabled={d.countDate > today()}
                    onClick={() => choose('confirm')}
                  >
                    Xác minh kết quả
                  </button>
                  <button onClick={() => choose('recount')}>
                    Yêu cầu đếm lại
                  </button>
                </>
              )}
              {manager && canCancelCount(d) && (
                <button onClick={() => choose('cancel')}>Hủy phiếu</button>
              )}
              {scope.owner && d.status === 'AWAITING_APPROVAL' && (
                <>
                  <button
                    className="count-primary"
                    disabled={!openingReady}
                    onClick={() => choose('approve')}
                  >
                    {d.countType === 'OPENING' ? 'Duyệt tồn đầu kỳ' : 'Duyệt chênh lệch'}
                  </button>
                  <button onClick={() => choose('recount')}>
                    Trả về đếm lại
                  </button>
                </>
              )}
            </div>
            <InventoryNotice error={startError} />
            {submitted && (
              <p className="stock-notice">
                {manager && own
                  ? 'Bạn đã gửi kết quả đếm. Khi bạn tự xác minh, chủ cửa hàng sẽ được thông báo; nếu có chênh lệch, chủ cửa hàng duyệt.'
                  : 'Người đếm đã gửi kết quả, đang chờ xác minh.'}
              </p>
            )}
          </InventoryPanel>
          {scope.owner && d.countType === 'OPENING' && d.status === 'AWAITING_APPROVAL' && (
            <OpeningCostsPanel
              key={openingCosts.data?.stockCountId ?? id}
              data={openingCosts.data}
              loading={openingCosts.loading}
              error={openingCosts.error}
              onRetry={openingCosts.reload}
              onSaved={() => setRevision((n) => n + 1)}
            />
          )}
          <InventoryPanel title="Kết quả kiểm kê">
            <div className="stock-table-scroll">
              <table className="stock-table count-result-table">
                <thead>
                  <tr>
                    <th>Phụ tùng / Lô</th>
                    <th>Vị trí (khu – kệ)</th>
                    {!staff && <th className="mf-num">Sổ sách</th>}
                    <th className="mf-num">Số đếm</th>
                    <th className="mf-num">Hư hỏng</th>
                    {!staff && <th className="mf-num">Chênh lệch</th>}
                    {!staff && <th>Lý do</th>}
                    {scope.owner && <th className="mf-num">Giá trị chênh lệch</th>}
                  </tr>
                </thead>
                <tbody>
                  {d.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="count-cell-name">
                        <ProductQuickView
                          productId={l.productId}
                          sku={l.sku}
                          partName={l.partName}
                          blindCount={staff}
                          extraFacts={
                            l.lotId != null
                              ? [
                                  ['Lô', documentCode('L', l.lotId)],
                                  ['Hạn sử dụng', l.expiryDate ? date(l.expiryDate) : 'Không có'],
                                ]
                              : undefined
                          }
                        />
                        {l.lotId != null && (
                          <small className="count-line-lot-code">
                            Lô {documentCode('L', l.lotId)}
                          </small>
                        )}
                        <CountLineTags line={l} blind={staff} />
                      </td>
                      <td data-label="Vị trí (khu – kệ)">{l.binLocation ?? l.storageArea ?? '—'}</td>
                      {!staff && (
                        <td className="mf-num" data-label="Sổ sách">
                          {/* Mục 6: chưa bắt đầu đếm thì BE chưa chốt sổ sách (đang là 0 mặc định). */}
                          {d.status === 'DRAFT' ? 'Chưa chốt' : (l.bookQty ?? '—')}
                        </td>
                      )}
                      <td className="mf-num" data-label="Số đếm">{l.countedQty ?? 'Chưa đếm'}</td>
                      <td className="mf-num" data-label="Hư hỏng">{l.damagedQty ?? 0}</td>
                      {!staff && (
                        <td className="mf-num" data-label="Chênh lệch">
                          {d.status === 'DRAFT' ? '—' : (l.difference ?? '—')}
                        </td>
                      )}
                        {!staff && (
                          <td data-label="Lý do">
                            {l.reason ? (
                              <span className="count-reason-badge">{l.reason}</span>
                            ) : '—'}
                          </td>
                        )}
                      {scope.owner && (
                        <td className="mf-num" data-label="Giá trị chênh lệch">
                          {l.differenceValue == null
                            ? '—'
                            : money.format(l.differenceValue)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!d.lines.length && (
              <p className="stock-empty">Phiếu chưa có dòng kiểm kê.</p>
            )}
          </InventoryPanel>
          {action === 'assign' && (
            <WarehouseAssignmentDialog
              taskType="COUNTING"
              documentId={d.id}
              onClose={() => setAction('')}
              onSaved={() => setRevision((n) => n + 1)}
            />
          )}
          {action && action !== 'assign' && (
            <FormDialog
              title={
                {
                  confirm: 'Xác minh kết quả',
                  recount: 'Yêu cầu đếm lại',
                  cancel: 'Hủy phiếu kiểm kê',
                  approve: d.countType === 'OPENING' ? 'Duyệt tồn đầu kỳ' : 'Duyệt chênh lệch',
                }[action] ?? ''
              }
              formId="count-live-action"
              submitLabel="Xác nhận"
              busy={busy}
              submitDisabled={!valid}
              footerExtra={
                confirmBlocked ? (
                  <small className="count-submit-reason">{confirmBlocked}</small>
                ) : undefined
              }
              onClose={() => setAction('')}
            >
              <form
                id="count-live-action"
                className="count-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  void save()
                }}
              >
                <InventoryNotice error={error} />
                {action === 'confirm' && (
                  <Hint>
                    {opening
                      ? 'Đối chiếu số đếm thực tế và số lượng hư hỏng trong bảng Kết quả kiểm kê, rồi bấm Xác nhận. Phiếu đầu kỳ không cần nhập lý do chênh lệch.'
                      : 'Mỗi dòng chênh lệch số lượng hoặc thay đổi hàng hỏng cần ghi lý do.'}
                  </Hint>
                )}
                <fieldset disabled={busy}>
                  {action === 'confirm' &&
                    d.lines
                      .filter((l) => l.countedQty == null || needsDifferenceReason(l, opening))
                      .map((l) => (
                        <div key={l.id}>
                          {l.sku} · {l.partName}
                          {l.countedQty == null ? (
                            <label>
                              <input
                                type="checkbox"
                                checked={selected.includes(l.id)}
                                onChange={(e) =>
                                  setSelected((v) =>
                                    e.target.checked
                                      ? [...v, l.id]
                                      : v.filter((i) => i !== l.id),
                                  )
                                }
                              />
                              Bỏ dòng chưa đếm (không ghi số 0)
                            </label>
                          ) : (
                            <label>
                              <span>
                                {differenceReasonLabel(l)}{' '}
                                <span className="required">*</span>
                              </span>
                              <textarea
                                required
                                maxLength={255}
                                value={reasons[l.id] ?? ''}
                                onChange={(e) =>
                                  setReasons((v) => ({
                                    ...v,
                                    [l.id]: e.target.value,
                                  }))
                                }
                              />
                            </label>
                          )}
                        </div>
                      ))}
                  {action === 'recount' &&
                    d.lines.map((l) => (
                      <label key={l.id} className="count-recount-option">
                        <input
                          type="checkbox"
                          checked={selected.includes(l.id)}
                          onChange={(e) =>
                            setSelected((v) =>
                              e.target.checked
                                ? [...v, l.id]
                                : v.filter((i) => i !== l.id),
                            )
                          }
                        />
                        {l.sku} · Lô {l.lotId ?? 'không lô'}
                      </label>
                    ))}
                  {action !== 'confirm' && (
                    <label>
                      {action === 'approve' ? 'Ghi chú duyệt' : 'Lý do'}
                      <textarea
                        required={action !== 'approve'}
                        maxLength={255}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                    </label>
                  )}
                  {action === 'approve' && (
                    <p>
                      Chênh lệch được ghi vào tồn kho theo từng lô sau khi
                      duyệt.
                    </p>
                  )}
                </fieldset>
              </form>
            </FormDialog>
          )}
        </>
      )}
    </main>
  )
}

function OpeningCostsPanel({
  data,
  loading,
  error,
  onRetry,
  onSaved,
}: {
  data?: OpeningCostsResponse
  loading: boolean
  error?: string
  onRetry: () => void
  onSaved: () => void
}) {
  const [edits, setEdits] = useState<Record<number, string>>({})
  const costs = Object.fromEntries((data?.parts ?? []).map((part) => [
    part.productId,
    edits[part.productId] ?? (part.initialUnitCost == null ? '' : String(part.initialUnitCost)),
  ]))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [saveError, setSaveError] = useState('')
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!data || busy) return
    setBusy(true)
    setSaveError('')
    setMessage('')
    try {
      await axiosClient.put(`/stock-counts/${data.stockCountId}/opening-costs`, {
        costs: data.parts
          .filter((part) => costs[part.productId] !== '')
          .map((part) => ({
            productId: part.productId,
            initialUnitCost: Number(costs[part.productId]),
          })),
      })
      setMessage('Đã lưu giá vốn ban đầu.')
      setEdits({})
      onSaved()
    } catch (failure) {
      setSaveError(inventoryError(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <InventoryPanel title="Giá vốn ban đầu cho tồn đầu kỳ">
      <InventoryNotice loading={loading} error={error} onRetry={onRetry} />
      {data && (
        <>
          {!data.complete && (
            <p className="stock-notice">
              Còn thiếu giá vốn: {data.missingSkus.join(', ')}. Nhập đủ trước khi duyệt.
            </p>
          )}
          {message && <p className="stock-notice" role="status">{message}</p>}
          {saveError && <p className="stock-notice stock-error" role="alert">{saveError}</p>}
          <form className="opening-cost-form" onSubmit={(event) => void save(event)}>
            <div className="stock-table-scroll">
              <table className="stock-table">
                <thead>
                  <tr><th>Phụ tùng / lô</th><th>Số lượng tồn đầu</th><th>Giá vốn ban đầu</th><th>Giá trị</th></tr>
                </thead>
                <tbody>
                  {data.parts.map((part) => (
                    <tr key={part.productId}>
                      <td>
                        <strong>{part.partName}</strong><small>{part.sku}</small>
                        {part.lots.map((lot, index) => (
                          <small key={index}>
                            {lot.expiryDate ? `HSD ${lot.expiryDate}` : 'Không hạn'} · {lot.quantity} {part.baseUnit} · hỏng {lot.damagedQty}
                          </small>
                        ))}
                      </td>
                      <td>{part.quantity.toLocaleString('vi-VN')} {part.baseUnit}</td>
                      <td>
                        <input
                          aria-label={`Giá vốn ${part.sku}`}
                          type="number"
                          min="1"
                          step="1"
                          required={!part.locked}
                          disabled={part.locked || busy}
                          value={costs[part.productId] ?? ''}
                          onChange={(event) => setEdits((values) => ({ ...values, [part.productId]: event.target.value }))}
                        />
                        {part.locked && <small>Đã khóa sau khi duyệt</small>}
                      </td>
                      <td>{costs[part.productId] ? money.format(part.quantity * Number(costs[part.productId])) : '—'}</td>
                    </tr>
                  ))}
                  {!data.parts.length && <tr><td colSpan={4}>Chưa có số đếm dương được gửi lên.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="opening-cost-footer">
              <strong>Tổng giá trị đã tính: {money.format(data.totalValue)}</strong>
              <button className="count-primary" type="submit" disabled={busy || !data.parts.some((part) => !part.locked)}>
                {busy ? 'Đang lưu…' : 'Lưu giá vốn'}
              </button>
            </div>
          </form>
        </>
      )}
    </InventoryPanel>
  )
}

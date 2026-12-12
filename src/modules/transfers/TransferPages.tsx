import PageBackLink from '../../shared/ui/PageBackLink'
import { canCoordinateTransfers } from '../../shared/utils/roles'
import ReplenishmentPurchaseDialog from './ReplenishmentPurchaseDialog'
import TransferAction from './TransferAction'
import CardHead, { HeadButton } from './CardHead'
import { useState, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import Hint from '../../shared/ui/Hint'
import { useInventoryData, useInventoryScope } from '../inventory/api'
import { InventoryNotice } from '../inventory/components'
import { dateTime } from '../inventory/presentation'
import { states, type Replenishment } from './types'
import './transfers.css'
import {
  purchaseQuantityLimit,
  remainingToBuy,
  remainingToPurchase,
  replenishmentLineProgress,
  unplannedQuantity,
} from './transferRules'

import { documentCode } from '../../shared/utils/documentCode'
import { purchaseOrderStatusLabels } from '../../shared/labels/status'
export function ReplenishmentDetailPage() {
  const [revision, setRevision] = useState(0)
  const [purchase, setPurchase] = useState(false)
  const { id } = useParams()
  const scope = useInventoryScope()
  // Góp ý cô Hoài: tạo yêu cầu xong phải thấy ngay cửa hàng nào và các phụ tùng đã yêu cầu.
  const created = (useLocation().state as { created?: string } | null)?.created
  const { data, loading, error, retry } = useInventoryData<Replenishment>(
    '/replenishment-requests/' + id,
    {},
    revision,
    !!id && /^\d+$/.test(id),
    { live: true },
  )
  const canCoordinate = canCoordinateTransfers(scope.user)
  const open = data?.status !== 'CLOSED'
  const hasUnplanned = data?.lines.some((line) => unplannedQuantity(line) > 0)
  const hasRemainingToBuy = data?.lines.some(
    (line) => remainingToBuy(line) > 0,
  )
  const canHandOff =
    open &&
    canCoordinate &&
    !scope.owner &&
    hasRemainingToBuy
  const handoff = scope.params.get('action') === 'purchase'
  const canPurchase =
    open &&
    scope.owner &&
    hasRemainingToBuy

  function finishHandoff() {
    scope.filter({ action: undefined }, true)
  }

  return (
    <main className="dashboard-content tf-page tf-replenishment-detail">
      <PageBackLink to="/replenishment-requests" />
      <header>
        <h1>Yêu cầu bổ sung {documentCode('YBS', id)}</h1>
      </header>
      {created && (
        <Hint>{created} Danh sách phụ tùng đã yêu cầu ở bảng bên dưới.</Hint>
      )}
      <InventoryNotice loading={loading} error={error} onRetry={retry} />
      {data && (
        <>
          <ReplenishmentProgress request={data}>
            {open && canCoordinate && hasUnplanned && (
              <HeadButton
                action={{
                  key: 'coordinate',
                  label: 'Điều phối',
                  icon: 'transfer',
                  primary: true,
                  to: '/replenishment-requests/' + id + '/coordinate',
                }}
              />
            )}
            {canHandOff && (
              <HeadButton
                action={{
                  key: 'handoff',
                  label: hasUnplanned
                    ? 'Báo chủ cửa hàng phần còn thiếu'
                    : 'Sửa số lượng đề nghị mua',
                  icon: 'alert',
                  primary: !hasUnplanned,
                  onClick: () => scope.filter({ action: 'purchase' }, true),
                }}
              />
            )}
            {canPurchase && (
              <HeadButton
                action={{
                  key: 'purchase',
                  label: 'Lập đơn nhập hàng',
                  icon: 'receipt',
                  primary: !(open && canCoordinate && hasUnplanned),
                  onClick: () => setPurchase(true),
                }}
              />
            )}
          </ReplenishmentProgress>
          {handoff && canHandOff && (
            <PurchaseHandoff
              request={data}
              onClose={finishHandoff}
              onSaved={() => {
                finishHandoff()
                setRevision((n) => n + 1)
              }}
            />
          )}
          {canPurchase && (purchase || handoff) && (
            <ReplenishmentPurchaseDialog
              request={data}
              onClose={() => {
                setPurchase(false)
                if (handoff) finishHandoff()
                setRevision((n) => n + 1)
              }}
            />
          )}
          <RelatedDocuments
            request={data}
            canViewPurchases={
              scope.owner || scope.user?.storeId === data.requestingStoreId
            }
          />
        </>
      )}
    </main>
  )
}

function ReplenishmentProgress({
  request,
  children,
}: {
  request: Replenishment
  children?: ReactNode
}) {
  return (
    <section>
      <CardHead
        title={request.storeName}
        statusValue={request.status}
        status={
          request.status === 'IN_PROGRESS'
            ? 'Đang thực hiện'
            : states[request.status]
        }
      >
        {children}
      </CardHead>
      {request.note && <p className="tf-note">{request.note}</p>}
      <div className="tf-table">
        <table>
          <thead>
            <tr>
              <th>Phụ tùng</th>
              <th>Yêu cầu</th>
              <th>Đã nhận từ kho</th>
              <th>Tiến độ phần còn lại</th>
            </tr>
          </thead>
          <tbody>
            {request.lines.map((line) => {
              const { awaitingDispatch, awaitingReceipt } =
                replenishmentLineProgress(line)
              const unplanned = unplannedQuantity(line)
              const remainingPurchase = remainingToPurchase(line)
              const progress = [
                awaitingDispatch > 0 && `${awaitingDispatch} chờ xuất`,
                awaitingReceipt > 0 && `${awaitingReceipt} chờ nhận`,
                unplanned > 0 && `${unplanned} chưa điều phối`,
                line.orderedQty > 0 && `${line.orderedQty} đã đặt mua`,
                remainingPurchase > 0 &&
                  `${remainingPurchase} chuyển mua chưa đặt`,
              ].filter(Boolean)
              return (
                <tr key={line.productId}>
                  <td>
                    {line.partName}
                    <small>{line.sku}</small>
                  </td>
                  <td>{line.requestedQty}</td>
                  <td>{line.fulfilledQty}</td>
                  <td>{progress.length ? progress.join(' · ') : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function PurchaseHandoff({
  request,
  onClose,
  onSaved,
}: {
  request: Replenishment
  onClose: () => void
  onSaved: () => void
}) {
  const lines = request.lines.filter(
    (line) => unplannedQuantity(line) > 0 || line.toPurchaseQty > 0,
  )
  const [quantities, setQuantities] = useState(() =>
    Object.fromEntries(
      lines.map((line) => [
        line.productId,
        line.toPurchaseQty || purchaseQuantityLimit(line),
      ]),
    ),
  )
  const isValid = lines.every((line) => {
    const qty = quantities[line.productId]
    return (
      Number.isInteger(qty) && qty >= 0 && qty <= purchaseQuantityLimit(line)
    )
  })
  const quantityError = (line: (typeof lines)[number]) => {
    const qty = quantities[line.productId]
    const minQty = line.orderedQty ?? 0
    const limit = purchaseQuantityLimit(line)
    if (!Number.isInteger(qty) || qty < 0)
      return 'Số lượng phải là số nguyên không âm.'
    if (qty < minQty)
      return `Số lượng không được nhỏ hơn đã đặt mua (${minQty}).`
    if (qty > limit)
      return `Số lượng không được vượt phần còn thiếu (${limit}).`
    return ''
  }
  const changed = lines.filter(
    (line) => quantities[line.productId] !== line.toPurchaseQty,
  )
  return (
    <TransferAction
      title="Báo chủ cửa hàng phần còn thiếu"
      path={`/replenishment-requests/${request.id}/to-purchase`}
      method="put"
      disabled={!isValid || !changed.length}
      payload={() => ({
        lines: changed.map((line) => ({
          productId: line.productId,
          toPurchaseQty: quantities[line.productId],
        })),
      })}
      onClose={onClose}
      onSaved={onSaved}
    >
      {lines.map((line) => (
        <label key={line.productId}>
          {line.partName} · {line.sku}
          <input
            type="number"
            min={line.orderedQty ?? 0}
            max={purchaseQuantityLimit(line)}
            value={quantities[line.productId]}
            onChange={(e) =>
              setQuantities({
                ...quantities,
                [line.productId]: Number(e.target.value),
              })
            }
          />
          {quantityError(line) && (
            <small className="tf-field-error" role="alert">
              {quantityError(line)}
            </small>
          )}
        </label>
      ))}
    </TransferAction>
  )
}

const purchaseStatuses = purchaseOrderStatusLabels

function RelatedDocuments({
  request,
  canViewPurchases,
}: {
  request: Replenishment
  canViewPurchases: boolean
}) {
  return (
    <section className="tf-replenishment-documents">
      <h2>Chứng từ và lịch sử</h2>
      <p className="tf-note">
        Tạo yêu cầu · {dateTime(request.createdAt)} · {request.createdByName}
      </p>
      {request.transferOrders.map((order) => (
        <p className="tf-note" key={order.id}>
          <Link to={'/transfer-orders/' + order.id}>
            {documentCode('DC', order.id)}
          </Link>
          {' · '}
          {order.sourceStoreName} · {states[order.status] ?? order.status}
        </p>
      ))}
      {request.purchaseOrders.map((order) => (
        <p className="tf-note" key={order.id}>
          {canViewPurchases ? (
            <Link to={'/purchase-orders/' + order.id}>
              Đơn nhập hàng {documentCode('DNH', order.id)}
            </Link>
          ) : (
            <span>Đơn nhập hàng {documentCode('DNH', order.id)}</span>
          )}
          {' · '}
          {order.supplierName} ·{' '}
          {purchaseStatuses[order.status] ?? order.status}
        </p>
      ))}
    </section>
  )
}

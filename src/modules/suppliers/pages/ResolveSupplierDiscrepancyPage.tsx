import { useSearchParams } from 'react-router-dom'
import PageBackLink from '../../../shared/ui/PageBackLink'
import { ListPage } from '../../../shared/ui/list'
import CaseListView from '../discrepancy/CaseListView'
import ReceiptHandlingView from '../discrepancy/ReceiptHandlingView'
import '../supplier-discrepancy.css'

/**
 * Sai lệch nhà cung cấp (UC-46). Không có ?receipt: danh sách hồ sơ theo phụ tùng. Có ?receipt: xử lý mọi hồ sơ
 * của một phiếu nhập (hướng xử lý, trả hàng, giao bù, nhận hàng lỗi / giao sai).
 */
export default function ResolveSupplierDiscrepancyPage() {
  const [params] = useSearchParams()
  const receiptId = params.get('receipt') ?? ''
  const valid = /^[1-9]\d*$/.test(receiptId)
  const content = (
    <>
      <PageBackLink to={receiptId ? '/supplier-discrepancies' : '/purchase-orders'} />
      {receiptId && !valid && (
        <p className="sd-alert" role="alert">
          Mã phiếu nhập không hợp lệ.
        </p>
      )}
      {valid ? (
        <ReceiptHandlingView key={receiptId} receiptId={receiptId} />
      ) : (
        <CaseListView initialPurchaseOrder={params.get('purchaseOrder') ?? ''} />
      )}
    </>
  )
  // Một phiếu nhập (?receipt) giữ khung cũ; danh sách hồ sơ dùng khung trang danh sách.
  if (valid)
    return <main className="dashboard-content supplier-discrepancy-page">{content}</main>
  return <ListPage className="supplier-discrepancy-page">{content}</ListPage>
}

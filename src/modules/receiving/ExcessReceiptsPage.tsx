import PageBackLink from '../../shared/ui/PageBackLink'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../../shared/api/axiosClient'
import { useLiveReload } from '../../shared/live/useLiveReload'
import { apiMessage } from '../suppliers/supplierService'
import { documentCode } from '../../shared/utils/documentCode'
import { ListCard, ListPage, Pagination } from '../../shared/ui/list'
import TransferExcessSection from '../transfers/TransferExcessSection'
import TransferWrongItemPendingSection from '../transfers/TransferWrongItemPendingSection'
import './receiving.css'

type Row = {
  id: number
  purchaseOrderId: number
  supplierName: string
  storeName: string
  deliveryDocumentNo: string | null
  confirmedAt: string | null
}

export default function ExcessReceiptsPage() {
  const [page, setPage] = useState(0)
  const [data, setData] = useState<{ items: Row[]; totalItems: number }>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [liveRevision, setLiveRevision] = useState(0)
  const quietNext = useRef(false)
  const appliedKey = useRef<string | undefined>(undefined)
  useLiveReload(() => {
    quietNext.current = true
    setLiveRevision((n) => n + 1)
  })
  useEffect(() => {
    const key = JSON.stringify([page])
    // Review R-02 (#88): chỉ tải im lặng khi bộ lọc/trang giống lượt tải thành công gần nhất.
    const quiet = quietNext.current && appliedKey.current === key
    quietNext.current = false
    const controller = new AbortController()
    const signal = controller.signal
    async function load() {
      if (!quiet) setLoading(true)
      try {
        const response = await axiosClient.get<{
          items: Row[]
          totalItems: number
        }>('/goods-receipt-notes', {
          params: { excessAwaiting: true, page, size: 20 },
          signal,
        })
        if (!signal.aborted) {
          setData(response.data)
          appliedKey.current = key
          setError('')
        }
      } catch (error) {
        if (!signal.aborted && !quiet) setError(apiMessage(error))
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [page, liveRevision])
  return (
    <ListPage>
      <PageBackLink to="/purchase-orders" />
      <ListCard title="Chờ duyệt hàng thừa">
        {loading && <p role="status">Đang tải phiếu…</p>}
        {error && <p role="alert">{error}</p>}
        {!loading && !error && (
          <>
            <div className="mf-table-scroll">
              <table className="mf-table">
                <thead>
                  <tr>
                    <th>Phiếu nhập</th>
                    <th>Nhà cung cấp</th>
                    <th>Kho nhận</th>
                    <th>Ngày xác nhận</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.items.map((row) => (
                    <tr key={row.id}>
                      <td>
                        {documentCode('PN', row.id)}
                        {row.deliveryDocumentNo && (
                          <small> · Chứng từ {row.deliveryDocumentNo}</small>
                        )}
                      </td>
                      <td>{row.supplierName}</td>
                      <td>{row.storeName}</td>
                      <td>
                        {row.confirmedAt
                          ? new Date(row.confirmedAt).toLocaleDateString('vi-VN')
                          : '—'}
                      </td>
                      <td>
                        <div className="mf-row-actions">
                          <Link
                            className="mf-btn mf-btn--sm mf-btn--primary"
                            to={'/goods-receipt-notes/' + row.id}
                          >
                            Duyệt hàng thừa
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!data?.items.length && (
                    <tr>
                      <td colSpan={5} className="mf-table-empty receiving-empty-cell">
                        Không có phiếu chờ duyệt hàng thừa.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {!!data?.totalItems && (
              <Pagination
                total={data.totalItems}
                page={page}
                size={20}
                loading={loading}
                onPage={setPage}
              />
            )}
          </>
        )}
      </ListCard>
      {/* PM 22/11 (Q7) + BE #98: hàng thừa điều chuyển duyệt trên cùng màn với hàng thừa NCC. */}
      <TransferExcessSection />
      {/* PM 23/11: phiếu nhận hàng giao sai điều chuyển Owner xác nhận trên cùng màn. */}
      <TransferWrongItemPendingSection />
    </ListPage>
  )
}

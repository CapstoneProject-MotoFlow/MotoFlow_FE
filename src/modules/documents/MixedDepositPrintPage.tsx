import { useLayoutEffect } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../../shared/ui/PageHeader'
import { useInventoryData } from '../inventory/api'
import { Result } from './DocumentUi'
import { documentPath } from './model'
import PrintSheetStandard from './print/PrintSheetStandard'
import { resetMixedDepositPrintScroll } from './printScroll'
import type { DocumentDetail, DocumentPrint } from './types'

function useDepositReceipt(
  id: number,
  orderId: number,
  method: 'CASH' | 'BANK_TRANSFER',
) {
  const path = documentPath('PAYMENT', id)
  const detail = useInventoryData<DocumentDetail>(path)
  const doc = detail.data
  const matches =
    doc?.document.type === 'PAYMENT' &&
    doc.document.id === id &&
    doc.document.printForms.includes('PAYMENT_RECEIPT') &&
    doc.content.salesOrderId === orderId &&
    doc.content.paymentType === 'DEPOSIT' &&
    doc.content.paymentMethod === method
  const print = useInventoryData<DocumentPrint>(
    path + '/print',
    { form: 'PAYMENT_RECEIPT' },
    0,
    !!matches,
  )
  const sheet = print.data
  const wrongDetail = !!doc && !matches
  const wrongSheet =
    !!sheet &&
    (sheet.documentType !== 'PAYMENT' ||
      sheet.id !== id ||
      sheet.form !== 'PAYMENT_RECEIPT' ||
      sheet.payment?.paymentType !== 'DEPOSIT' ||
      sheet.payment.paymentMethod !== method)
  return {
    ...print,
    data: !wrongDetail && !wrongSheet ? sheet : undefined,
    loading: detail.loading || print.loading,
    error:
      detail.error ??
      print.error ??
      (wrongDetail || wrongSheet
        ? 'Phiếu thu không khớp với khoản cọc của đơn.'
        : undefined),
    retry: detail.error || wrongDetail ? detail.reload : print.reload,
  }
}

export default function MixedDepositPrintPage({
  cashId,
  transferId,
  orderId,
}: {
  cashId: number
  transferId: number
  orderId: number
}) {
  useLayoutEffect(() => {
    resetMixedDepositPrintScroll()
  }, [])

  const cash = useDepositReceipt(cashId, orderId, 'CASH')
  const transfer = useDepositReceipt(transferId, orderId, 'BANK_TRANSFER')
  return (
    <div className="docs-page docs-print-page">
      <PageHeader title="In hai phiếu thu cọc" />
      <div className="docs-print-toolbar docs-actions">
        <Link
          className="mf-btn mf-btn--secondary"
          to={'/sales-orders/' + orderId}
        >
          Quay lại đơn
        </Link>
        {cash.data && transfer.data && (
          <button
            className="mf-btn mf-btn--primary"
            onClick={() => window.print()}
          >
            In cả hai phiếu / Lưu PDF
          </button>
        )}
      </div>
      <Result request={cash}>
        {(cashReceipt) => (
          <Result request={transfer}>
            {(transferReceipt) => (
              <div className="docs-deposit-print-pair">
                <PrintSheetStandard data={cashReceipt} />
                <PrintSheetStandard data={transferReceipt} />
              </div>
            )}
          </Result>
        )}
      </Result>
    </div>
  )
}

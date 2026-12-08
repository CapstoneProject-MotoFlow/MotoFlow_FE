/**
 * File: modules/sales/einvoiceActions.ts
 * Loại: XỬ LÝ HỖ TRỢ (glue) — không phải màn hình độc lập.
 * Công dụng: Gọi API HĐĐT khách lẻ rồi dựng và tải file Excel. Lỗi API đi thẳng ra ngoài để màn hình hiện bằng inventoryError;
 * lỗi dựng file sau khi API đã lưu có câu báo riêng để người dùng bấm tải lại.
 */
import { downloadBlob } from '../../shared/utils/xlsx'
import {
  createEInvoiceBatch,
  getEInvoiceBatch,
  reexportConsumerOrder,
  type EInvoiceBatchData,
  type EInvoiceExport,
} from './einvoiceApi'
import { buildBatchEInvoiceFile, buildOrderEInvoiceFile } from './einvoiceFiles'

/** Tải lại file của một đợt đã có (GET, không ghi gì). */
export async function downloadEInvoiceBatch(batchId: number) {
  const batch = await getEInvoiceBatch(batchId)
  const file = buildBatchEInvoiceFile(batch)
  downloadBlob(file.name, file.blob)
  return batch
}

/** Lỗi khi API đã lưu nhưng chỉ dựng hoặc tải file lỗi; counted cho biết lượt xuất đã được ghi nhận. */
export class EInvoiceFileError extends Error {
  constructor(
    message: string,
    readonly counted: boolean,
  ) {
    super(message)
  }
}

type BuiltFile = { name: string; blob: Blob }

/** Sau khi API đã lưu đợt: dựng và tải file; lỗi ở đây ném EInvoiceFileError (đã lưu). */
export function finishBatchFile(
  batch: EInvoiceBatchData,
  build: (batch: EInvoiceBatchData) => BuiltFile = buildBatchEInvoiceFile,
  download: (name: string, blob: Blob) => void = downloadBlob,
) {
  try {
    const file = build(batch)
    download(file.name, file.blob)
  } catch {
    throw new EInvoiceFileError(
      'Đã gom đợt #' +
        batch.id +
        ' nhưng không tạo được file. Bấm Đợt #' +
        batch.id +
        ' ở cột Trạng thái để tải lại file.',
      true,
    )
  }
  return batch
}

/** Sau khi API đã ghi nhận xuất lại: dựng và tải file một đơn; lỗi ở đây ném EInvoiceFileError (counted theo kết quả). */
export function finishReexportFile(
  result: EInvoiceExport,
  build: (result: EInvoiceExport) => BuiltFile = (value) =>
    buildOrderEInvoiceFile(value.data, value),
  download: (name: string, blob: Blob) => void = downloadBlob,
) {
  try {
    const file = build(result)
    download(file.name, file.blob)
  } catch {
    throw new EInvoiceFileError(
      'Đã lưu nhưng không tạo được file. Bấm Xuất lại đơn này để tải lại.',
      result.counted,
    )
  }
  return result
}

/** Tạo đợt (POST) rồi tải file. Lỗi API đi thẳng ra ngoài; lỗi dựng/tải file sau POST là EInvoiceFileError. */
export async function createEInvoiceBatchFile(body: {
  storeId: number
  from: string
  to: string
  orderIds: number[]
}) {
  return finishBatchFile(await createEInvoiceBatch(body))
}

/** Xuất lại một đơn khách lẻ (POST) rồi tải file một đơn. Lỗi dựng/tải file sau POST là EInvoiceFileError. */
export async function reexportConsumerOrderFile(orderId: number) {
  return finishReexportFile(await reexportConsumerOrder(orderId))
}

const skippedReasons: Record<
  EInvoiceBatchData['skipped'][number]['reason'],
  string
> = {
  OPEN_CORRECTION: 'đang điều chỉnh',
  NOTHING_LEFT: 'không còn hàng sau điều chỉnh',
  ALREADY_EXPORTED: 'đã được xuất trước đó',
}

/**
 * batchResultMessage: câu sau khi tạo đợt. "n đơn" là số đơn khách lẻ trong file; đơn đã chuyển sang MST không tính.
 * skipped null khi không có đơn bị bỏ qua; lời nhắc xuất ở đợt sau chỉ có khi có đơn đang điều chỉnh.
 */
export function batchResultMessage(batch: EInvoiceBatchData): {
  message: string
  skipped: string | null
} {
  const count = batch.orders.filter(
    (order) => order.buyerType === 'CONSUMER',
  ).length
  const waiting = batch.skipped.some(
    (item) => item.reason === 'OPEN_CORRECTION',
  )
  const skipped = batch.skipped.length
    ? 'Bỏ qua ' +
      batch.skipped.length +
      ' đơn: ' +
      batch.skipped
        .map(
          (item) =>
            'SO-' + item.orderId + ' (' + skippedReasons[item.reason] + ')',
        )
        .join(', ') +
      '.' +
      (waiting ? ' Đơn đang điều chỉnh xử lý xong thì xuất ở đợt sau.' : '')
    : null
  return {
    message: 'Đã xuất file khách lẻ đợt #' + batch.id + ': ' + count + ' đơn.',
    skipped,
  }
}

/** consumerReexportMessage: câu sau khi xuất lại đơn khách lẻ (counted: có điều chỉnh mới được ghi nhận). */
export function consumerReexportMessage(result: EInvoiceExport) {
  return result.counted
    ? 'Đã xuất lại đơn SO-' +
        result.data.orderId +
        ' (lần ' +
        result.data.exportCount +
        ').'
    : 'Đơn SO-' +
        result.data.orderId +
        ' chưa có điều chỉnh mới, đã tải lại file (không tính thêm lần xuất).'
}

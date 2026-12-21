import PageBackLink from '../../shared/ui/PageBackLink'
import LocalizedFileInput from '../../shared/ui/LocalizedFileInput'
import { useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { useParams } from 'react-router-dom'
import { useLiveReloadPause } from '../../shared/live/useLiveReload'
import { useInventoryData, useInventoryScope, inventoryError } from './api'
import { InventoryHeader, InventoryPanel, InventoryNotice } from './components'
import { countFromDto, type CountDto } from './countApi'
import { changedCountRows, countRequest, localCountEdits, openingSubmission, recordingRows } from './countDraft'
import ConfirmDialog from '../../shared/ui/ConfirmDialog'
import type { Assignment } from './countAssignment'
import { validCountQuantity } from './stockCountModel'
import {
  countTemplateRows,
  mapCountSheet,
  mapOpeningSheet,
  openingTemplateRows,
  readCountFile,
} from './countImport'
import { date, today } from './presentation'
import axiosClient from '../../shared/api/axiosClient'
import { createXlsx, downloadBlob } from '../../shared/utils/xlsx'
import { refreshNotifications } from '../notifications/notificationService'
import { documentCode } from '../../shared/utils/documentCode'
import ProductPicker, { type ProductOption } from '../receiving/ProductPicker'
import type { Page } from './types'
import { isDamagedVariant } from '../../shared/utils/damagedVariant'
import './stock-count.css'
import CountLineTags from './CountLineTags'
import ProductQuickView from '../catalog/components/ProductQuickView'

function normalizeQuantityInput(value: string) {
  if (value === '') return ''
  if (!/^\d+$/.test(value)) return null
  return value.replace(/^0+(?=\d)/, '')
}

function editQuantity(previous: Record<number, string>, id: number, value: string, original: string) {
  const next = { ...previous }
  if (value === original) delete next[id]
  else next[id] = value
  return next
}

export default function CountLiveRecord() {
  const { id } = useParams(),
    scope = useInventoryScope(),
    [revision, setRevision] = useState(0),
    r = useInventoryData<CountDto>('/stock-counts/' + id, {}, revision, !!id, {
      live: true,
    })
  return (
    <main className="inventory-workspace count-workspace">
      <PageBackLink to={'/stock-counts/' + id} />
      <InventoryHeader title="Ghi số đếm" />
      <InventoryNotice loading={r.loading} error={r.error} />
      {r.data && (r.data.countType === 'OPENING' && !r.data.lines.some((line) => line.recountRequested) ? (
        <OpeningEditor
          key={id + ':' + revision}
          data={r.data}
          manager={scope.user?.role === 'BRANCH_MANAGER'}
          userId={scope.user?.id}
          onDraftSaved={(saved) => r.updateData(() => saved)}
          onSaved={() => setRevision((n) => n + 1)}
        />
      ) : (
        <Editor
          key={id + ':' + revision + ':' + r.data.countingRound}
          data={r.data}
          manager={scope.user?.role === 'BRANCH_MANAGER'}
          userId={scope.user?.id}
          onDraftSaved={(saved) => r.updateData(() => saved)}
          onSaved={() => setRevision((n) => n + 1)}
        />
      ))}
    </main>
  )
}

type OpeningLine = {
  key: string
  product: ProductOption
  expiryDate: string
  countedQty: string
  damagedQty: string
}

function openingRows(data: CountDto): OpeningLine[] {
  return data.lines.map((line) => ({
    key: String(line.id),
    product: { id: line.productId, sku: line.sku, partName: line.partName },
    expiryDate: line.expiryDate ?? '',
    countedQty: line.countedQty == null ? '' : String(line.countedQty),
    damagedQty: String(line.damagedQty ?? 0),
  }))
}

/** K1 (PM 26/11): BM được tự nhận việc đếm đầu kỳ, tự ghi số rồi tự xác minh như các phiếu khác. */
function OpeningEditor({
  data,
  manager,
  userId,
  onDraftSaved,
  onSaved,
}: {
  data: CountDto
  manager: boolean
  userId?: number
  onDraftSaved: (saved: CountDto) => void
  onSaved: () => void
}) {
  const [rows, setRows] = useState<OpeningLine[]>(() => openingRows(data))
  const nextRowKey = useRef(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [sent, setSent] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [importing, setImporting] = useState(false)
  const lock = useRef(false)
  // Chỉ BM đọc được /warehouse-tasks; Staff chỉ mở được phiếu mình được giao, BE chặn phần còn lại (MSG05).
  const assignment = useInventoryData<Assignment & { current: { assigneeId: number; assigneeName: string; status: string } | null }>(
    '/warehouse-tasks', { taskType: 'COUNTING', documentId: data.id }, 0, manager, { live: true },
  )
  const allowed = !manager || assignment.data?.current?.assigneeId === userId
  const alreadySent = data.resultSubmitted ?? (sent || assignment.data?.current?.status === 'RESULT_SUBMITTED')
  const openingDirty =
    confirmed ||
    rows.length !== data.lines.length ||
    rows.some((row, index) => {
      const line = data.lines[index]
      return (
        !line ||
        row.product.id !== line.productId ||
        row.expiryDate !== (line.expiryDate ?? '') ||
        row.countedQty !== (line.countedQty == null ? '' : String(line.countedQty)) ||
        row.damagedQty !== String(line.damagedQty ?? 0)
      )
    })
  useLiveReloadPause(!alreadySent && (openingDirty || busy || importing))
  const recountFingerprint =
    data.status +
    '|' +
    data.lines
      .filter((l) => l.recountRequested)
      .map((l) => l.id + ':' + (l.recountReason ?? ''))
      .join(',')
  const [previous, setPrevious] = useState(() => ({ fingerprint: recountFingerprint, data }))
  if (previous.data !== data) {
    setPrevious({ fingerprint: recountFingerprint, data })
    if (previous.fingerprint !== recountFingerprint) {
      setSent(false)
      setConfirmed(false)
      setBlocked(false)
      setNotice('')
    }
    if (!confirmed && JSON.stringify(rows) === JSON.stringify(openingRows(previous.data)))
      setRows(openingRows(data))
  }
  const editable = data.status === 'COUNTING' && !data.awaitingBookQuantities && allowed && !alreadySent && !blocked
  const valid = rows.length > 0 && rows.every((row, index) => {
    const quantity = Number(row.countedQty)
    const damaged = Number(row.damagedQty)
    return /^\d+$/.test(row.countedQty) && Number.isSafeInteger(quantity) && quantity >= 0 &&
      /^\d+$/.test(row.damagedQty) && Number.isSafeInteger(damaged) && damaged <= quantity &&
      !rows.slice(0, index).some((other) => other.product.id === row.product.id && other.expiryDate === row.expiryDate)
  })

  async function act(action: 'start' | 'save' | 'submit') {
    if (lock.current || !allowed || (action !== 'start' && (!editable || !valid)) || (action === 'submit' && !confirmed)) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (action === 'start') {
        await axiosClient.post(`/stock-counts/${data.id}/start`)
        onSaved()
        return
      }
      const { data: saved } = await axiosClient.put<CountDto>(`/stock-counts/${data.id}/opening-lines`, {
        expectedLineIds: data.lines.map((line) => line.id),
        lines: rows.map((row) => ({
          productId: row.product.id,
          expiryDate: row.expiryDate || null,
          countedQty: Number(row.countedQty),
          damagedQty: Number(row.damagedQty),
        })),
      })
      onDraftSaved(saved)
      setRows(openingRows(saved))
      if (action === 'submit') {
        const { data: submitted } = await axiosClient.post<CountDto>(
          `/stock-counts/${data.id}/submit`, openingSubmission(saved),
        )
        onDraftSaved(submitted)
        // Giữ khóa cục bộ cho máy chủ cũ chưa trả về resultSubmitted.
        setConfirmed(false)
        setSent(true)
        setNotice('Đã gửi số đếm đầu kỳ cho quản lý xác nhận.')
        refreshNotifications()
        return
      }
      setNotice('Đã lưu số đếm đầu kỳ.')
      setConfirmed(false)
    } catch (failure) {
      setError(inventoryError(failure))
      if (isAxiosError<{ code?: string }>(failure) && ['MSG235', 'MSG238', 'MSG391'].includes(failure.response?.data?.code ?? '')) {
        setConfirmed(false)
        setBlocked(true)
      }
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return <InventoryPanel title={documentCode('KK', data.id) + ' · ' + data.storeName}>
    <InventoryNotice loading={assignment.loading} error={error || assignment.error} />
    {blocked && <button type="button" onClick={onSaved}>Bỏ bản nháp và tải lại phiếu</button>}
    {notice && <p className="stock-notice" role="status">{notice}</p>}
    {alreadySent && <p className="stock-notice">Đã gửi kết quả. Quản lý cần yêu cầu đếm lại trước khi sửa.</p>}
    {!allowed && <p className="count-unavailable">Chỉ người được giao mới có thể ghi số đếm.</p>}
    {(data.status === 'DRAFT' || data.awaitingBookQuantities) && allowed && <div className="stock-notice">
      <p>Kiểm kê đầu kỳ không có số sổ sách. Bắt đầu đếm để nhập số lượng thực tế và hạn sử dụng.</p>
      <button className="count-primary" disabled={busy || data.countDate > today()} onClick={() => void act('start')}>Bắt đầu đếm</button>
    </div>}
    {editable && <div className="opening-count-add">
      <ProductPicker
        excludedIds={[]}
        label="Thêm phụ tùng"
        excludeDamagedVariants
        disabled={busy}
        onSelect={(product) => {
          const key = 'new-' + ++nextRowKey.current
          setRows((previous) => [
            ...previous,
            { key, product, expiryDate: '', countedQty: '', damagedQty: '0' },
          ])
          setConfirmed(false)
        }}
      />
      <p>Mỗi dòng là một phụ tùng và hạn sử dụng. Có thể thêm nhiều lô/hạn dùng cho cùng một phụ tùng.</p>
    </div>}
    {editable && <div className="stock-notice count-buttons count-excel-tools">
      <span>Tải mẫu (cột SKU, Hạn sử dụng, Số đếm, Số hỏng), điền rồi chọn tệp để thay toàn bộ bảng bên dưới.</span>
      <button
        type="button"
        disabled={busy || importing}
        onClick={() => downloadBlob(
          `Mau_${documentCode('KK', data.id)}_dau_ky.xlsx`,
          createXlsx([{ name: 'Dau ky', rows: openingTemplateRows(rows.map((row) => ({ ...row, sku: row.product.sku }))) }]),
        )}
      >
        Tải mẫu Excel
      </button>
      <LocalizedFileInput
        buttonText="Chọn tệp đã điền"
        accept=".xlsx"
        disabled={busy || importing}
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setImporting(true)
          setError('')
          setNotice('')
          try {
            const rawRows = await readCountFile(file)
            const parts = await activeParts()
            const lines = mapOpeningSheet(rawRows, new Set(parts.keys()))
            setRows(lines.map((line) => ({
              key: 'import-' + ++nextRowKey.current,
              product: parts.get(line.sku.toUpperCase()) as ProductOption,
              expiryDate: line.expiryDate,
              countedQty: line.countedQty,
              damagedQty: line.damagedQty,
            })))
            setConfirmed(false)
            setNotice('Đã nhập ' + lines.length + ' dòng từ tệp Excel. Kiểm tra rồi Lưu tạm hoặc gửi quản lý xác nhận.')
          } catch (err) {
            setError(inventoryError(err))
          } finally {
            setImporting(false)
          }
        }}
      />
    </div>}
    <div className="stock-table-scroll"><table className="stock-table opening-count-table">
      <thead><tr><th>Phụ tùng</th><th>Hạn sử dụng</th><th>Số đếm thực tế</th><th>Hư hỏng</th>{editable && <th />}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.key}>
        <td><strong><ProductQuickView productId={row.product.id} sku={row.product.sku} partName={row.product.partName} blindCount /></strong></td>
        <td><input aria-label={`Hạn sử dụng ${row.product.sku}`} type="date" value={row.expiryDate} disabled={!editable || busy} onChange={(event) => {setRows((items) => items.map((item) => item.key === row.key ? {...item, expiryDate: event.target.value} : item)); setConfirmed(false)}} /></td>
        <td><input aria-label={`Số đếm ${row.product.sku}`} type="number" min="0" step="1" value={row.countedQty} disabled={!editable || busy} onChange={(event) => {setRows((items) => items.map((item) => item.key === row.key ? {...item, countedQty: event.target.value} : item)); setConfirmed(false)}} /></td>
        <td><input aria-label={`Số hư hỏng ${row.product.sku}`} type="number" min="0" step="1" value={row.damagedQty} disabled={!editable || busy} onChange={(event) => {setRows((items) => items.map((item) => item.key === row.key ? {...item, damagedQty: event.target.value} : item)); setConfirmed(false)}} /></td>
        {editable && <td><button type="button" className="mf-btn mf-btn--secondary" disabled={busy} onClick={() => {setRows((items) => items.filter((item) => item.key !== row.key)); setConfirmed(false)}}>Bỏ</button></td>}
      </tr>)}{!rows.length && <tr><td colSpan={editable ? 5 : 4}>Thêm phụ tùng để bắt đầu lập tồn đầu kỳ.</td></tr>}</tbody>
    </table></div>
    {editable && <div className="stock-notice count-buttons">
      <label><input type="checkbox" checked={confirmed} disabled={busy || !valid} onChange={(event) => setConfirmed(event.target.checked)} /> Tôi xác nhận số lượng và hạn sử dụng đã nhập chính xác.</label>
      <div className="count-submit-group">
        <button disabled={busy || importing || !valid} onClick={() => void act('save')}>Lưu tạm</button>
        <button className="count-primary" disabled={busy || importing || !valid || !confirmed} onClick={() => void act('submit')}>Gửi quản lý xác nhận</button>
      </div>
    </div>}
  </InventoryPanel>
}

function Editor({
  data,
  manager,
  userId,
  onDraftSaved,
  onSaved,
}: {
  data: CountDto
  manager: boolean
  userId?: number
  onDraftSaved: (saved: CountDto) => void
  onSaved: () => void
}) {
  const rows = recordingRows(data)
  const recountMode = rows.some((line) => line.recountRequested)
  const [conflict, setConflict] = useState<{ saved: CountDto; changed: CountDto['lines'] }>()
  const [edits, setValues] = useState<Record<number, string>>({}),
    [damageEdits, setDamagedValues] = useState<Record<number, string>>({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    [sent, setSent] = useState(false),
    [blocked, setBlocked] = useState(false),
    [importing, setImporting] = useState(false),
    lock = useRef(false)
  const assignment = useInventoryData<
    Assignment & {
      current: {
        assigneeId: number
        assigneeName: string
        status: string
      } | null
    }
  >(
    '/warehouse-tasks',
    { taskType: 'COUNTING', documentId: data.id },
    0,
    manager,
    { live: true },
  )
  const allowed = !manager || assignment.data?.current?.assigneeId === userId,
    alreadySent =
      data.resultSubmitted ?? (sent || assignment.data?.current?.status === 'RESULT_SUBMITTED')
  const values = Object.fromEntries(rows.map((line) => [
    line.id, edits[line.id] ?? String(line.countedQty ?? ''),
  ]))
  const damagedValues = Object.fromEntries(rows.map((line) => [
    line.id, damageEdits[line.id] ?? String(line.damagedQty ?? 0),
  ]))
  const dirty =
    confirmed ||
    rows.some(
      (l) =>
        (values[l.id] ?? '') !== (l.countedQty == null ? '' : String(l.countedQty)) ||
        (damagedValues[l.id] ?? '0') !== String(l.damagedQty ?? 0),
    )
  useLiveReloadPause(!alreadySent && (dirty || busy || importing))
  const recountFingerprint =
    data.status +
    '|' +
    data.lines
      .filter((l) => l.recountRequested)
      .map((l) => l.id + ':' + (l.recountReason ?? ''))
      .join(',')
  const [previous, setPrevious] = useState(recountFingerprint)
  if (previous !== recountFingerprint) {
    setPrevious(recountFingerprint)
    setSent(false)
    setConfirmed(false)
    setBlocked(false)
    setNotice('')
    setError('')
    setValues({})
    setDamagedValues({})
  }
  const needsStart = data.status === 'DRAFT' || data.awaitingBookQuantities,
    editable =
      data.status === 'COUNTING' &&
      !needsStart &&
      allowed &&
      !alreadySent &&
      !blocked,
    valid =
      rows.length > 0 &&
      rows.every((l) => {
        const counted = values[l.id]
        const damaged = damagedValues[l.id] ?? '0'
        return (
          (counted === '' || validCountQuantity(counted)) &&
          /^\d+$/.test(damaged) &&
          Number.isSafeInteger(Number(damaged)) &&
          Number(damaged) <= (counted === '' ? 0 : Number(counted))
        )
      }),
    allCounted =
      rows.length > 0 &&
      rows.every((l) => validCountQuantity(values[l.id] ?? ''))
  async function act(action: 'start' | 'lines' | 'submit') {
    if (
      lock.current ||
      !allowed ||
      (action !== 'start' && (!editable || !valid)) ||
      (action === 'submit' && (!confirmed || !allCounted))
    )
      return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (action !== 'start') {
        const body = countRequest(data, values, damagedValues, action === 'submit')
        const path = `/stock-counts/${data.id}/${action}`
        const { data: saved } = action === 'lines'
          ? await axiosClient.put<CountDto>(path, body)
          : await axiosClient.post<CountDto>(path, body)
        onDraftSaved(saved)
        setValues({})
        setDamagedValues({})
        setConfirmed(false)
      } else await axiosClient.post(`/stock-counts/${data.id}/start`)
      if (action === 'submit') {
        setSent(true)
        refreshNotifications()
      } else if (action === 'start') onSaved()
      else setNotice('Đã lưu số đếm tạm.')
    } catch (e) {
      setError(inventoryError(e))
      if (isAxiosError(e) && e.response?.data?.code === 'MSG391') {
        setConfirmed(false)
        try {
          const { data: saved } = await axiosClient.get<CountDto>(`/stock-counts/${data.id}`)
          const changed = changedCountRows(data, saved)
          if (data.countingRound !== saved.countingRound) {
            setBlocked(true)
            setError('Phiếu đã chuyển sang vòng đếm mới. Bản nháp cũ chưa được lưu. Hãy tải lại để đếm lại.')
          } else if (changed?.length && saved.status === data.status && !saved.awaitingBookQuantities && !saved.resultSubmitted) {
            setConflict({ saved, changed })
            setError('')
          }
        } catch {
          // Keep the conflict message and the user's draft if the comparison cannot be loaded.
        }
      }
      if (
        isAxiosError<{ code?: string }>(e) &&
        ['MSG235', 'MSG238'].includes(e.response?.data?.code ?? '')
      )
        setBlocked(true)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <InventoryPanel
      title={documentCode('KK', data.id) + ' · ' + data.storeName}
    >
      {conflict && <ConfirmDialog
        title="Số đếm đã thay đổi ở phiên khác"
        message={<>
          <p>Chưa lưu phiếu. Các dòng sau có số mới trên máy chủ.</p>
          <ul>{conflict.changed.map((line) => (
            <li key={line.id}>{line.sku} · {line.lotId == null ? 'Không lô' : documentCode('L', line.lotId)}
              {' — '}{line.countedQty ?? 'Chưa đếm'}, hỏng {line.damagedQty ?? 0}</li>
          ))}</ul>
          <p>Chọn “Dùng số mới” để thay các dòng này. Các dòng khác vẫn giữ nội dung bạn đã nhập.</p>
        </>}
        cancelLabel="Giữ bản nháp"
        confirmLabel="Dùng số mới"
        onCancel={() => {
          setConflict(undefined)
          setError('Bản nháp chưa lưu. Hãy đối chiếu số mới trước khi gửi lại.')
        }}
        onConfirm={async () => {
          const next = { ...edits }, nextDamage = { ...damageEdits }
          for (const line of conflict.changed) {
            delete next[line.id]
            delete nextDamage[line.id]
          }
          setValues(next)
          setDamagedValues(nextDamage)
          onDraftSaved(conflict.saved)
          setConflict(undefined)
          setNotice('Đã cập nhật các dòng thay đổi. Kiểm tra lại số đếm trước khi lưu.')
        }}
      />}
      <InventoryNotice
        loading={assignment.loading}
        error={error || assignment.error}
      />
      {blocked && <button type="button" onClick={onSaved}>Bỏ bản nháp và tải lại phiếu</button>}
      {notice && (
        <p role="status" className="stock-notice">
          {notice}
        </p>
      )}
      {alreadySent && (
        <p className="stock-notice">
          Đã gửi kết quả. Quản lý cần yêu cầu đếm lại trước khi sửa.
        </p>
      )}
      {!allowed && (
        <p className="count-unavailable">
          Chỉ người đang được giao việc mới có thể ghi số đếm.
        </p>
      )}
      {needsStart && allowed && (
        <div className="stock-notice">
          <p>
            {data.countDate > today()
              ? 'Chưa tới ngày kiểm kê.'
              : 'Bấm bắt đầu để chốt số sổ sách. Số sổ sách không hiển thị trong màn đếm.'}
          </p>
          <button
            className="count-primary"
            disabled={busy || data.countDate > today()}
            onClick={() => void act('start')}
          >
            Bắt đầu đếm
          </button>
        </div>
      )}
      {editable && (
        <div className="stock-notice count-buttons count-excel-tools">
          <span>
            Tải mẫu để điền số đếm, sau đó chọn tệp Excel đã điền để nhập vào phiếu.
          </span>
          <button
            type="button"
            disabled={busy || importing || rows.length === 0}
            onClick={() => {
              const sheetRows = countTemplateRows(
                countFromDto({ ...data, lines: rows }).lines,
              )
              downloadBlob(
                `Mau_${documentCode('KK', data.id)}.xlsx`,
                createXlsx([{ name: 'So dem', rows: sheetRows }]),
              )
            }}
          >
            Tải mẫu Excel
          </button>
          <LocalizedFileInput
            buttonText="Chọn tệp đã điền"
            accept=".xlsx"
            disabled={busy || importing}
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              setImporting(true)
              setError('')
              try {
                const mapped = mapCountSheet(
                  await readCountFile(file),
                  countFromDto({ ...data, lines: rows }).lines,
                  'quantity',
                )
                setValues((v) => localCountEdits(rows, {
                  ...v,
                  ...Object.fromEntries(mapped.map((l) => [l.id, l.value])),
                }, 'countedQty'))
                setConfirmed(false)
                setNotice(
                  'Đã điền ' +
                    mapped.length +
                    ' dòng từ tệp Excel. Kiểm tra trước khi gửi.',
                )
              } catch (err) {
                setError(inventoryError(err))
              } finally {
                setImporting(false)
              }
            }}
          />
        </div>
      )}
      <div className="stock-table-scroll">
        <table className="stock-table count-record-table">
          <thead>
            <tr>
              <th>Phụ tùng / Lô</th>
              <th>Vị trí (khu – kệ)</th>
              {recountMode && <th>Lý do đếm lại</th>}
              <th>Số đếm thực tế</th>
              <th>Hư hỏng</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id} className="count-record-row">
                <td className="count-cell-name">
                  <ProductQuickView
                    productId={l.productId}
                    sku={l.sku}
                    partName={l.partName}
                    blindCount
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
                  <CountLineTags line={l} blind />
                </td>
                <td className="count-cell-meta" data-label="Vị trí (khu – kệ)">{l.binLocation ?? l.storageArea ?? '—'}</td>
                {recountMode && (
                  <td className="count-cell-meta" data-label="Lý do đếm lại">
                    {l.recountReason ? (
                      <span className="count-reason-badge">{l.recountReason}</span>
                    ) : '—'}
                  </td>
                )}
                <td className="count-cell-qty" data-label="Số đếm thực tế">
                  <input
                    aria-label={
                      'Số đếm ' + l.sku + ' lô ' + (l.lotId ?? 'không lô')
                    }
                    type="number"
                    min={0}
                    max={2147483647}
                    step={1}
                    value={values[l.id]}
                    disabled={!editable || busy || importing}
                    onChange={(e) => {
                      const quantity = normalizeQuantityInput(e.target.value)
                      if (quantity === null) return
                      setValues((v) => editQuantity(v, l.id, quantity, String(l.countedQty ?? '')))
                      setNotice('')
                      setError('')
                      setConfirmed(false)
                    }}
                  />
                </td>
                <td className="count-cell-qty" data-label="Hư hỏng">
                  <input
                    aria-label={'Số hư hỏng ' + l.sku + ' lô ' + (l.lotId ?? 'không lô')}
                    type="number"
                    min={0}
                    max={values[l.id] === '' ? 0 : Number(values[l.id]) || 0}
                    step={1}
                    value={damagedValues[l.id] ?? '0'}
                    disabled={!editable || busy || importing}
                    onChange={(e) => {
                      const quantity = normalizeQuantityInput(e.target.value)
                      if (quantity === null) return
                      setDamagedValues((v) => editQuantity(v, l.id, quantity, String(l.damagedQty ?? 0)))
                      setNotice('')
                      setError('')
                      setConfirmed(false)
                    }}
                  />
                  {Number(damagedValues[l.id] ?? 0) >
                    (values[l.id] === '' ? 0 : Number(values[l.id])) && (
                      <small className="count-validation-error" role="alert">
                        Hư hỏng không được lớn hơn số đếm.
                      </small>
                    )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editable && (
        <div className="stock-notice count-buttons count-record-actions">
          <p>
            Để trống nghĩa là chưa đếm; số 0 nghĩa là đã đếm và không có hàng.
          </p>
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy || importing}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            Tôi xác nhận số đếm thực tế đã nhập.
          </label>
          <div className="count-submit-group">
            <button
              disabled={busy || importing || !valid}
              onClick={() => void act('lines')}
            >
              Lưu tạm
            </button>
            <button
              className="count-primary"
              disabled={busy || importing || !valid || !allCounted || !confirmed}
              aria-describedby={
                valid && (!allCounted || !confirmed)
                  ? 'count-submit-hint'
                  : undefined
              }
              onClick={() => void act('submit')}
            >
              Gửi kết quả
            </button>
          </div>
          {valid && !allCounted && !busy && !importing ? (
            <p id="count-submit-hint" className="count-submit-hint">
              Nhập đủ số đếm thực tế cho mọi dòng trước khi gửi kết quả.
            </p>
          ) : (
            valid &&
            !confirmed &&
            !busy &&
            !importing && (
              <p id="count-submit-hint" className="count-submit-hint">
                Đánh dấu xác nhận số đếm để gửi.
              </p>
            )
          )}
        </div>
      )}
    </InventoryPanel>
  )
}

/** Phụ tùng đang kinh doanh theo SKU (viết hoa), bỏ mã hàng lỗi "-M" như ô chọn phụ tùng của phiếu đầu kỳ. */
async function activeParts() {
  const parts = new Map<string, ProductOption>()
  for (let page = 0; page < 100; page++) {
    const { data } = await axiosClient.get<Page<ProductOption>>('/products', {
      params: { status: 'ACTIVE', page, size: 100 },
    })
    data.items
      .filter((part) => !isDamagedVariant(part))
      .forEach((part) => parts.set(part.sku.toUpperCase(), { id: part.id, sku: part.sku, partName: part.partName }))
    if ((page + 1) * 100 >= data.totalItems || data.items.length === 0) break
  }
  return parts
}

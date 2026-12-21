import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import FormDialog from '../../shared/ui/FormDialog'
import SearchableFilter from '../../shared/ui/SearchableFilter'
import { useInventoryData, inventoryError } from './api'
import { InventoryNotice } from './components'
import type { CountRequest, CountDto, CountList, CountRow } from './countApi'
import type { Page, StockRow } from './types'
import { today } from './presentation'
import axiosClient from '../../shared/api/axiosClient'
import { documentCode } from '../../shared/utils/documentCode'
import { categoryOptions, type Category } from '../catalog/api/searchProducts'
import './stock-count.css'
type Product = { id: number; sku: string; partName: string }
function monthEnd() {
  const d = new Date(),
    end = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  return [
    end.getFullYear(),
    String(end.getMonth() + 1).padStart(2, '0'),
    String(end.getDate()).padStart(2, '0'),
  ].join('-')
}
export function StockCountFormDialog({
  owner,
  storeId,
  requestId,
  onSaved,
  onClose,
}: {
  owner: boolean
  storeId?: number | null
  requestId?: number
  onSaved?: () => void
  onClose: () => void
}) {
  const navigate = useNavigate(),
    [warehouse, setWarehouse] = useState(String(storeId ?? '')),
    [scope, setScope] = useState('WHOLE'),
    [area, setArea] = useState(''),
    [reason, setReason] = useState(''),
    [countType, setType] = useState('CYCLE'),
    [date, setDate] = useState(today()),
    [query, setQuery] = useState<string | null>(null),
    [picked, setPicked] = useState<Product[]>([]),
    [groupId, setGroupId] = useState(''),
    [groupResult, setGroupResult] = useState<{ key: string; products?: Product[]; error?: string }>(),
    [countResult, setCountResult] = useState<{ store: number; opening: CountRow | null; active: CountRow[]; error?: string }>(),
    [lineResult, setLineResult] = useState<{ store: number; lines: Record<number, number[]>; error?: string }>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const lock = useRef(false),
    stores = useInventoryData<{ id: number; storeName: string }[]>(
      '/stock-count-requests/stores',
      {},
      0,
      owner,
    ),
    prefill = useInventoryData<CountRequest>(
      '/stock-counts/prefill',
      { requestId },
      0,
      !!requestId && !owner,
    ),
    source = prefill.data
  const opening = !owner && !requestId && countType === 'OPENING'
  const actualStore = source?.storeId ?? Number(warehouse)
  const actualScope = opening ? 'WHOLE' : (source?.scopeType ?? scope),
    actualArea = source?.scopeNote ?? area
  const groupKey = actualScope === 'GROUP' && groupId ? `${groupId}:${owner ? actualStore : ''}` : ''
  const currentGroup = groupKey && groupResult?.key === groupKey ? groupResult : undefined
  const groupProducts = currentGroup?.products ?? []
  const groupLoading = !!groupKey && !currentGroup
  const groupError = currentGroup?.error ?? ''
  const actualProducts =
      actualScope === 'GROUP'
        ? groupProducts.map((p) => p.id)
        : actualScope === 'PRODUCTS'
          ? source?.products.map((p) => p.productId) ?? picked.map((p) => p.id)
          : []
  const countEnabled = !owner && !!actualStore
  const currentCounts = countEnabled && countResult?.store === actualStore ? countResult : undefined
  const currentLines = lineResult?.store === actualStore ? lineResult : undefined
  const countCheckLoading = countEnabled && !currentCounts
  const countCheckError = currentCounts?.error || currentLines?.error || ''
  const countLines = currentLines?.lines ?? {}
  const openingCount = currentCounts?.opening ?? null
  const activeCounts = currentCounts?.active ?? []

  useEffect(() => {
    if (owner || !actualStore) return
    const controller = new AbortController()
    void (async () => {
      try {
        const rowsById = new Map<number, CountRow>()
        const fetchRows = async (params: Record<string, string | number>) => {
          const first = await axiosClient.get<CountList>('/stock-counts', {
            params: { storeId: actualStore, size: 100, page: 0, ...params },
            signal: controller.signal,
          })
          const rows = [...first.data.counts.items]
          const pages = Math.ceil(first.data.counts.totalItems / 100)
          const rest = await Promise.all(
            Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
              axiosClient.get<CountList>('/stock-counts', {
                params: { storeId: actualStore, size: 100, page: index + 1, ...params },
                signal: controller.signal,
              }),
            ),
          )
          rest.forEach((response) => rows.push(...response.data.counts.items))
          return rows
        }
        const [drafts, counting, awaiting, openingRows] = await Promise.all([
          fetchRows({ status: 'DRAFT' }),
          fetchRows({ status: 'COUNTING' }),
          fetchRows({ status: 'AWAITING_APPROVAL' }),
          fetchRows({ countType: 'OPENING' }),
        ])
        ;[...drafts, ...counting, ...awaiting, ...openingRows].forEach((row) => rowsById.set(row.id, row))
        const rows = [...rowsById.values()]
        const existingOpening = rows
          .filter((row) => row.countType === 'OPENING' && row.status !== 'CANCELLED')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
        const activeRows = rows.filter((row) =>
          ['DRAFT', 'COUNTING', 'AWAITING_APPROVAL'].includes(row.status),
        )
        if (controller.signal.aborted) return
        setCountResult({ store: actualStore, opening: existingOpening ?? null, active: activeRows })
      } catch (cause) {
        if (!controller.signal.aborted) setCountResult({ store: actualStore, opening: null, active: [], error: inventoryError(cause) })
      }
    })()
    return () => controller.abort()
  }, [owner, actualStore])
  // R-10: chỉ đọc chi tiết phiếu đang mở khi đã chọn phụ tùng (phạm vi theo phụ tùng / nhóm), mỗi phiếu đọc
  // một lần rồi nhớ lại; phạm vi toàn kho / theo khu đã so ở scopeConflicts nên không cần đọc dòng.
  const needsLineCheck = !owner && actualProducts.length > 0
  const missingCountIds = needsLineCheck
    ? activeCounts.filter((row) => !(row.id in countLines)).map((row) => row.id)
    : []
  const missingKey = missingCountIds.join(',')
  // Còn phiếu chưa đọc dòng thì chưa biết có trùng phụ tùng hay không: khóa nút tạo cho đến khi đọc xong.
  const lineCheckLoading = !!missingKey && !countCheckError
  useEffect(() => {
    if (!missingKey) return
    const controller = new AbortController()
    void Promise.all(
      missingKey.split(',').map((id) =>
        axiosClient.get<CountDto>(`/stock-counts/${id}`, {
          signal: controller.signal,
        }),
      ),
    )
      .then((details) => {
        if (controller.signal.aborted) return
        setLineResult((previous) => {
          const next = { ...(previous?.store === actualStore ? previous.lines : {}) }
          details.forEach(({ data }) => {
            next[data.id] = data.lines.map((line) => line.productId)
          })
          return { store: actualStore, lines: next }
        })
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setLineResult((previous) => ({
          store: actualStore,
          lines: previous?.store === actualStore ? previous.lines : {},
          error: inventoryError(cause),
        }))
      })
    return () => controller.abort()
  }, [missingKey, actualStore])
  const duplicateProducts: Record<number, string[]> = {}
  activeCounts.forEach((row) => {
    const code = 'KK-' + String(row.id).padStart(4, '0')
    new Set(countLines[row.id] ?? []).forEach((productId) => {
      duplicateProducts[productId] = [...(duplicateProducts[productId] ?? []), code]
    })
  })
  const duplicateSelection = actualProducts.flatMap((productId) =>
    (duplicateProducts[productId] ?? []).map((code) => ({ productId, code })),
  )
  const scopeConflicts = activeCounts.filter((row) => {
    if (actualScope === 'WHOLE') return true
    if (actualScope === 'AREA')
      return row.scopeType === 'WHOLE' || (row.scopeType === 'AREA' && row.scopeNote === actualArea)
    return false
  })
  const selectedProducts = new Map<number, string>([
    ...(source?.products.map((product) => [product.productId, product.sku] as const) ?? []),
    ...picked.map((product) => [product.id, product.sku] as const),
    ...groupProducts.map((product) => [product.id, product.sku] as const),
  ])
  const openingPending =
    openingCount != null &&
    ['DRAFT', 'COUNTING', 'AWAITING_APPROVAL'].includes(openingCount.status)
  const openingBlocked = !requestId && !!openingCount && (opening || openingPending)
  const areas = useInventoryData<string[]>(
      '/inventory/stock/storage-areas',
      { storeId: owner ? warehouse : undefined },
      0,
      actualScope === 'AREA' && !!actualStore,
    ),
    products = useInventoryData<Page<Product>>(
      '/products',
      { q: query?.trim(), status: 'ACTIVE', size: 20 },
      0,
      actualScope === 'PRODUCTS' && !source && query !== null,
    )
  const categories = useInventoryData<Category[]>('/part-categories')
  const productOptions =
    products.data?.items.filter((p) => !actualProducts.includes(p.id)) ?? []
  useEffect(() => {
    if (!groupKey) return
    const controller = new AbortController()
    void (async () => {
      try {
        const params = {
          categoryId: groupId,
          storeId: owner ? actualStore : undefined,
          includeZero: true,
          size: 100,
        }
        const first = await axiosClient.get<Page<StockRow>>('/inventory/stock', {
          params: { ...params, page: 0 },
          signal: controller.signal,
        })
        const pages = Math.ceil(first.data.totalItems / 100)
        const remaining = await Promise.all(
          Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
            axiosClient.get<Page<StockRow>>('/inventory/stock', {
              params: { ...params, page: index + 1 },
              signal: controller.signal,
            }),
          ),
        )
        if (!controller.signal.aborted)
          setGroupResult({ key: groupKey, products:
            [
              ...new Map(
                  [...first.data.items, ...remaining.flatMap((response) => response.data.items)]
                  .map((row) => [
                    row.productId,
                    {
                      id: row.productId,
                      sku: row.sku,
                      partName: row.partName,
                    },
                  ]),
              ).values(),
            ],
          })
      } catch (e) {
        if (!controller.signal.aborted) setGroupResult({ key: groupKey, error: inventoryError(e) })
      }
    })()
    return () => controller.abort()
  }, [groupKey, groupId, owner, actualStore])
  const valid =
    !!actualStore &&
    (!requestId || !!source) &&
    (!owner || !!reason.trim()) &&
    new Set(actualProducts).size === actualProducts.length &&
    (actualScope !== 'AREA' || !!actualArea.trim()) &&
    (actualScope !== 'PRODUCTS' || actualProducts.length > 0) &&
    (actualScope !== 'GROUP' || (!!groupId && groupProducts.length > 0 && !groupLoading)) &&
    !!date &&
    (owner || date <= monthEnd()) &&
    (owner || (!!actualStore && !countCheckLoading && !lineCheckLoading && !countCheckError)) &&
    (owner || duplicateSelection.length === 0) &&
    (owner || scopeConflicts.length === 0) &&
    !openingBlocked
  async function save() {
    if (lock.current || !valid) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const body = {
        scopeType: actualScope === 'GROUP' ? 'PRODUCTS' : actualScope,
        scopeNote: actualScope === 'AREA' ? actualArea : undefined,
        productIds:
          actualScope === 'PRODUCTS' || actualScope === 'GROUP'
            ? actualProducts
            : undefined,
      }
      const r = await axiosClient.post<CountDto>(
        owner ? '/stock-count-requests' : '/stock-counts',
        owner
          ? { ...body, storeId: actualStore, reason: reason.trim() }
          : {
              ...body,
              countType: requestId ? 'CYCLE' : countType,
              countDate: date,
              stockCountRequestId: requestId,
            },
      )
      onSaved?.()
      onClose()
      if (!owner) navigate('/stock-counts/' + r.data.id)
    } catch (e) {
      setError(inventoryError(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <FormDialog
      title={owner ? 'Yêu cầu kiểm kê' : 'Tạo phiếu kiểm kê'}
      formId="count-create"
      submitLabel={owner ? 'Gửi yêu cầu' : 'Tạo phiếu'}
      busy={busy}
      submitDisabled={!valid || prefill.loading || !!prefill.error}
      onClose={onClose}
    >
      <form
        id="count-create"
        className="count-form"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <InventoryNotice
          loading={stores.loading || prefill.loading}
          error={error || stores.error || prefill.error}
        />
        {!owner && (countCheckLoading || lineCheckLoading) && <p role="status">Kiểm tra phiếu kiểm kê đang mở…</p>}
        {!owner && countCheckError && (
          <p role="alert">Chưa kiểm tra được phiếu đang mở. Tải lại hoặc thử lại trước khi tạo: {countCheckError}</p>
        )}
        {duplicateSelection.length > 0 && (
          <p role="alert">
            Phụ tùng đã có trong phiếu đang mở:{' '}
            {duplicateSelection.map(({ productId, code }, index) => {
              return <span key={`${productId}-${code}`}>{index > 0 ? ', ' : ''}{selectedProducts.get(productId) ?? `Phụ tùng #${productId}`} · {code}</span>
            })}
          </p>
        )}
        {scopeConflicts.length > 0 && (
          <p role="alert">
            Phạm vi này đang trùng phiếu kiểm kê đang mở: {scopeConflicts.map((row) => 'KK-' + String(row.id).padStart(4, '0')).join(', ')}. Vui lòng xử lý phiếu đó trước.
          </p>
        )}
        {openingBlocked && openingCount && (
          <p role="alert">
            {openingPending
              ? `Phiếu tồn đầu kỳ KK-${String(openingCount.id).padStart(4, '0')} chưa hoàn tất; cần xử lý xong trước khi tạo phiếu kiểm kê.`
              : `Kho này đã có phiếu tồn đầu kỳ KK-${String(openingCount.id).padStart(4, '0')}; không thể tạo thêm phiếu tồn đầu kỳ.`}
          </p>
        )}
        <fieldset disabled={busy}>
          {owner && (
            <label>
              Kho cần kiểm
              <select
                aria-label="Kho cần kiểm"
                required
                value={warehouse}
                onChange={(e) => {
                  setWarehouse(e.target.value)
                  setArea('')
                  setPicked([])
                }}
              >
                <option value="">Chọn kho</option>
                {stores.data?.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.storeName}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!owner && (
            <>
              <label>
                Loại kiểm kê
                <select
                  disabled={!!requestId}
                  value={requestId ? 'CYCLE' : countType}
                  onChange={(e) => setType(e.target.value)}
                >
                  <option value="CYCLE">Định kỳ</option>
                  <option value="YEAR_END">Cuối năm</option>
                  {!requestId && <option value="OPENING">Đầu kỳ</option>}
                </select>
              </label>
              <label>
                Ngày kiểm
                <input
                  required
                  type="date"
                  max={monthEnd()}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
            </>
          )}
          {source && (
            <p>
              Yêu cầu {documentCode('YCKK', source.id)} · {source.storeName} ·{' '}
              {source.reason}
            </p>
          )}
          {opening && (
            <p>
              Kiểm kê đầu kỳ áp dụng cho toàn kho chưa phát sinh biến động
              tồn và chưa có phiếu kiểm kê đang mở.
            </p>
          )}
          <label>
            Phạm vi
            <select
              disabled={opening || !!source}
              value={actualScope}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="WHOLE">Toàn kho</option>
              <option value="AREA">Khu vực</option>
              <option value="GROUP">Một nhóm phụ tùng</option>
              <option value="PRODUCTS">Một số phụ tùng</option>
            </select>
          </label>
          {actualScope === 'AREA' && (
            <label>
              Khu vực
              <select
                required
                disabled={!!source || areas.loading || !areas.data?.length}
                value={actualArea}
                onChange={(e) => setArea(e.target.value)}
              >
                <option value="">
                  {areas.loading ? 'Đang tải khu vực…' : 'Chọn khu vực trong kho'}
                </option>
                {areas.data?.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              {areas.error ? (
                <small role="alert">{areas.error}</small>
              ) : areas.data && !areas.data.length ? (
                <small>Kho chưa có khu vực được khai báo cho hàng tồn.</small>
              ) : null}
            </label>
          )}
          {actualScope === 'PRODUCTS' &&
            (source ? (
              <ul>
                {source.products.map((p) => (
                  <li key={p.productId}>
                    {p.sku} · {p.partName}
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <div className="count-product-picker">
                  <span>Tìm phụ tùng</span>
                  <SearchableFilter
                    label="Tìm phụ tùng"
                    searchPlaceholder="Tìm theo tên hoặc SKU…"
                    value=""
                    options={productOptions.map((p) => ({
                      value: String(p.id),
                      label: p.sku + ' · ' + p.partName,
                    }))}
                    onSearch={setQuery}
                    loading={products.loading}
                    error={products.error}
                    disabled={busy}
                    onChange={(value) => {
                      const product = productOptions.find(
                        (p) => String(p.id) === value,
                      )
                      if (product)
                        setPicked((v) =>
                          v.some((p) => p.id === product.id)
                            ? v
                            : [...v, product],
                        )
                    }}
                  />
                </div>
                <ul className="count-chips">
                  {picked.map((p) => (
                    <li key={p.id}>
                      {p.sku}
                      <button
                        type="button"
                        aria-label={'Bỏ ' + p.sku}
                        onClick={() =>
                          setPicked((v) => v.filter((x) => x.id !== p.id))
                        }
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ))}
          {actualScope === 'GROUP' && !source && (
            <div className="count-product-picker">
              <span>Nhóm phụ tùng</span>
              <SearchableFilter
                label="Chọn nhóm phụ tùng"
                searchPlaceholder="Tìm nhóm phụ tùng…"
                value={groupId}
                disabled={busy || categories.loading}
                options={categoryOptions(categories.data ?? []).map(
                  (category) => ({
                    value: String(category.id),
                    label: category.label ?? category.categoryName,
                  }),
                )}
                onChange={setGroupId}
              />
              {(groupLoading || groupError || categories.error) && (
                <small role={groupError || categories.error ? 'alert' : 'status'}>
                  {groupError || categories.error || 'Đang tải phụ tùng trong nhóm…'}
                </small>
              )}
              {!groupLoading && groupId && !groupError && groupProducts.length > 0 && (
                <small>{groupProducts.length} phụ tùng trong nhóm và nhóm con</small>
              )}
              {!groupLoading && groupId && !groupError && groupProducts.length === 0 && (
                <small role="alert">Nhóm này chưa có phụ tùng đang kinh doanh.</small>
              )}
            </div>
          )}
          {owner && (
            <label>
              Lý do
              <textarea
                required
                maxLength={255}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
        </fieldset>
        {!valid && !prefill.loading && !prefill.error && (
          <p className="mf-field-hint">
            {owner && !warehouse
              ? 'Chọn kho cần kiểm trước khi gửi yêu cầu.'
              : !owner && openingBlocked
                ? 'Kho đã có phiếu tồn đầu kỳ hoặc đang mở phiếu tồn đầu kỳ.'
                : !owner && scopeConflicts.length > 0
                  ? 'Phạm vi đang trùng với phiếu kiểm kê đang mở.'
                  : !owner && duplicateSelection.length > 0
                    ? 'Có phụ tùng đang nằm trong phiếu kiểm kê đang mở.'
                    : actualScope === 'PRODUCTS' && !actualProducts.length
                      ? 'Chọn ít nhất một phụ tùng để kiểm kê.'
                      : actualScope === 'AREA' && !actualArea.trim()
                        ? 'Chọn khu vực cần kiểm kê.'
                        : actualScope === 'GROUP' && !groupId
                          ? 'Chọn nhóm phụ tùng cần kiểm kê.'
                          : 'Điền đầy đủ thông tin bắt buộc để tiếp tục.'}
          </p>
        )}
      </form>
    </FormDialog>
  )
}

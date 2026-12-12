import { Link } from 'react-router-dom'
import { useInventoryData, useInventoryScope } from '../inventory/api'
import type { Page } from '../inventory/types'
import { useSearchBox } from '../../shared/hooks/useSearchBox'
import {
  FilterBar,
  FilterField,
  ListCard,
  ListPage,
  Pagination,
  StatusBadge,
} from '../../shared/ui/list'
import { formatDateTime, formatMoney } from '../../shared/utils/format'
import { Result } from './DocumentUi'
import {
  dateWindow,
  documentPath,
  documentStatus,
  documentStatusTone,
  documentTypes,
  isDocumentType,
  pageIndex,
} from './model'
import type { DocumentRow } from './types'

export default function DocumentSearchPage() {
  const {
    params,
    filter,
    setParams,
    owner,
    stores,
    storeId,
    warehouse,
    storesError,
  } = useInventoryScope()
  const defaults = dateWindow(7)
  const q = params.get('q') ?? ''
  const search = useSearchBox(q, (value) => filter({ q: value }, true))
  const numberSearch = /^#?\d+$/.test(q.trim())
  const rawType = params.get('type') ?? ''
  const type = isDocumentType(rawType) ? rawType : ''
  const from = params.get('from') ?? defaults.from
  const to = params.get('to') ?? defaults.to
  const dateError = from > to
  const ready = !!(q.trim() || type)
  const results = useInventoryData<Page<DocumentRow>>(
    '/documents',
    {
      q: q.trim(),
      type,
      from: numberSearch ? undefined : from,
      to: numberSearch ? undefined : to,
      storeId,
      page: pageIndex(params.get('page')),
      size: 20,
    },
    0,
    ready && !dateError,
  )
  return (
    <ListPage>
      <ListCard title={owner ? 'Chứng từ của chuỗi' : 'Chứng từ · ' + warehouse}>
        <FilterBar>
          <FilterField label="Số chứng từ hoặc đối tượng" grow>
            <input
              type="search"
              placeholder="Số chứng từ, tên khách hoặc nhà cung cấp"
              {...search}
            />
          </FilterField>
          <FilterField label="Loại chứng từ">
            <select
              value={type}
              onChange={(e) => filter({ type: e.target.value })}
            >
              <option value="">Mọi loại chứng từ</option>
              {Object.entries(documentTypes).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </FilterField>
          {owner && (
            <FilterField label="Cửa hàng">
              <select
                value={storeId}
                onChange={(e) => filter({ storeId: e.target.value })}
              >
                <option value="">Mọi cửa hàng</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.storeName}
                  </option>
                ))}
              </select>
            </FilterField>
          )}
          <FilterField label="Từ ngày">
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => filter({ from: e.target.value })}
            />
          </FilterField>
          <FilterField label="Đến ngày">
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => filter({ to: e.target.value })}
            />
          </FilterField>
          <div
            className="docs-actions"
            role="group"
            aria-label="Khoảng ngày nhanh"
          >
            {[
              [1, 'Hôm nay'],
              [7, '7 ngày'],
              [30, '30 ngày'],
            ].map(([days, label]) => {
              const range = dateWindow(Number(days))
              return (
                <button
                  type="button"
                  className="mf-btn mf-btn--secondary"
                  key={days}
                  aria-pressed={range.from === from && range.to === to}
                  onClick={() => filter(range)}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </FilterBar>
        {numberSearch && q.trim() && (
          <p className="docs-note" role="status">
            Đang tìm theo số, bỏ qua khoảng ngày.
          </p>
        )}
        {storesError && (
          <p role="alert" className="docs-muted">
            Không tải được danh sách cửa hàng.
          </p>
        )}
        {dateError && !numberSearch ? (
          <p className="docs-alert" role="alert">
            Từ ngày phải trước hoặc bằng đến ngày.
          </p>
        ) : !ready ? (
          <p className="docs-message">
            Gõ số chứng từ hoặc chọn một loại chứng từ để tra cứu.
          </p>
        ) : (
          <Result request={results}>
            {(data) => (
              <>
                <div className="mf-table-scroll">
                  <table
                    className="mf-table"
                    aria-label="Kết quả tra cứu chứng từ"
                  >
                    <thead>
                      <tr>
                        <th scope="col">Số chứng từ</th>
                        <th scope="col">Ngày</th>
                        {owner && <th scope="col">Cửa hàng</th>}
                        <th scope="col">Đối tượng</th>
                        <th scope="col" className="mf-num">
                          Giá trị
                        </th>
                        <th scope="col">Trạng thái</th>
                        <th scope="col">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((row) => (
                        <tr key={row.type + row.id}>
                          <td>
                            <Link to={documentPath(row.type, row.id)}>
                              {row.number}
                            </Link>
                            <small>{documentTypes[row.type]}</small>
                          </td>
                          <td>{formatDateTime(row.documentDate)}</td>
                          {owner && <td>{row.storeName}</td>}
                          <td>{row.partnerName || row.otherStoreName}</td>
                          <td className="mf-num">
                            {row.value != null ? formatMoney(row.value) : ''}
                          </td>
                          <td>
                            <StatusBadge
                              tone={documentStatusTone(row.type, row.status)}
                            >
                              {documentStatus(row.type, row.status)}
                            </StatusBadge>
                          </td>
                          <td>
                            <div className="mf-row-actions">
                              {row.printForms.length > 0 && (
                                <Link
                                  className="mf-btn mf-btn--sm mf-btn--secondary"
                                  aria-label={'In ' + row.number}
                                  to={documentPath(row.type, row.id) + '/print'}
                                >
                                  In
                                </Link>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!data.items.length && (
                        <tr>
                          <td colSpan={owner ? 7 : 6} className="mf-table-empty">
                            Không có chứng từ phù hợp.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  total={data.totalItems}
                  page={data.page}
                  size={data.size}
                  loading={false}
                  onPage={(page) =>
                    setParams((previous) => {
                      const next = new URLSearchParams(previous)
                      next.set('page', String(page))
                      return next
                    })
                  }
                />
              </>
            )}
          </Result>
        )}
      </ListCard>
    </ListPage>
  )
}

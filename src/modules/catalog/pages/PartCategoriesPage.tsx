/**
 * File: modules/catalog/pages/PartCategoriesPage.tsx
 * Loại: MÀN HÌNH — Quản lý nhóm phụ tùng.
 * Đường dẫn: /owner/categories, /branch-manager/categories.
 * Công dụng: Cây nhóm phụ tùng; mở/đóng nhóm con; tạo/sửa/đổi trạng thái. CategoryRow dựng mỗi dòng; khóa loại xe khi sửa nhóm con.
 */
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import { useEffect, useState, type FormEvent } from 'react'
import axiosClient from '../../../shared/api/axiosClient'
import FormDialog from '../../../shared/ui/FormDialog'
import { apiMessage } from '../../suppliers/supplierService'
import './part-categories.css'
import { matchesSearch } from '../../../shared/utils/searchText'
import {
  FilterBar,
  FilterField,
  ListCard,
  ListPage,
  StatusBadge,
} from '../../../shared/ui/list'
import SegmentTabs from '../../../shared/ui/SegmentTabs'
import {
  activeStatusTones,
  statusTone,
} from '../../../shared/labels/statusTones'
type Category = {
  id: number
  categoryName: string
  vehicleType: string
  parentId: number | null
  description: string | null
  productCount: number
  status: string
  children: Category[]
}
const types: Record<string, string> = {
  MOTORCYCLE: 'Xe máy',
  BICYCLE: 'Xe đạp',
  E_MOTORCYCLE: 'Xe máy điện',
  E_BICYCLE: 'Xe đạp điện',
}
const flatten = (rows: Category[]): Category[] =>
  rows.flatMap((row) => [row, ...flatten(row.children || [])])
/** PartCategoriesPage: Cây nhóm phụ tùng; mở/đóng nhóm con; tạo/sửa/đổi trạng thái. CategoryRow dựng mỗi dòng; khóa loại xe khi sửa nhóm con. */
export default function PartCategoriesPage() {
  const [rows, setRows] = useState<Category[]>([])
  const [counts, setCounts] = useState<Record<number, number>>({})
  const [tab, setTab] = useState('')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<number[]>([])
  const [editing, setEditing] = useState<Category | null | undefined>()
  const [parent, setParent] = useState<Category | null>(null)
  const [vehicle, setVehicle] = useState('MOTORCYCLE')
  const [description, setDescription] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [confirming, setConfirming] = useState<Category | null>(null)
  const [confirmError, setConfirmError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    axiosClient
      .get<Category[]>('/part-categories')
      .then((response) => {
        if (!active) return
        setRows(response.data)
        setLoading(false)
        setCounts(
          Object.fromEntries(
            flatten(response.data).map((row) => [row.id, row.productCount]),
          ),
        )
      })
      .catch((e) => {
        if (active) {
          setError(apiMessage(e))
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [revision])
  function launch(row: Category | null, ancestor: Category | null = null) {
    setEditing(row)
    setParent(ancestor)
    setVehicle(row?.vehicleType || ancestor?.vehicleType || tab || 'MOTORCYCLE')
    setDescription(!!row?.description)
    setFormError('')
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setFormError('')
    const payload = {
      categoryName: String(form.get('categoryName')).trim(),
      vehicleType: vehicle,
      parentId: parent?.id ?? editing?.parentId ?? null,
      description: form.get('description') || null,
    }
    try {
      if (editing)
        await axiosClient.put(`/part-categories/${editing.id}`, payload)
      else await axiosClient.post('/part-categories', payload)
      setEditing(undefined)
      setRevision((x) => x + 1)
    } catch (e) {
      setFormError(apiMessage(e))
    } finally {
      setBusy(false)
    }
  }
  async function toggle(row: Category) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await axiosClient.post(
        `/part-categories/${row.id}/${row.status === 'ACTIVE' ? 'deactivate' : 'activate'}`,
      )
      setConfirming(null)
      setRevision((x) => x + 1)
    } catch (e) {
      setConfirmError(apiMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const all = flatten(rows)
  const text = query.trim()
  const matches = (row: Category): boolean =>
    matchesSearch(query, row.categoryName) || row.children.some(matches)
  // Render child rows in one tbody so the table keeps valid HTML.
  function visibleRows(
    row: Category,
    depth = 0,
  ): { row: Category; depth: number }[] {
    if (!matches(row)) return []
    return [
      { row, depth },
      ...(open.includes(row.id) || text
        ? row.children.flatMap((child) => visibleRows(child, depth + 1))
        : []),
    ]
  }
  return (
    <ListPage>
      <ListCard
        title="Nhóm phụ tùng theo loại xe"
        actions={
          <button
            className="mf-btn mf-btn--primary"
            onClick={() => launch(null)}
          >
            ＋ Thêm nhóm phụ tùng
          </button>
        }
      >
        <SegmentTabs
          label="Lọc theo loại xe"
          value={tab}
          tabs={[['', 'Tất cả'], ...Object.entries(types)].map(
            ([key, label]) => ({
              value: key,
              label,
              count: all.filter((row) => !key || row.vehicleType === key)
                .length,
            }),
          )}
          onChange={setTab}
        />
        <FilterBar>
          <FilterField label="Tìm nhóm phụ tùng" grow>
            <input
              placeholder="Tìm tên nhóm hoặc nhóm con"
              aria-label="Tìm nhóm phụ tùng"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </FilterField>
        </FilterBar>
        {error && (
          <p className="category-message" role="alert">
            {error}
            <button onClick={() => setRevision((x) => x + 1)}>Thử lại</button>
          </p>
        )}
        {loading ? (
          <p className="category-message">Đang tải nhóm phụ tùng…</p>
        ) : (
          <div className="mf-table-scroll">
            <table className="mf-table">
              <thead>
                <tr>
                  <th>Tên nhóm</th>
                  <th>Loại xe</th>
                  <th className="category-count mf-num">Số phụ tùng</th>
                  <th>Trạng thái</th>
                  <th className="category-actions">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter((row) => !tab || row.vehicleType === tab)
                  .flatMap((row) => visibleRows(row))
                  .map(({ row, depth }) => {
                    return (
                      <CategoryRow
                        key={row.id}
                        row={row}
                        depth={depth}
                        expanded={open.includes(row.id) || !!text}
                        count={counts[row.id]}
                        busy={busy}
                        onExpand={() =>
                          setOpen((value) =>
                            value.includes(row.id)
                              ? value.filter((id) => id !== row.id)
                              : [...value, row.id],
                          )
                        }
                        onChild={() => launch(null, row)}
                        onEdit={() => launch(row)}
                        onToggle={() => {
                          setConfirmError('')
                          setConfirming(row)
                        }}
                      />
                    )
                  })}
                {!rows.filter(
                  (row) => (!tab || row.vehicleType === tab) && matches(row),
                ).length && (
                  <tr>
                    <td colSpan={5} className="mf-table-empty">
                      Không tìm thấy nhóm phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </ListCard>
      {editing !== undefined && (
        <FormDialog
          busy={busy}
          title={
            editing
              ? 'Sửa nhóm phụ tùng'
              : parent
                ? 'Thêm nhóm con'
                : 'Thêm nhóm phụ tùng'
          }
          formId="category-form"
          submitLabel={
            busy ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Thêm nhóm'
          }
          onClose={() => {
            if (!busy) setEditing(undefined)
          }}
        >
          <form id="category-form" className="category-form" onSubmit={save}>
            <fieldset disabled={busy}>
              <legend>
                Loại xe <b>*</b>
              </legend>
              <div className="category-radio-grid">
                {Object.entries(types).map(([key, label]) => (
                  <label
                    key={key}
                    className={vehicle === key ? 'selected' : ''}
                  >
                    <input
                      type="radio"
                      name="vehicleType"
                      value={key}
                      checked={vehicle === key}
                      disabled={!!parent || editing?.parentId != null}
                      onChange={() => setVehicle(key)}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {parent && (
                <p>
                  Nhóm cha: <strong>{parent.categoryName}</strong>
                </p>
              )}
              <label className="category-name-field">
                Tên nhóm <b>*</b>
                <input
                  name="categoryName"
                  required
                  maxLength={100}
                  defaultValue={editing?.categoryName}
                />
              </label>
              {description ? (
                <label className="category-name-field">
                  Mô tả
                  <textarea
                    name="description"
                    maxLength={500}
                    rows={3}
                    defaultValue={editing?.description || ''}
                  />
                </label>
              ) : (
                <button
                  type="button"
                  className="category-description"
                  onClick={() => setDescription(true)}
                >
                  ＋ Thêm mô tả
                </button>
              )}
            </fieldset>
            {formError && <p role="alert">{formError}</p>}
          </form>
        </FormDialog>
      )}
      {confirming && (
        <ConfirmDialog
          title={
            confirming.status === 'ACTIVE'
              ? 'Ngừng dùng nhóm ' + confirming.categoryName + '?'
              : 'Dùng lại nhóm ' + confirming.categoryName + '?'
          }
          confirmLabel={
            confirming.status === 'ACTIVE' ? 'Ngừng dùng' : 'Dùng lại'
          }
          danger={confirming.status === 'ACTIVE'}
          onCancel={() => setConfirming(null)}
          onConfirm={() => toggle(confirming)}
          message={
            <div className="category-confirm-content">
              {confirming.status === 'ACTIVE' ? (
                <>
                  <p>⊘ Không chọn được nhóm này cho phụ tùng mới.</p>
                  <p>
                    ◇{' '}
                    {counts[confirming.id] != null
                      ? counts[confirming.id] + ' phụ tùng đang thuộc nhóm'
                      : 'Phụ tùng đang thuộc nhóm'}{' '}
                    giữ nguyên nhóm, vẫn bán và nhập bình thường.
                  </p>
                  <p>↻ Có thể bấm “Dùng lại” bất cứ lúc nào.</p>
                </>
              ) : (
                <p>Nhóm sẽ được mở lại để chọn cho phụ tùng.</p>
              )}
              {confirmError && <p role="alert">{confirmError}</p>}
            </div>
          }
        />
      )}
    </ListPage>
  )
}
/** CategoryRow: Hiển thị một dòng nhóm phụ tùng, nút mở nhóm con và các thao tác quản lý. */
function CategoryRow({
  row,
  depth,
  expanded,
  count,
  busy,
  onExpand,
  onChild,
  onEdit,
  onToggle,
}: {
  row: Category
  depth: number
  expanded: boolean
  count: number | undefined
  busy: boolean
  onExpand: () => void
  onChild: () => void
  onEdit: () => void
  onToggle: () => void
}) {
  return (
    <tr>
      <td>
        <div className="category-name" style={{ paddingLeft: depth * 26 }}>
          {row.children.length ? (
            <button
              className="category-expand"
              aria-label={`${expanded ? 'Thu gọn' : 'Mở rộng'} ${row.categoryName}`}
              aria-expanded={expanded}
              onClick={onExpand}
            >
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m9 5 7 7-7 7" />
              </svg>
            </button>
          ) : (
            <span className="category-leaf" />
          )}
          <strong>{row.categoryName}</strong>
          {!!row.children.length && (
            <small>{row.children.length} nhóm con</small>
          )}
        </div>
      </td>
      <td>{types[row.vehicleType] || row.vehicleType}</td>
      <td className="category-count mf-num">{count ?? '—'}</td>
      <td>
        <StatusBadge tone={statusTone(activeStatusTones, row.status)}>
          {row.status === 'ACTIVE' ? 'Đang dùng' : 'Ngừng dùng'}
        </StatusBadge>
      </td>
      <td className="category-actions">
        <div className="mf-row-actions">
          <button
            type="button"
            className="mf-btn mf-btn--sm mf-btn--secondary"
            disabled={busy || row.status !== 'ACTIVE'}
            onClick={onChild}
          >
            ＋ Nhóm con
          </button>
          <button
            type="button"
            className="mf-btn mf-btn--sm mf-btn--secondary"
            disabled={busy}
            onClick={onEdit}
          >
            Sửa
          </button>
          <button
            type="button"
            className={
              'mf-btn mf-btn--sm ' +
              (row.status === 'ACTIVE' ? 'mf-btn--danger' : 'mf-btn--secondary')
            }
            disabled={busy}
            onClick={onToggle}
          >
            {row.status === 'ACTIVE' ? 'Ngừng dùng' : 'Mở lại'}
          </button>
        </div>
      </td>
    </tr>
  )
}

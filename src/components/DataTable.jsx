import { useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { ArrowDown, ArrowUp, Columns3, Edit3, Receipt, Trash2 } from "lucide-react"
import {
  computeDurationText,
  daysUntil,
  displayDate,
  isValidBusinessDate,
  normalizeDateValue,
  todayDateString,
} from "../lib/dates"
import { calculateBalanceAmount, formatINR, formatNumberIN } from "../lib/templates"
import { getOptionTone } from "../lib/tones"
import { CustomSelect } from "./CustomSelect"

function HighlightText({ text, query }) {
  const str = String(text ?? "")
  if (!query || !query.trim()) return <>{str}</>
  const q = query.trim()
  const idx = str.toLowerCase().indexOf(q.toLowerCase())
  if (idx < 0) return <>{str}</>
  return (
    <>
      {str.slice(0, idx)}
      <mark className="search-hit">{str.slice(idx, idx + q.length)}</mark>
      {str.slice(idx + q.length)}
    </>
  )
}

function getRowBorderTone(row, template, today, columns) {
  if (template === "payments" || template === "finance") {
    const bal = calculateBalanceAmount(row, columns) ??
      (row["Balance Amount"] !== undefined && row["Balance Amount"] !== ""
        ? Number(row["Balance Amount"])
        : (Number(row["Total Amount"]) || 0) - (Number(row["Received Amount"]) || 0))
    if (bal === 0) return "teal"
    const due = daysUntil(row["Next Payment Date"] || row["Due Date"])
    if (due !== null && due < 0) return "red"
    if (due !== null && due <= 7) return "amber"
    return "indigo"
  }
  if (template === "projects") {
    return getOptionTone(row.Status)
  }
  if (template === "leads") {
    const fDate = normalizeDateValue(row["Follow-up Date"])
    const isOpen = !["Won", "Lost"].includes(String(row.Stage || ""))
    if (isOpen && isValidBusinessDate(fDate) && fDate <= today) return "red"
    return getOptionTone(row.Stage)
  }
  return "indigo"
}

export function DataTable({
  template,
  accent,
  columns,
  rows,
  search,
  sort,
  onSortChange,
  onEdit,
  onDelete,
  onReceipt,
  onInlineDropdown,
  onBulkUpdate,
  onBulkDelete,
  busyRowId,
  hiddenCols,
  onToggleColumn,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}) {
  const [colsOpen, setColsOpen] = useState(false)
  const [mobileViewport, setMobileViewport] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 767.98px)").matches,
  )
  const today = todayDateString()

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767.98px)")
    const updateViewport = () => setMobileViewport(media.matches)
    updateViewport()
    if (media.addEventListener) media.addEventListener("change", updateViewport)
    else media.addListener(updateViewport)
    return () => {
      if (media.removeEventListener) media.removeEventListener("change", updateViewport)
      else media.removeListener(updateViewport)
    }
  }, [])

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.includes(c.name)),
    [columns, hiddenCols],
  )

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return rows.slice(start, start + pageSize)
  }, [rows, safePage, pageSize])

  const allPageSelected = pagedRows.length > 0 && pagedRows.every((r) => selectedIds.includes(String(r.ID)))
  const statusColumnName =
    template === "projects" ? "Status" : template === "leads" ? "Stage" : null
  const hasVisibleStatus = statusColumnName && visibleColumns.some((col) => col.name === statusColumnName)

  const bulkDropdownCol = useMemo(() => {
    if (template === "projects") return columns.find((c) => c.name === "Status" && c.type === "dropdown")
    if (template === "leads") return columns.find((c) => c.name === "Stage" && c.type === "dropdown")
    return columns.find((c) => c.type === "dropdown")
  }, [template, columns])

  function handleHeaderSort(colName) {
    if (sort.column === colName) {
      onSortChange({ column: colName, dir: sort.dir === "asc" ? "desc" : "asc" })
    } else {
      onSortChange({ column: colName, dir: "asc" })
    }
  }

  const columnPopover = colsOpen && (
    <div className="col-vis-popover" role="dialog" aria-label="Toggle columns">
      <div className="fp-head">
        <strong>Visible Columns</strong>
        <button type="button" onClick={() => setColsOpen(false)}>
          Done
        </button>
      </div>
      <div className="fp-check-list">
        {columns.map((c) => {
          const visible = !hiddenCols.includes(c.name)
          return (
            <label className="fp-check-item" key={c.name}>
              <input
                type="checkbox"
                checked={visible}
                disabled={visible && visibleColumns.length <= 1}
                onChange={() => onToggleColumn(c.name)}
              />
              <span>{c.name}</span>
            </label>
          )
        })}
      </div>
    </div>
  )

  return (
    <div className="data-table-shell">
      {/* Table Controls: Bulk Actions + Columns Visibility */}
      <div className="table-subbar">
        {selectedIds.length > 0 ? (
          <div className="bulk-bar">
            <span className="bulk-count">{selectedIds.length} selected</span>
            {bulkDropdownCol && (
              <CustomSelect
                compact
                placeholder={`Set ${bulkDropdownCol.name}…`}
                value=""
                showBadges
                options={bulkDropdownCol.options || []}
                optionColors={bulkDropdownCol.optionColors}
                onChange={(val) => onBulkUpdate(bulkDropdownCol.name, val)}
                ariaLabel={`Bulk change ${bulkDropdownCol.name}`}
              />
            )}
            <button type="button" className="grad-btn danger compact-btn" onClick={onBulkDelete}>
              <Trash2 size={14} aria-hidden="true" /> Delete selected
            </button>
          </div>
        ) : (
          <span className="table-hint">Click any column header to sort</span>
        )}

        <div className="col-vis-anchor">
          <button
            type="button"
            className="glass-btn compact-btn"
            onClick={() => setColsOpen((v) => !v)}
            aria-expanded={colsOpen}
          >
            <Columns3 size={14} aria-hidden="true" /> Columns
          </button>
          {colsOpen && !mobileViewport && columnPopover}
        </div>
        {colsOpen && mobileViewport && createPortal(columnPopover, document.body)}
      </div>

      {/* Data Grid */}
      <div className="table-wrap">
        <table className={`glass-table accent-${accent}`}>
          <thead>
            <tr>
              <th className="th-check">
                <input
                  type="checkbox"
                  aria-label="Select all rows on page"
                  checked={allPageSelected}
                  onChange={() => onToggleSelectAll(pagedRows.map((r) => String(r.ID)))}
                />
              </th>
              {visibleColumns.map((col) => {
                const isSorted = sort.column === col.name
                return (
                  <th key={col.name}>
                    <button
                      type="button"
                      className={`th-sort-btn ${isSorted ? "sorted" : ""}`}
                      onClick={() => handleHeaderSort(col.name)}
                    >
                      <span>{col.name}</span>
                      {isSorted && (sort.dir === "asc" ? <ArrowUp size={13} /> : <ArrowDown size={13} />)}
                    </button>
                  </th>
                )
              })}
              <th className="th-actions">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {pagedRows.map((row) => {
              const id = String(row.ID)
              const checked = selectedIds.includes(id)
              const borderTone = getRowBorderTone(row, template, today, columns)
              const isPaid = ["payments", "finance"].includes(template) && borderTone === "teal"
              const isBusy = busyRowId === id

              return (
                <tr
                  key={id}
                  className={`row-tone-${borderTone} ${isPaid ? "paid-row" : ""} ${checked ? "selected-row" : ""} ${hasVisibleStatus ? "has-status" : ""}`}
                >
                  <td className="td-check" data-label="Select">
                    <input
                      type="checkbox"
                      aria-label={`Select row ${id}`}
                      checked={checked}
                      onChange={() => onToggleSelect(id)}
                    />
                  </td>
                  {visibleColumns.map((col, colIdx) => (
                    <td
                      key={col.name}
                      className={`td-data ${colIdx === 0 ? "td-primary" : ""} ${col.name === statusColumnName ? "td-status" : ""}`}
                      data-label={col.name}
                    >
                      {renderCell({
                        col,
                        colIdx,
                        row,
                        columns,
                        template,
                        today,
                        search,
                        isBusy,
                        onInlineDropdown: (val) => onInlineDropdown(row, col.name, val),
                      })}
                    </td>
                  ))}
                  <td className="td-actions" data-label="Actions">
                    <label className="mobile-row-select" aria-label={`Select row ${id}`}>
                      <input
                        type="checkbox"
                        aria-label={`Select row ${id}`}
                        checked={checked}
                        onChange={() => onToggleSelect(id)}
                      />
                    </label>
                    <div className="row-actions">
                      {template === "paymentHistory" && (
                        <button
                          type="button"
                          className="row-icon-btn"
                          aria-label="Download payment receipt"
                          title="Download receipt"
                          onClick={() => onReceipt(row)}
                        >
                          <Receipt size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="row-icon-btn edit"
                        aria-label="Edit row"
                        title="Edit"
                        onClick={() => onEdit(row)}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        className="row-icon-btn delete"
                        aria-label="Delete row"
                        title="Delete"
                        onClick={() => onDelete(row)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="pagination-footer">
        <div className="page-size-wrap">
          <span>Rows per page</span>
          <CustomSelect
            compact
            value={String(pageSize)}
            options={["10", "25", "50", "100"]}
            onChange={(val) => onPageSizeChange(Number(val))}
            ariaLabel="Rows per page"
          />
        </div>

        <div className="page-numbers">
          <button
            type="button"
            className="page-btn"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
          >
            Previous
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
            .map((p, idx, arr) => {
              const prev = arr[idx - 1]
              return (
                <span key={p} className="page-btn-group">
                  {prev && p - prev > 1 && <span className="page-ellipsis">…</span>}
                  <button
                    type="button"
                    className={`page-btn ${p === safePage ? "active" : ""}`}
                    onClick={() => onPageChange(p)}
                  >
                    {p}
                  </button>
                </span>
              )
            })}
          <span className="mobile-page-summary">
            Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
          </span>
          <button
            type="button"
            className="page-btn"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  )
}

function renderCell({ col, colIdx, row, columns, template, today, search, isBusy, onInlineDropdown }) {
  const value = row[col.name]

  if (template === "payments" && col.name === "Balance Amount") {
    const bal = calculateBalanceAmount(row, columns) ??
      (value !== undefined && value !== ""
        ? Number(value)
        : (Number(row["Total Amount"]) || 0) - (Number(row["Received Amount"]) || 0))
    return <strong className="money-strong">{formatINR(bal)}</strong>
  }

  if (col.name === "Balance Amount") {
    const balance = calculateBalanceAmount(row, columns)
    if (balance !== null) return <strong className="money-strong">{formatINR(balance)}</strong>
  }

  if (["payments", "finance"].includes(template) && ["Next Payment Date", "Due Date"].includes(col.name)) {
    if (!value) return "—"
    const due = daysUntil(value)
    const tone = due !== null && due < 0 ? "red" : due !== null && due <= 7 ? "amber" : "slate"
    return <span className={`tone-pill tone-${tone}`}>{displayDate(value)}</span>
  }

  if (col.type === "dropdown") {
    return (
      <CustomSelect
        inlineBadge
        value={String(value || col.options?.[0] || "")}
        options={col.options || []}
        optionColors={col.optionColors}
        showBadges
        disabled={isBusy}
        onChange={onInlineDropdown}
        ariaLabel={`Change ${col.name}`}
      />
    )
  }

  if (template === "projects" && col.name === "Duration of Work") {
    const computed = computeDurationText(row["Start Date"], row["End Date"])
    return <span className="duration-value">{computed || value || "—"}</span>
  }

  if (template === "leads" && col.name === "Follow-up Date") {
    const date = normalizeDateValue(value)
    if (!date) return "—"
    const due = isValidBusinessDate(date) && date <= today && !["Won", "Lost"].includes(String(row.Stage || ""))
    return <span className={`tone-pill tone-${due ? "red" : "slate"}`}>{displayDate(date)}</span>
  }

  if (col.type === "currency") {
    return <span className="money-cell">{formatINR(value)}</span>
  }
  if (col.type === "number") {
    return formatNumberIN(value)
  }
  if (col.type === "date") {
    return displayDate(value)
  }
  if (col.type === "phone") {
    return value ? (
      <a className="phone-link" href={`tel:${String(value).replace(/\s+/g, "")}`}>
        <HighlightText text={value} query={search} />
      </a>
    ) : (
      "—"
    )
  }
  if (colIdx === 0) {
    return (
      <div className="primary-cell">
        <strong className="row-title">
          <HighlightText text={value || "—"} query={search} />
        </strong>
        <small className="row-id">#{String(row.ID || "").slice(-6)}</small>
      </div>
    )
  }
  return value !== undefined && value !== null && value !== "" ? (
    <HighlightText text={value} query={search} />
  ) : (
    "—"
  )
}

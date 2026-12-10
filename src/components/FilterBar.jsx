import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  Calendar,
  ChevronDown,
  Filter,
  Hash,
  Search,
  SlidersHorizontal,
  Type,
  X,
} from "lucide-react"
import { EMPTY_FILTERS, getQuickFilterDefs } from "../lib/filters"
import { getOptionTone } from "../lib/tones"
import { formatINR, formatNumberIN } from "../lib/templates"
import { CustomSelect } from "./CustomSelect"

const DATE_PRESETS = [
  { id: "today", label: "Today" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "next7", label: "Next 7 days" },
  { id: "thisWeek", label: "This week" },
  { id: "thisMonth", label: "This month" },
  { id: "lastMonth", label: "Last month" },
  { id: "overdue", label: "Overdue" },
]

const MONTHS = [
  { value: "01", label: "Jan" },
  { value: "02", label: "Feb" },
  { value: "03", label: "Mar" },
  { value: "04", label: "Apr" },
  { value: "05", label: "May" },
  { value: "06", label: "Jun" },
  { value: "07", label: "Jul" },
  { value: "08", label: "Aug" },
  { value: "09", label: "Sep" },
  { value: "10", label: "Oct" },
  { value: "11", label: "Nov" },
  { value: "12", label: "Dec" },
]

export function FilterBar({
  template,
  columns,
  allRows,
  filteredCount,
  search,
  onSearchChange,
  filters,
  onFiltersChange,
  sort,
  onSortChange,
  savedFilters,
  onSaveFilter,
  onApplySavedFilter,
  onDeleteSavedFilter,
  activeFilterCount,
}) {
  const [openChip, setOpenChip] = useState(null) // colName | null
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false)
  const [mobileSortOpen, setMobileSortOpen] = useState(false)
  const [savingPreset, setSavingPreset] = useState(false)
  const [presetName, setPresetName] = useState("")
  const barRef = useRef(null)

  const quickDefs = useMemo(() => getQuickFilterDefs(template), [template])

  useEffect(() => {
    if (!mobileSheetOpen && !mobileSortOpen) return
    window.dispatchEvent(new Event("bdm:close-selects"))
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [mobileSheetOpen, mobileSortOpen])

  useEffect(() => {
    if (!openChip) return
    const handleOut = (e) => {
      const inSelectPopover = e.target instanceof Element && e.target.closest(".mobile-select-popover")
      if (barRef.current && !barRef.current.contains(e.target) && !inSelectPopover) {
        setOpenChip(null)
      }
    }
    document.addEventListener("mousedown", handleOut)
    return () => document.removeEventListener("mousedown", handleOut)
  }, [openChip])

  // Compute numeric min/max bounds per numeric column for slider
  const numericBounds = useMemo(() => {
    const map = {}
    columns
      .filter((c) => c.type === "number" || c.type === "currency")
      .forEach((col) => {
        const vals = allRows.map((r) => Number(r[col.name]) || 0)
        const min = vals.length ? Math.min(0, ...vals) : 0
        const max = vals.length ? Math.max(100, ...vals) : 100
        map[col.name] = { min, max }
      })
    return map
  }, [columns, allRows])

  function toggleDropdownOption(colName, option) {
    const prev = filters.dropdowns?.[colName] || []
    const next = prev.includes(option) ? prev.filter((o) => o !== option) : [...prev, option]
    onFiltersChange({
      ...filters,
      dropdowns: { ...filters.dropdowns, [colName]: next },
    })
  }

  function setDropdownAll(colName, options) {
    onFiltersChange({
      ...filters,
      dropdowns: { ...filters.dropdowns, [colName]: [...options] },
    })
  }

  function clearDropdown(colName) {
    const copy = { ...filters.dropdowns }
    delete copy[colName]
    onFiltersChange({ ...filters, dropdowns: copy })
  }

  function setDateFilter(colName, patch) {
    onFiltersChange({
      ...filters,
      dates: { ...filters.dates, [colName]: patch },
    })
  }

  function clearDateFilter(colName) {
    const copy = { ...filters.dates }
    delete copy[colName]
    onFiltersChange({ ...filters, dates: copy })
  }

  function setRangeFilter(colName, patch) {
    const prev = filters.ranges?.[colName] || {}
    onFiltersChange({
      ...filters,
      ranges: { ...filters.ranges, [colName]: { ...prev, ...patch } },
    })
  }

  function clearRangeFilter(colName) {
    const copy = { ...filters.ranges }
    delete copy[colName]
    onFiltersChange({ ...filters, ranges: copy })
  }

  function setTextFilter(colName, val) {
    onFiltersChange({
      ...filters,
      texts: { ...filters.texts, [colName]: val },
    })
  }

  function toggleQuick(id) {
    const prev = filters.quick || []
    const next = prev.includes(id) ? prev.filter((q) => q !== id) : [...prev, id]
    onFiltersChange({ ...filters, quick: next })
  }

  function clearAll() {
    onSearchChange("")
    onFiltersChange(EMPTY_FILTERS)
  }

  // Build active removable chips list
  const activeChips = useMemo(() => {
    const list = []
    if (search.trim()) {
      list.push({
        key: "search",
        label: `Search: "${search.trim()}"`,
        tone: "indigo",
        onRemove: () => onSearchChange(""),
      })
    }
    Object.entries(filters.dropdowns || {}).forEach(([col, vals]) => {
      vals?.forEach((v) => {
        list.push({
          key: `dd-${col}-${v}`,
          label: `${col}: ${v}`,
          tone: "indigo",
          onRemove: () => toggleDropdownOption(col, v),
        })
      })
    })
    Object.entries(filters.dates || {}).forEach(([col, cfg]) => {
      if (!cfg?.preset && !cfg?.from && !cfg?.to) return
      const presetLabel = DATE_PRESETS.find((p) => p.id === cfg.preset)?.label
      const text = presetLabel || `${cfg.from || "…"} → ${cfg.to || "…"}`
      list.push({
        key: `dt-${col}`,
        label: `${col}: ${text}`,
        tone: "indigo",
        onRemove: () => clearDateFilter(col),
      })
    })
    Object.entries(filters.ranges || {}).forEach(([col, cfg]) => {
      if ((cfg?.min === undefined || cfg?.min === "") && (cfg?.max === undefined || cfg?.max === "")) return
      const colObj = columns.find((c) => c.name === col)
      const fmt = (n) => (colObj?.type === "currency" ? formatINR(n) : formatNumberIN(n))
      const text = `${cfg.min !== "" && cfg.min !== undefined ? fmt(cfg.min) : "0"} – ${
        cfg.max !== "" && cfg.max !== undefined ? fmt(cfg.max) : "∞"
      }`
      list.push({
        key: `rg-${col}`,
        label: `${col}: ${text}`,
        tone: "indigo",
        onRemove: () => clearRangeFilter(col),
      })
    })
    Object.entries(filters.texts || {}).forEach(([col, val]) => {
      if (!val?.trim()) return
      list.push({
        key: `tx-${col}`,
        label: `${col} ~ "${val.trim()}"`,
        tone: "indigo",
        onRemove: () => setTextFilter(col, ""),
      })
    })
    ;(filters.quick || []).forEach((qId) => {
      const def = quickDefs.find((d) => d.id === qId)
      if (def) {
        list.push({
          key: `qk-${qId}`,
          label: def.label,
          tone: "indigo",
          onRemove: () => toggleQuick(qId),
        })
      }
    })
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filters, columns, quickDefs])

  function handleSavePresetSubmit(e) {
    e.preventDefault()
    if (!presetName.trim()) return
    onSaveFilter(presetName.trim())
    setPresetName("")
    setSavingPreset(false)
  }

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 6 }, (_, i) => ({
    value: String(currentYear - 2 + i),
    label: String(currentYear - 2 + i),
  }))

  const renderFilterControls = () => (
    <>
      {/* Column Filter Chips */}
      <div className="filter-chips-wrap">
        {columns.map((col) => {
          const isOpen = openChip === col.name
          const ddVals = filters.dropdowns?.[col.name] || []
          const dtCfg = filters.dates?.[col.name]
          const rgCfg = filters.ranges?.[col.name]
          const txVal = filters.texts?.[col.name] || ""

          const isActive =
            ddVals.length > 0 ||
            Boolean(dtCfg?.preset || dtCfg?.from || dtCfg?.to) ||
            Boolean((rgCfg?.min !== undefined && rgCfg?.min !== "") || (rgCfg?.max !== undefined && rgCfg?.max !== "")) ||
            Boolean(txVal.trim())

          const Icon =
            col.type === "date"
              ? Calendar
              : col.type === "number" || col.type === "currency"
                ? Hash
                : col.type === "dropdown"
                  ? Filter
                  : Type

          return (
            <div className="filter-chip-anchor" key={col.name}>
              <button
                type="button"
                className={`col-filter-chip ${isActive ? "active" : ""} ${isOpen ? "open" : ""}`}
                onClick={() => setOpenChip(isOpen ? null : col.name)}
              >
                <Icon size={13} aria-hidden="true" />
                <span>{col.name}</span>
                {ddVals.length > 0 && <em className="chip-badge">{ddVals.length}</em>}
                <ChevronDown size={13} aria-hidden="true" />
              </button>

              {isOpen && (
                <div className="filter-popover" role="dialog" aria-label={`Filter ${col.name}`}>
                  {col.type === "dropdown" && (
                    <div className="fp-section">
                      <div className="fp-head">
                        <strong>{col.name}</strong>
                        <div className="fp-head-actions">
                          <button type="button" onClick={() => setDropdownAll(col.name, col.options || [])}>
                            Select all
                          </button>
                          <button type="button" onClick={() => clearDropdown(col.name)}>
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="fp-check-list">
                        {(col.options || []).map((opt) => {
                          const checked = ddVals.includes(opt)
                          const count = allRows.filter((r) => String(r[col.name] ?? "") === opt).length
                          return (
                            <label key={opt} className="fp-check-item">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleDropdownOption(col.name, opt)}
                              />
                              <span className={`tone-pill tone-${getOptionTone(opt)}`}>
                                <span className="badge-dot" aria-hidden="true" />
                                {opt}
                              </span>
                              <small className="fp-count">({count})</small>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {col.type === "date" && (
                    <div className="fp-section">
                      <div className="fp-head">
                        <strong>{col.name}</strong>
                        <button type="button" onClick={() => clearDateFilter(col.name)}>
                          Clear
                        </button>
                      </div>
                      <div className="fp-preset-grid">
                        {DATE_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className={`fp-preset-btn ${dtCfg?.preset === p.id ? "selected" : ""}`}
                            onClick={() => setDateFilter(col.name, { preset: p.id })}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <div className="fp-divider">Or pick Month / Year</div>
                      <div className="fp-month-year">
                        <CustomSelect
                          compact
                          placeholder="Month"
                          value={dtCfg?.month || ""}
                          options={MONTHS}
                          onChange={(m) => {
                            const y = dtCfg?.year || String(currentYear)
                            const lastDay = new Date(Number(y), Number(m), 0).getDate()
                            setDateFilter(col.name, {
                              preset: "custom",
                              month: m,
                              year: y,
                              from: `${y}-${m}-01`,
                              to: `${y}-${m}-${String(lastDay).padStart(2, "0")}`,
                            })
                          }}
                          ariaLabel="Filter month"
                        />
                        <CustomSelect
                          compact
                          placeholder="Year"
                          value={dtCfg?.year || ""}
                          options={years}
                          onChange={(y) => {
                            const m = dtCfg?.month
                            if (m) {
                              const lastDay = new Date(Number(y), Number(m), 0).getDate()
                              setDateFilter(col.name, {
                                preset: "custom",
                                month: m,
                                year: y,
                                from: `${y}-${m}-01`,
                                to: `${y}-${m}-${String(lastDay).padStart(2, "0")}`,
                              })
                            } else {
                              setDateFilter(col.name, {
                                preset: "custom",
                                year: y,
                                from: `${y}-01-01`,
                                to: `${y}-12-31`,
                              })
                            }
                          }}
                          ariaLabel="Filter year"
                        />
                      </div>
                      <div className="fp-divider">Custom range</div>
                      <div className="fp-date-inputs">
                        <input
                          type="date"
                          aria-label="From date"
                          value={dtCfg?.from || ""}
                          onChange={(e) =>
                            setDateFilter(col.name, {
                              ...dtCfg,
                              preset: "custom",
                              from: e.target.value,
                            })
                          }
                        />
                        <input
                          type="date"
                          aria-label="To date"
                          value={dtCfg?.to || ""}
                          onChange={(e) =>
                            setDateFilter(col.name, {
                              ...dtCfg,
                              preset: "custom",
                              to: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>
                  )}

                  {(col.type === "number" || col.type === "currency") && (
                    <div className="fp-section">
                      <div className="fp-head">
                        <strong>{col.name}</strong>
                        <button type="button" onClick={() => clearRangeFilter(col.name)}>
                          Clear
                        </button>
                      </div>
                      <div className="fp-range-inputs">
                        <input
                          type="number"
                          placeholder="Min"
                          value={rgCfg?.min ?? ""}
                          onChange={(e) => setRangeFilter(col.name, { min: e.target.value })}
                        />
                        <span>to</span>
                        <input
                          type="number"
                          placeholder="Max"
                          value={rgCfg?.max ?? ""}
                          onChange={(e) => setRangeFilter(col.name, { max: e.target.value })}
                        />
                      </div>
                      <input
                        type="range"
                        className="fp-slider"
                        min={numericBounds[col.name]?.min ?? 0}
                        max={numericBounds[col.name]?.max ?? 100}
                        value={rgCfg?.max !== undefined && rgCfg?.max !== "" ? rgCfg.max : numericBounds[col.name]?.max ?? 100}
                        onChange={(e) => setRangeFilter(col.name, { max: e.target.value })}
                        aria-label={`Max ${col.name}`}
                      />
                    </div>
                  )}

                  {(col.type === "text" || col.type === "phone") && (
                    <div className="fp-section">
                      <div className="fp-head">
                        <strong>{col.name} contains</strong>
                        <button type="button" onClick={() => setTextFilter(col.name, "")}>
                          Clear
                        </button>
                      </div>
                      <input
                        autoFocus
                        className="fp-text-input"
                        placeholder={`Filter ${col.name}…`}
                        value={txVal}
                        onChange={(e) => setTextFilter(col.name, e.target.value)}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {/* Sort By Dropdown */}
        <div className="sort-control-group">
          <CustomSelect
            compact
            placeholder="Sort by…"
            value={sort.column}
            options={[{ value: "", label: "Default order" }, ...columns.map((c) => ({ value: c.name, label: c.name }))]}
            onChange={(col) => onSortChange({ column: col, dir: sort.dir })}
            ariaLabel="Sort by column"
          />
          {sort.column && (
            <button
              type="button"
              className="sort-dir-btn"
              onClick={() => onSortChange({ ...sort, dir: sort.dir === "asc" ? "desc" : "asc" })}
              aria-label={`Sort ${sort.dir === "asc" ? "descending" : "ascending"}`}
              title={sort.dir === "asc" ? "Ascending" : "Descending"}
            >
              {sort.dir === "asc" ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
            </button>
          )}
        </div>
      </div>

      {/* Template Quick Filter Toggles */}
      {quickDefs.length > 0 && (
        <div className="quick-toggles-row">
          {quickDefs.map((q) => {
            const active = (filters.quick || []).includes(q.id)
            return (
              <button
                key={q.id}
                type="button"
                className={`quick-toggle-chip tone-${q.tone} ${active ? "active" : ""}`}
                onClick={() => toggleQuick(q.id)}
              >
                {q.label}
              </button>
            )
          })}
        </div>
      )}
    </>
  )

  return (
    <div className="filter-bar-container" ref={barRef}>
      {/* Desktop Filter Controls */}
      <div className="desktop-filters">{renderFilterControls()}</div>

      {/* Mobile Filter Trigger */}
      <div className="mobile-filter-trigger-row">
        <label className="mobile-search-wrap">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search rows"
            placeholder="Search…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => onSearchChange("")}>
              <X size={15} />
            </button>
          )}
        </label>
        <button
          type="button"
          className="glass-btn mobile-filter-btn"
          onClick={() => setMobileSheetOpen(true)}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ""}
        </button>
        <button
          type="button"
          className="glass-btn mobile-sort-btn"
          onClick={() => setMobileSortOpen(true)}
        >
          <ArrowUpDown size={15} aria-hidden="true" />
          Sort
        </button>
        <span className="result-count-pill">
          Showing <strong>{filteredCount}</strong> of <strong>{allRows.length}</strong>
        </span>
      </div>

      {/* Saved Filters + Active Filter Chips Row */}
      {(activeChips.length > 0 || savedFilters.length > 0) && (
        <div className="active-filters-row">
          {savedFilters.map((preset) => (
            <span className="saved-preset-chip" key={preset.id}>
              <button type="button" onClick={() => onApplySavedFilter(preset)}>
                <Bookmark size={12} aria-hidden="true" /> {preset.name}
              </button>
              <button
                type="button"
                className="preset-del"
                aria-label={`Remove saved filter ${preset.name}`}
                onClick={() => onDeleteSavedFilter(preset.id)}
              >
                <X size={11} />
              </button>
            </span>
          ))}

          {activeChips.map((chip) => (
            <span className={`active-filter-chip tone-${chip.tone}`} key={chip.key}>
              <span>{chip.label}</span>
              <button type="button" aria-label={`Remove ${chip.label}`} onClick={chip.onRemove}>
                <X size={12} />
              </button>
            </span>
          ))}

          {activeChips.length > 0 && (
            <>
              <button type="button" className="clear-all-link" onClick={clearAll}>
                Clear all
              </button>

              {savingPreset ? (
                <form className="save-preset-form" onSubmit={handleSavePresetSubmit}>
                  <input
                    autoFocus
                    placeholder="Filter name…"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                  />
                  <button type="submit" className="preset-save-ok">
                    Save
                  </button>
                  <button type="button" onClick={() => setSavingPreset(false)}>
                    <X size={12} />
                  </button>
                </form>
              ) : (
                <button type="button" className="save-filter-btn" onClick={() => setSavingPreset(true)}>
                  <Bookmark size={12} aria-hidden="true" /> Save this filter
                </button>
              )}
            </>
          )}

          <span className="result-count-pill desktop-only-count">
            Showing <strong>{filteredCount}</strong> of <strong>{allRows.length}</strong>
          </span>
        </div>
      )}

      {/* Mobile Bottom Sheet */}
      {mobileSheetOpen && (
        <div
          className="bottom-sheet-backdrop"
          role="presentation"
          onClick={(e) => e.target === e.currentTarget && setMobileSheetOpen(false)}
        >
          <div className="bottom-sheet" role="dialog" aria-modal="true" aria-label="Filters">
            <div className="bottom-sheet-head">
              <strong>Filters &amp; Sort</strong>
              <button
                type="button"
                className="icon-button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close filters"
              >
                <X size={18} />
              </button>
            </div>
            <div className="bottom-sheet-body">{renderFilterControls()}</div>
            <div className="bottom-sheet-foot">
              <button type="button" className="glass-btn" onClick={clearAll}>
                Clear all
              </button>
              <button type="button" className="grad-btn" onClick={() => setMobileSheetOpen(false)}>
                Show {filteredCount} results
              </button>
            </div>
          </div>
        </div>
      )}

      {mobileSortOpen && (
        <div
          className="bottom-sheet-backdrop"
          role="presentation"
          onClick={(e) => e.target === e.currentTarget && setMobileSortOpen(false)}
        >
          <div className="bottom-sheet" role="dialog" aria-modal="true" aria-label="Sort rows">
            <div className="bottom-sheet-head">
              <strong>Sort</strong>
              <button type="button" className="icon-button" onClick={() => setMobileSortOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="bottom-sheet-body">
              <div className="mobile-sort-row">
                <CustomSelect
                  compact
                  placeholder="Sort by…"
                  value={sort.column}
                  options={[{ value: "", label: "Default order" }, ...columns.map((c) => ({ value: c.name, label: c.name }))]}
                  onChange={(column) => onSortChange({ column, dir: sort.dir })}
                  ariaLabel="Sort by column"
                />
                <button
                  type="button"
                  className="sort-dir-btn"
                  onClick={() => onSortChange({ ...sort, dir: sort.dir === "asc" ? "desc" : "asc" })}
                  aria-label={`Sort ${sort.dir === "asc" ? "descending" : "ascending"}`}
                >
                  {sort.dir === "asc" ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
                </button>
              </div>
            </div>
            <div className="bottom-sheet-foot">
              <button type="button" className="grad-btn" onClick={() => setMobileSortOpen(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

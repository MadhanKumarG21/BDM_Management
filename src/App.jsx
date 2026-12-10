import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  BriefcaseBusiness,
  Check,
  CircleDollarSign,
  Copy,
  Download,
  LayoutGrid,
  Menu,
  Moon,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Table2,
  Trash2,
  UsersRound,
  X,
} from "lucide-react"
import {
  addColumn,
  addRow,
  createDomain,
  createTable,
  deleteColumn,
  deleteDomain,
  deleteRow,
  deleteTable,
  getMeta,
  getRows,
  isMockMode,
  updateRow,
} from "./lib/sheetsApi"
import { todayDateString } from "./lib/dates"
import {
  applyAllFilters,
  countActiveFilters,
  EMPTY_FILTERS,
  sortRows,
} from "./lib/filters"
import { TEMPLATES } from "./lib/templates"
import { getTableAccent } from "./lib/tones"
import { ConfettiBurst } from "./components/ConfettiBurst"
import { CustomSelect } from "./components/CustomSelect"
import { DataTable } from "./components/DataTable"
import { EmptyIllustration } from "./components/EmptyIllustration"
import { EntryDrawer } from "./components/EntryDrawer"
import { FilterBar } from "./components/FilterBar"
import { SummarySection } from "./components/SummarySection"
import { CreateDomainModal } from "./components/CreateDomainModal"
import { CreateTableModal } from "./components/CreateTableModal"
import { TableSettingsDrawer } from "./components/TableSettingsDrawer"
import { ConfirmModal } from "./components/ConfirmModal"

const TEMPLATE_ICONS = {
  payments: CircleDollarSign,
  projects: BriefcaseBusiness,
  leads: UsersRound,
  blank: Table2,
}

export default function App() {
  const [theme, setTheme] = useState("light")
  const [meta, setMeta] = useState([])
  const [loadingMeta, setLoadingMeta] = useState(true)
  const [selectedDomain, setSelectedDomain] = useState("")
  const [selectedTable, setSelectedTable] = useState("")
  const [rowsBySheet, setRowsBySheet] = useState({})
  const [loadingRows, setLoadingRows] = useState(false)

  // Search, Filters, Sort, Pagination, Selection, Column Visibility
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [savedFilters, setSavedFilters] = useState([])
  const [sort, setSort] = useState({ column: "", dir: "asc" })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [selectedIds, setSelectedIds] = useState([])
  const [hiddenCols, setHiddenCols] = useState([])

  // Drawers, Modals, Menus, Toasts, Confetti
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false)
  const [tabletNavExpanded, setTabletNavExpanded] = useState(false)
  const [openMenu, setOpenMenu] = useState(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [showCreateDomain, setShowCreateDomain] = useState(false)
  const [createTableTemplate, setCreateTableTemplate] = useState(null)
  const [showSettings, setShowSettings] = useState(false)
  const [entryDrawer, setEntryDrawer] = useState(null)
  const [confirmState, setConfirmState] = useState(null)
  const [toast, setToast] = useState(null)
  const [busyRowId, setBusyRowId] = useState(null)
  const [confettiKey, setConfettiKey] = useState(0)

  const today = todayDateString()

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme)
  }, [theme])

  useEffect(() => {
    const overlayOpen =
      mobileNavOpen ||
      mobileMoreOpen ||
      showCreateDomain ||
      Boolean(createTableTemplate) ||
      showSettings ||
      Boolean(entryDrawer) ||
      Boolean(confirmState)
    if (!overlayOpen) return

    window.dispatchEvent(new Event("bdm:close-selects"))
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [mobileNavOpen, mobileMoreOpen, showCreateDomain, createTableTemplate, showSettings, entryDrawer, confirmState])

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type })
  }, [])

  useEffect(() => {
    if (!toast || toast.type === "error") return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!openMenu && !exportOpen) return
    const handleOut = () => {
      setOpenMenu(null)
      setExportOpen(false)
    }
    window.addEventListener("click", handleOut)
    return () => window.removeEventListener("click", handleOut)
  }, [openMenu, exportOpen])

  const domains = useMemo(() => {
    const map = new Map()
    meta.forEach((entry) => {
      if (!entry.domain) return
      if (!map.has(entry.domain)) map.set(entry.domain, [])
      if (entry.table) map.get(entry.domain).push(entry)
    })
    return Array.from(map.entries()).map(([name, tables]) => ({ name, tables }))
  }, [meta])

  const activeDomainObj = useMemo(
    () => domains.find((d) => d.name === selectedDomain) || null,
    [domains, selectedDomain],
  )
  const activeTables = activeDomainObj?.tables || []
  const activeTableMeta = useMemo(
    () => activeTables.find((t) => t.table === selectedTable) || null,
    [activeTables, selectedTable],
  )

  const loadMeta = useCallback(
    async (preferredDomain, preferredTable) => {
      setLoadingMeta(true)
      try {
        const list = await getMeta()
        setMeta(list)
        const domainNames = [...new Set(list.map((m) => m.domain).filter(Boolean))]
        const nextDomain =
          preferredDomain && domainNames.includes(preferredDomain)
            ? preferredDomain
            : selectedDomain && domainNames.includes(selectedDomain)
              ? selectedDomain
              : domainNames[0] || ""
        setSelectedDomain(nextDomain)

        const tablesInDomain = list.filter((m) => m.domain === nextDomain && m.table).map((m) => m.table)
        const nextTable =
          preferredTable && tablesInDomain.includes(preferredTable)
            ? preferredTable
            : selectedTable && tablesInDomain.includes(selectedTable)
              ? selectedTable
              : tablesInDomain[0] || ""
        setSelectedTable(nextTable)
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to load workspace structure", "error")
      } finally {
        setLoadingMeta(false)
      }
    },
    [notify, selectedDomain, selectedTable],
  )

  useEffect(() => {
    void loadMeta()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fetchTableRows = useCallback(
    async (sheetName) => {
      if (!sheetName) return
      setLoadingRows(true)
      try {
        const fetched = await getRows(sheetName)
        setRowsBySheet((prev) => ({ ...prev, [sheetName]: fetched }))
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to load rows", "error")
      } finally {
        setLoadingRows(false)
      }
    },
    [notify],
  )

  useEffect(() => {
    if (activeTableMeta?.sheetName) {
      void fetchTableRows(activeTableMeta.sheetName)
    }
  }, [activeTableMeta?.sheetName, fetchTableRows])

  function resetViewControls() {
    setSearch("")
    setFilters(EMPTY_FILTERS)
    setSort({ column: "", dir: "asc" })
    setPage(1)
    setSelectedIds([])
    setHiddenCols([])
  }

  function selectDomain(domainName) {
    setSelectedDomain(domainName)
    const domainEntry = domains.find((d) => d.name === domainName)
    const firstTable = domainEntry?.tables?.[0]?.table || ""
    setSelectedTable(firstTable)
    resetViewControls()
  }

  function selectTable(tableName) {
    setSelectedTable(tableName)
    resetViewControls()
    setMobileNavOpen(false)
    setMobileMoreOpen(false)
    setTabletNavExpanded(false)
  }

  // Domain CRUD
  async function handleCreateDomain(domainName) {
    await createDomain(domainName)
    setShowCreateDomain(false)
    notify(`Domain "${domainName}" created`)
    await loadMeta(domainName, "")
  }

  async function requestDeleteDomain(domainName) {
    const domainObj = domains.find((d) => d.name === domainName)
    const tableCount = domainObj?.tables?.length || 0
    let totalRows = 0
    if (domainObj?.tables?.length) {
      const counts = await Promise.all(
        domainObj.tables.map(async (t) => {
          if (rowsBySheet[t.sheetName]) return rowsBySheet[t.sheetName].length
          try {
            const r = await getRows(t.sheetName)
            setRowsBySheet((prev) => ({ ...prev, [t.sheetName]: r }))
            return r.length
          } catch {
            return 0
          }
        }),
      )
      totalRows = counts.reduce((a, b) => a + b, 0)
    }

    setConfirmState({
      title: `Delete "${domainName}"?`,
      message: `This permanently deletes "${domainName}", ${tableCount} ${tableCount === 1 ? "table" : "tables"}, and ${totalRows} ${totalRows === 1 ? "row" : "rows"} in Google Sheets.`,
      requireTypedName: domainName,
      confirmText: "Delete Domain",
      onConfirm: async () => {
        await deleteDomain(domainName)
        const remaining = domains.filter((d) => d.name !== domainName)
        setConfirmState(null)
        notify(`Domain "${domainName}" deleted`)
        await loadMeta(remaining[0]?.name || "", remaining[0]?.tables?.[0]?.table || "")
      },
    })
  }

  // Table CRUD
  async function handleCreateTable(payload) {
    await createTable(payload)
    setCreateTableTemplate(null)
    notify(`Table "${payload.table}" created`)
    await loadMeta(payload.domain, payload.table)
  }

  function requestDeleteTable(domainName, tableName) {
    setConfirmState({
      title: `Delete "${tableName}"?`,
      message: `This permanently deletes the table AND its tab in Google Sheets, including all rows.`,
      requireTypedName: tableName,
      confirmText: "Delete Table",
      onConfirm: async () => {
        await deleteTable({ domain: domainName, table: tableName })
        const remaining = activeTables.filter((t) => t.table !== tableName)
        setConfirmState(null)
        notify(`Table "${tableName}" deleted`)
        await loadMeta(domainName, remaining[0]?.table || "")
      },
    })
  }

  // Column CRUD
  async function handleAddColumn(column) {
    if (!activeTableMeta) return
    const res = await addColumn({
      domain: activeTableMeta.domain,
      table: activeTableMeta.table,
      column,
    })
    setMeta((prev) =>
      prev.map((m) =>
        m.domain === activeTableMeta.domain && m.table === activeTableMeta.table
          ? { ...m, columns: res.columns || [...m.columns, column] }
          : m,
      ),
    )
    notify(`Column "${column.name}" added`)
  }

  async function handleDeleteColumn(columnName) {
    if (!activeTableMeta) return
    const res = await deleteColumn({
      domain: activeTableMeta.domain,
      table: activeTableMeta.table,
      columnName,
    })
    setMeta((prev) =>
      prev.map((m) =>
        m.domain === activeTableMeta.domain && m.table === activeTableMeta.table
          ? { ...m, columns: res.columns || m.columns.filter((c) => c.name !== columnName) }
          : m,
      ),
    )
    notify(`Column "${columnName}" deleted`)
  }

  // Row CRUD + Confetti triggers
  const activeRows = useMemo(
    () => (activeTableMeta?.sheetName ? rowsBySheet[activeTableMeta.sheetName] || [] : []),
    [activeTableMeta?.sheetName, rowsBySheet],
  )

  function checkCelebration(templateName, prevRow, nextRow) {
    if (templateName === "leads" && nextRow.Stage === "Won" && prevRow?.Stage !== "Won") {
      setConfettiKey((k) => k + 1)
    }
    if (templateName === "payments") {
      const nextBal = Number(nextRow["Balance Amount"] ?? 0)
      const prevBal = prevRow ? Number(prevRow["Balance Amount"] ?? 1) : 1
      if (nextBal === 0 && Number(nextRow["Total Amount"] || 0) > 0 && prevBal !== 0) {
        setConfettiKey((k) => k + 1)
      }
    }
  }

  async function handleSaveRow(data) {
    if (!activeTableMeta) return
    const sheetName = activeTableMeta.sheetName
    if (entryDrawer?.mode === "edit" && entryDrawer.row) {
      const id = String(entryDrawer.row.ID)
      await updateRow(sheetName, id, data)
      setRowsBySheet((prev) => ({
        ...prev,
        [sheetName]: (prev[sheetName] || []).map((r) => (String(r.ID) === id ? { ...r, ...data, ID: id } : r)),
      }))
      checkCelebration(activeTableMeta.template, entryDrawer.row, data)
      notify("Changes saved")
    } else {
      const res = await addRow(sheetName, data)
      const newRow = { ...data, ID: res?.id || `row-${Date.now()}` }
      setRowsBySheet((prev) => ({
        ...prev,
        [sheetName]: [newRow, ...(prev[sheetName] || [])],
      }))
      checkCelebration(activeTableMeta.template, null, newRow)
      notify("Row added")
    }
    setEntryDrawer(null)
  }

  function requestDeleteRow(row) {
    if (!activeTableMeta) return
    const firstCol = activeTableMeta.columns[0]?.name
    const label = (firstCol && row[firstCol]) || "this row"
    setConfirmState({
      title: "Delete Row",
      message: `Are you sure you want to delete "${label}"? This action cannot be undone.`,
      requireTypedName: "",
      confirmText: "Delete Row",
      onConfirm: async () => {
        const sheetName = activeTableMeta.sheetName
        await deleteRow(sheetName, String(row.ID))
        setRowsBySheet((prev) => ({
          ...prev,
          [sheetName]: (prev[sheetName] || []).filter((r) => String(r.ID) !== String(row.ID)),
        }))
        setSelectedIds((prev) => prev.filter((id) => id !== String(row.ID)))
        setConfirmState(null)
        notify("Row deleted")
      },
    })
  }

  async function handleInlineDropdown(row, colName, value) {
    if (!activeTableMeta) return
    const sheetName = activeTableMeta.sheetName
    const id = String(row.ID)
    setBusyRowId(id)
    try {
      const updated = { ...row, [colName]: value }
      await updateRow(sheetName, id, updated)
      setRowsBySheet((prev) => ({
        ...prev,
        [sheetName]: (prev[sheetName] || []).map((r) => (String(r.ID) === id ? updated : r)),
      }))
      checkCelebration(activeTableMeta.template, row, updated)
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not update value", "error")
    } finally {
      setBusyRowId(null)
    }
  }

  async function handleBulkUpdate(colName, value) {
    if (!activeTableMeta || selectedIds.length === 0) return
    const sheetName = activeTableMeta.sheetName
    try {
      await Promise.all(
        selectedIds.map((id) => {
          const row = activeRows.find((r) => String(r.ID) === id)
          return updateRow(sheetName, id, { ...row, [colName]: value })
        }),
      )
      setRowsBySheet((prev) => ({
        ...prev,
        [sheetName]: (prev[sheetName] || []).map((r) =>
          selectedIds.includes(String(r.ID)) ? { ...r, [colName]: value } : r,
        ),
      }))
      notify(`Updated ${selectedIds.length} rows`)
      setSelectedIds([])
    } catch (err) {
      notify(err instanceof Error ? err.message : "Bulk update failed", "error")
    }
  }

  function handleBulkDelete() {
    if (!activeTableMeta || selectedIds.length === 0) return
    setConfirmState({
      title: `Delete ${selectedIds.length} rows?`,
      message: `This will permanently delete ${selectedIds.length} selected rows from Google Sheets.`,
      requireTypedName: "",
      confirmText: `Delete ${selectedIds.length} Rows`,
      onConfirm: async () => {
        const sheetName = activeTableMeta.sheetName
        await Promise.all(selectedIds.map((id) => deleteRow(sheetName, id)))
        setRowsBySheet((prev) => ({
          ...prev,
          [sheetName]: (prev[sheetName] || []).filter((r) => !selectedIds.includes(String(r.ID))),
        }))
        setSelectedIds([])
        setConfirmState(null)
        notify("Selected rows deleted")
      },
    })
  }

  // Filtering & Sorting
  const template = activeTableMeta?.template || "blank"
  const columns = activeTableMeta?.columns || []
  const activeTableIndex = activeTables.findIndex((t) => t.table === selectedTable)
  const accent = getTableAccent(template, Math.max(0, activeTableIndex))

  const filteredRows = useMemo(
    () => applyAllFilters(activeRows, columns, template, search, filters),
    [activeRows, columns, template, search, filters],
  )

  const sortedRows = useMemo(
    () => sortRows(filteredRows, columns, sort),
    [filteredRows, columns, sort],
  )

  const activeFilterCount = useMemo(() => countActiveFilters(filters, search), [filters, search])

  // Project Name suggestions for Payments form from same domain's Projects table
  const projectSuggestions = useMemo(() => {
    const projectsTable = activeTables.find((t) => t.template === "projects")
    if (!projectsTable) return []
    const projRows = rowsBySheet[projectsTable.sheetName] || []
    return [...new Set(projRows.map((r) => String(r["Project Name"] || "").trim()).filter(Boolean))]
  }, [activeTables, rowsBySheet])

  // Export CSV / Copy to clipboard
  function buildCsvString() {
    if (!activeTableMeta) return ""
    const exportCols = ["ID", ...columns.map((c) => c.name)]
    return [exportCols, ...sortedRows.map((row) => exportCols.map((col) => String(row[col] ?? "")))]
      .map((r) => r.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","))
      .join("\n")
  }

  function exportCsv() {
    const csv = buildCsvString()
    if (!csv) return
    const link = document.createElement("a")
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    link.download = `${activeTableMeta.domain}-${activeTableMeta.table}-${today}.csv`
      .toLowerCase()
      .replace(/\s+/g, "-")
    link.click()
    URL.revokeObjectURL(link.href)
    setExportOpen(false)
    notify("CSV downloaded")
  }

  async function copyCsvToClipboard() {
    const csv = buildCsvString()
    if (!csv) return
    try {
      await navigator.clipboard.writeText(csv)
      notify("Copied table data to clipboard")
    } catch {
      notify("Clipboard access denied", "error")
    }
    setExportOpen(false)
  }

  const sidebarContent = (
    <>
      <div className="brand-row">
        <div className="brand-grad-icon" aria-hidden="true">
          <LayoutGrid size={20} />
        </div>
        <div>
          <span className="brand-grad-text">BDM Tracker</span>
          <small className="brand-sub">Workspace</small>
        </div>
      </div>

      <div className="side-block">
        <div className="side-label-row">
          <span className="side-label">DOMAIN</span>
          {selectedDomain && (
            <button
              type="button"
              className="kebab-btn"
              title={`Delete ${selectedDomain}`}
              aria-label={`Delete domain ${selectedDomain}`}
              onClick={() => void requestDeleteDomain(selectedDomain)}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>

        <CustomSelect
          value={selectedDomain}
          options={domains.map((d) => ({ value: d.name, label: d.name }))}
          placeholder="Select domain…"
          searchable
          searchPlaceholder="Find domain…"
          onChange={selectDomain}
          footerAction={{
            label: "New Domain",
            icon: <Plus size={14} />,
            onClick: () => {
              setMobileNavOpen(false)
              setMobileMoreOpen(false)
              setShowCreateDomain(true)
            },
          }}
          ariaLabel="Select domain"
        />
      </div>

      {selectedDomain && (
        <div className="side-block tables-block">
          <span className="side-label">TABLES</span>
          <nav className="pill-tabs-nav" aria-label="Tables">
            {activeTables.map((tbl, idx) => {
              const Icon = TEMPLATE_ICONS[tbl.template] || Table2
              const tblAccent = getTableAccent(tbl.template, idx)
              const isSelected = tbl.table === selectedTable
              const menuOpen = openMenu?.type === "table" && openMenu?.id === `${tbl.domain}:${tbl.table}`
              return (
                <div className={`pill-tab-wrap ${isSelected ? "selected" : ""}`} key={tbl.table}>
                  <button
                    type="button"
                    className={`pill-tab accent-${tblAccent} ${isSelected ? "selected" : ""}`}
                    onClick={() => selectTable(tbl.table)}
                  >
                    <span className={`pill-icon-box accent-${tblAccent}`} aria-hidden="true">
                      <Icon size={15} />
                    </span>
                    <span className="pill-tab-label">{tbl.table}</span>
                  </button>
                  <button
                    type="button"
                    className="kebab-btn"
                    aria-label={`Options for ${tbl.table}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      setOpenMenu(menuOpen ? null : { type: "table", id: `${tbl.domain}:${tbl.table}` })
                    }}
                  >
                    <MoreHorizontal size={15} />
                  </button>
                  {menuOpen && (
                    <div className="kebab-menu" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => {
                          setOpenMenu(null)
                          requestDeleteTable(tbl.domain, tbl.table)
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              )
            })}

            <button
              type="button"
              className="new-table-pill-btn"
              onClick={() => {
                setMobileNavOpen(false)
                setCreateTableTemplate("blank")
              }}
            >
              <Plus size={15} aria-hidden="true" /> New Table
            </button>
          </nav>
        </div>
      )}

      <div className="sidebar-spacer" />

      <div className="sidebar-footer-card">
        <div className="conn-pill">
          <span className={`conn-dot ${isMockMode ? "mock" : "live"}`} />
          <span>{isMockMode ? "Preview Mode" : "Sheets Live"}</span>
        </div>
        <button
          type="button"
          className="theme-toggle-btn"
          onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
          title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
        >
          {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
        </button>
      </div>
    </>
  )

  return (
    <div className="app-viewport">
      {/* Animated Mesh Background + Blobs */}
      <div className="mesh-bg" aria-hidden="true">
        <span className="blob blob-1" />
        <span className="blob blob-2" />
        <span className="blob blob-3" />
      </div>

      <ConfettiBurst triggerKey={confettiKey} />

      <div className="app-shell">
        {/* Desktop Glass Sidebar */}
        <aside className={`glass-sidebar ${tabletNavExpanded ? "tablet-expanded" : ""}`}>{sidebarContent}</aside>

        {/* Mobile Slide-in Drawer */}
        {mobileNavOpen && (
          <div
            className="drawer-backdrop"
            role="presentation"
            onClick={(e) => e.target === e.currentTarget && setMobileNavOpen(false)}
          >
            <aside className="glass-sidebar mobile-drawer" aria-label="Workspace navigation">
              <div className="mobile-drawer-close-row">
                <button
                  type="button"
                  className="glass-btn icon-only"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close menu"
                >
                  <X size={18} />
                </button>
              </div>
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <main className={`main-workspace ${tabletNavExpanded ? "tablet-nav-expanded" : ""}`}>
          {/* Top Header Bar */}
          <header className="glass-header">
            <div className="mobile-topbar-controls">
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => {
                  setMobileMoreOpen(false)
                  setMobileNavOpen(true)
                }}
                aria-label="Open menu"
                aria-expanded={mobileNavOpen}
              >
                <Menu size={20} />
              </button>
              <span className="mobile-topbar-brand" aria-label="BDM Tracker">
                <LayoutGrid size={18} aria-hidden="true" />
              </span>
              <div className="mobile-domain-select">
                <CustomSelect
                  value={selectedDomain}
                  options={domains.map((d) => ({ value: d.name, label: d.name }))}
                  placeholder="Select domain…"
                  searchable
                  searchPlaceholder="Find domain…"
                  onChange={selectDomain}
                  footerAction={{
                    label: "New Domain",
                    icon: <Plus size={14} />,
                    onClick: () => {
                      setMobileNavOpen(false)
                      setMobileMoreOpen(false)
                      setShowCreateDomain(true)
                    },
                  }}
                  ariaLabel="Select domain"
                />
              </div>
              <button
                type="button"
                className="glass-btn icon-only mobile-theme-toggle"
                onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
                aria-label="Toggle color theme"
                title="Toggle Light / Dark mode"
              >
                {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
              </button>
            </div>
            <div className="header-left">
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => setTabletNavExpanded((expanded) => !expanded)}
                aria-label={tabletNavExpanded ? "Collapse sidebar" : "Expand sidebar"}
                aria-expanded={tabletNavExpanded}
              >
                <Menu size={20} />
              </button>

              {activeTableMeta ? (
                <div className="header-title-group">
                  <span className={`domain-badge accent-${accent}`}>{selectedDomain}</span>
                  <h1>{activeTableMeta.table}</h1>
                </div>
              ) : (
                <div className="header-title-group">
                  <span className="domain-badge accent-indigo">WORKSPACE</span>
                  <h1>{selectedDomain || "BDM Tracker"}</h1>
                </div>
              )}
            </div>

            {activeTableMeta && (
              <div className="header-search-wrap">
                <Search size={16} aria-hidden="true" />
                <input
                  aria-label={`Search ${activeTableMeta.table}`}
                  placeholder={`Search ${activeTableMeta.table}…`}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                />
                {search && (
                  <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
                    <X size={14} />
                  </button>
                )}
              </div>
            )}

            <div className="header-actions">
              {activeTableMeta && (
                <>
                  <button
                    type="button"
                    className="glass-btn icon-only"
                    onClick={() => void fetchTableRows(activeTableMeta.sheetName)}
                    disabled={loadingRows}
                    title="Sync with Google Sheets"
                    aria-label="Sync"
                  >
                    <RefreshCw size={16} className={loadingRows ? "spin" : ""} />
                  </button>

                  <div className="export-anchor">
                    <button
                      type="button"
                      className="glass-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        setExportOpen((v) => !v)
                      }}
                    >
                      <Download size={15} aria-hidden="true" /> Export
                    </button>
                    {exportOpen && (
                      <div className="kebab-menu export-menu" onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={exportCsv}>
                          <Download size={14} /> Download CSV
                        </button>
                        <button type="button" onClick={() => void copyCsvToClipboard()}>
                          <Copy size={14} /> Copy to clipboard
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="glass-btn icon-only"
                    onClick={() => setShowSettings(true)}
                    title="Table settings"
                    aria-label="Table settings"
                  >
                    <Settings size={16} />
                  </button>

                  <button
                    type="button"
                    className="grad-btn desktop-add-btn"
                    onClick={() => setEntryDrawer({ mode: "add" })}
                  >
                    <Plus size={16} aria-hidden="true" /> Add
                  </button>
                </>
              )}

              <button
                type="button"
                className="glass-btn icon-only"
                onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
                aria-label="Toggle color theme"
                title="Toggle Light / Dark mode"
              >
                {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
              </button>

              <div className="avatar-circle" title="BDM Workspace">
                BDM
              </div>
            </div>
          </header>

          {/* Mobile Table Switcher */}
          {selectedDomain && activeTables.length > 0 && (
            <div className="mobile-table-switcher">
              <h1>{activeTableMeta?.table || selectedTable}</h1>
            </div>
          )}

          {/* Content Body */}
          <div className="workspace-body">
            {loadingMeta ? (
              <div className="skeleton-panel">
                <div className="skeleton-cards">
                  <div className="skeleton-card" />
                  <div className="skeleton-card" />
                  <div className="skeleton-card" />
                  <div className="skeleton-card" />
                </div>
                <div className="skeleton-table" />
              </div>
            ) : domains.length === 0 ? (
              <section className="glass-empty-card">
                <EmptyIllustration variant="domain" />
                <h2>Create your first domain</h2>
                <p>
                  Organize your business into domains like <strong>Web Development</strong>,{" "}
                  <strong>Digital Marketing</strong>, or <strong>Consulting</strong>.
                </p>
                <button type="button" className="grad-btn hero-cta" onClick={() => setShowCreateDomain(true)}>
                  <Plus size={18} aria-hidden="true" /> Create First Domain
                </button>
              </section>
            ) : !activeTableMeta ? (
              <section className="glass-empty-card">
                <EmptyIllustration variant="table" />
                <h2>Add a table to {selectedDomain}</h2>
                <p>Start with a ready-made template or design your own columns from scratch.</p>
                <div className="quick-template-row">
                  {["payments", "projects", "leads", "blank"].map((tplId) => {
                    const tpl = TEMPLATES[tplId]
                    const Icon = TEMPLATE_ICONS[tplId]
                    return (
                      <button
                        key={tplId}
                        type="button"
                        className={`quick-tpl-card accent-${getTableAccent(tplId)}`}
                        onClick={() => setCreateTableTemplate(tplId)}
                      >
                        <Icon size={20} aria-hidden="true" />
                        <strong>{tpl.label}</strong>
                        <small>{tpl.description}</small>
                      </button>
                    )
                  })}
                </div>
              </section>
            ) : (
              <>
                <SummarySection
                  template={template}
                  columns={columns}
                  rows={sortedRows}
                  isFiltered={activeFilterCount > 0}
                />

                <FilterBar
                  template={template}
                  columns={columns}
                  allRows={activeRows}
                  filteredCount={sortedRows.length}
                  search={search}
                  onSearchChange={(val) => {
                    setSearch(val)
                    setPage(1)
                  }}
                  filters={filters}
                  onFiltersChange={(next) => {
                    setFilters(next)
                    setPage(1)
                  }}
                  sort={sort}
                  onSortChange={setSort}
                  savedFilters={savedFilters}
                  onSaveFilter={(name) =>
                    setSavedFilters((prev) => [
                      ...prev,
                      { id: `${Date.now()}`, name, filters: structuredClone(filters), search },
                    ])
                  }
                  onApplySavedFilter={(preset) => {
                    setFilters(preset.filters)
                    setSearch(preset.search || "")
                    setPage(1)
                  }}
                  onDeleteSavedFilter={(id) =>
                    setSavedFilters((prev) => prev.filter((p) => p.id !== id))
                  }
                  activeFilterCount={activeFilterCount}
                />

                {loadingRows ? (
                  <div className="glass-table-skeleton">
                    <div className="skeleton-line" />
                    <div className="skeleton-line" />
                    <div className="skeleton-line" />
                    <div className="skeleton-line" />
                  </div>
                ) : sortedRows.length === 0 ? (
                  <section className="glass-empty-card compact">
                    <EmptyIllustration variant="search" />
                    <h3>{activeFilterCount > 0 ? "No matching rows" : `No rows in ${activeTableMeta.table} yet`}</h3>
                    <p>
                      {activeFilterCount > 0
                        ? "Try adjusting or clearing your active filters."
                        : "Add your first record to start tracking."}
                    </p>
                    {activeFilterCount > 0 ? (
                      <button
                        type="button"
                        className="glass-btn"
                        onClick={() => {
                          setSearch("")
                          setFilters(EMPTY_FILTERS)
                        }}
                      >
                        Clear all filters
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="grad-btn"
                        onClick={() => setEntryDrawer({ mode: "add" })}
                      >
                        <Plus size={16} /> Add Row
                      </button>
                    )}
                  </section>
                ) : (
                  <DataTable
                    template={template}
                    accent={accent}
                    columns={columns}
                    rows={sortedRows}
                    search={search}
                    sort={sort}
                    onSortChange={setSort}
                    onEdit={(row) => setEntryDrawer({ mode: "edit", row })}
                    onDelete={requestDeleteRow}
                    onInlineDropdown={handleInlineDropdown}
                    onBulkUpdate={handleBulkUpdate}
                    onBulkDelete={handleBulkDelete}
                    busyRowId={busyRowId}
                    hiddenCols={hiddenCols}
                    onToggleColumn={(colName) =>
                      setHiddenCols((prev) =>
                        prev.includes(colName) ? prev.filter((c) => c !== colName) : [...prev, colName],
                      )
                    }
                    selectedIds={selectedIds}
                    onToggleSelect={(id) =>
                      setSelectedIds((prev) =>
                        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
                      )
                    }
                    onToggleSelectAll={(pageIds) =>
                      setSelectedIds((prev) =>
                        pageIds.every((id) => prev.includes(id))
                          ? prev.filter((id) => !pageIds.includes(id))
                          : [...new Set([...prev, ...pageIds])],
                      )
                    }
                    page={page}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={(size) => {
                      setPageSize(size)
                      setPage(1)
                    }}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Nav + Floating Action Button */}
      {activeTables.length > 0 && (
        <nav className="mobile-bottom-nav" aria-label="Quick table navigation">
          {(activeTables.length > 4 ? activeTables.slice(0, 3) : activeTables.slice(0, 4)).map((tbl, idx) => {
            const Icon = TEMPLATE_ICONS[tbl.template] || Table2
            const tblAccent = getTableAccent(tbl.template, idx)
            const active = tbl.table === selectedTable
            return (
              <button
                key={tbl.table}
                type="button"
                className={`mbn-item accent-${tblAccent} ${active ? "active" : ""}`}
                onClick={() => selectTable(tbl.table)}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{tbl.table}</span>
              </button>
            )
          })}
          {activeTables.length > 4 && (
            <button
              type="button"
              className={`mbn-item ${activeTables.slice(3).some((tbl) => tbl.table === selectedTable) ? "active" : ""}`}
              onClick={() => {
                setMobileNavOpen(false)
                setMobileMoreOpen(true)
              }}
              aria-expanded={mobileMoreOpen}
            >
              <MoreHorizontal size={18} aria-hidden="true" />
              <span>More</span>
            </button>
          )}
        </nav>
      )}

      {mobileMoreOpen && activeTables.length > 4 && (
        <div
          className="mobile-more-backdrop"
          role="presentation"
          onClick={(e) => e.target === e.currentTarget && setMobileMoreOpen(false)}
        >
          <section className="mobile-more-sheet" role="dialog" aria-modal="true" aria-label="More tables">
            <h2>More tables</h2>
            <div className="mobile-more-list">
              {activeTables.slice(3).map((tbl, idx) => {
                const Icon = TEMPLATE_ICONS[tbl.template] || Table2
                const tblAccent = getTableAccent(tbl.template, idx + 3)
                const active = tbl.table === selectedTable
                return (
                  <button
                    key={tbl.table}
                    type="button"
                    className={`mbn-item accent-${tblAccent} ${active ? "active" : ""}`}
                    onClick={() => selectTable(tbl.table)}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{tbl.table}</span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>
      )}

      {activeTableMeta && (
        <button
          type="button"
          className="mobile-fab"
          aria-label="Add row"
          onClick={() => setEntryDrawer({ mode: "add" })}
        >
          <Plus size={22} />
        </button>
      )}

      {/* Modals & Drawers */}
      {showCreateDomain && (
        <CreateDomainModal
          existingDomains={domains.map((d) => d.name)}
          onClose={() => setShowCreateDomain(false)}
          onCreate={handleCreateDomain}
        />
      )}

      {createTableTemplate && selectedDomain && (
        <CreateTableModal
          domain={selectedDomain}
          existingTables={activeTables.map((t) => t.table)}
          initialTemplate={createTableTemplate}
          onClose={() => setCreateTableTemplate(null)}
          onCreate={handleCreateTable}
        />
      )}

      {showSettings && activeTableMeta && (
        <TableSettingsDrawer
          tableMeta={activeTableMeta}
          onClose={() => setShowSettings(false)}
          onAddColumn={handleAddColumn}
          onDeleteColumn={handleDeleteColumn}
        />
      )}

      {entryDrawer && activeTableMeta && (
        <EntryDrawer
          title={`${entryDrawer.mode === "edit" ? "Edit" : "Add"} ${activeTableMeta.table}`}
          accent={accent}
          template={template}
          columns={columns}
          projectSuggestions={projectSuggestions}
          initial={entryDrawer.mode === "edit" ? entryDrawer.row : {}}
          onClose={() => setEntryDrawer(null)}
          onSave={handleSaveRow}
        />
      )}

      {confirmState && (
        <ConfirmModal
          title={confirmState.title}
          message={confirmState.message}
          requireTypedName={confirmState.requireTypedName}
          confirmText={confirmState.confirmText}
          onClose={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
        />
      )}

      {toast && (
        <div className={`toast-glass ${toast.type}`} role={toast.type === "error" ? "alert" : "status"}>
          {toast.type === "error" ? <AlertCircle size={17} /> : <Check size={17} />}
          <span>{toast.message}</span>
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

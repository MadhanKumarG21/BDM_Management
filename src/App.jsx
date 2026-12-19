import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle,
  Activity,
  Bell,
  Building2,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CircleDollarSign,
  ClipboardPaste,
  Copy,
  Download,
  FileText,
  LifeBuoy,
  ListTodo,
  LayoutGrid,
  Lock,
  LockOpen,
  Megaphone,
  Menu,
  Moon,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Table2,
  Trash2,
  Truck,
  UsersRound,
  X,
  Wallet,
  Receipt,
} from "lucide-react"
import {
  addColumn,
  addRow,
  bulkAddRows,
  createDomain,
  createTable,
  deleteColumn,
  deleteDomain,
  deleteRow,
  deleteTable,
  ensureCreationDates,
  getActivityLog,
  getLocks,
  getMeta,
  getReminders,
  getRows,
  isMockMode,
  saveLocks,
  updateRow,
  updateColumn,
} from "./lib/sheetsApi"
import { todayDateString } from "./lib/dates"
import {
  applyAllFilters,
  countActiveFilters,
  EMPTY_FILTERS,
  sortRows,
} from "./lib/filters"
import { applyComputedFields, TEMPLATES } from "./lib/templates"
import { getTableAccent } from "./lib/tones"
import { ConfettiBurst } from "./components/ConfettiBurst"
import { CustomSelect } from "./components/CustomSelect"
import { DataTable } from "./components/DataTable"
import { EmptyIllustration } from "./components/EmptyIllustration"
import { EntryDrawer } from "./components/EntryDrawer"
import { FilterBar } from "./components/FilterBar"
import { ImportDataModal } from "./components/ImportDataModal"
import { SummarySection } from "./components/SummarySection"
import { CreateDomainModal } from "./components/CreateDomainModal"
import { CreateTableModal } from "./components/CreateTableModal"
import { TableSettingsDrawer } from "./components/TableSettingsDrawer"
import { ConfirmModal } from "./components/ConfirmModal"
import { ActivityDrawer } from "./components/ActivityDrawer"
import { ReminderCenter } from "./components/ReminderCenter"
import { UnlockModal } from "./components/UnlockModal"
import { LockManagerModal } from "./components/LockManagerModal"
import {
  hasAnyLocks,
  isDomainLocked,
  isSessionUnlocked,
  isTableLocked,
  makeTableLockKey,
  normalizeLockConfig,
  setSessionUnlocked,
  setSessionUnlockToken,
} from "./lib/moduleLock"

const SAVED_VIEWS_STORAGE_KEY = "bdm-tracker.saved-views.v1"

const TEMPLATE_ICONS = {
  payments: CircleDollarSign,
  finance: Wallet,
  projects: BriefcaseBusiness,
  leads: UsersRound,
  blank: Table2,
  paymentHistory: Receipt,
  clients: Building2,
  tasks: ListTodo,
  invoices: FileText,
  expenses: Wallet,
  vendors: Truck,
  campaigns: Megaphone,
  contentCalendar: CalendarDays,
  supportTickets: LifeBuoy,
  contracts: FileText,
}

export default function App() {
  const [theme, setTheme] = useState("light")
  const [meta, setMeta] = useState([])
  const [loadingMeta, setLoadingMeta] = useState(true)
  const creationDatesReady = useRef(false)
  const [selectedDomain, setSelectedDomain] = useState("")
  const [selectedTable, setSelectedTable] = useState("")
  const [rowsBySheet, setRowsBySheet] = useState({})
  const [loadingRows, setLoadingRows] = useState(false)

  // Search, Filters, Sort, Pagination, Selection, Column Visibility
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [savedFiltersByTable, setSavedFiltersByTable] = useState({})
  const [savedViewsReady, setSavedViewsReady] = useState(false)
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
  const [importModal, setImportModal] = useState(null)
  const [confirmState, setConfirmState] = useState(null)
  const [toast, setToast] = useState(null)
  const [busyRowId, setBusyRowId] = useState(null)
  const [confettiKey, setConfettiKey] = useState(0)
  const [remindersOpen, setRemindersOpen] = useState(false)
  const [remindersLoading, setRemindersLoading] = useState(false)
  const [remindersError, setRemindersError] = useState("")
  const [reminders, setReminders] = useState([])
  const [activityOpen, setActivityOpen] = useState(false)
  const [activityLoading, setActivityLoading] = useState(false)
  const [activityError, setActivityError] = useState("")
  const [activityEntries, setActivityEntries] = useState([])
  const [lockConfig, setLockConfig] = useState(() => ({ domains: [], tables: [] }))
  const [sessionUnlocked, setSessionUnlockedState] = useState(() => isSessionUnlocked())
  const [unlockModalState, setUnlockModalState] = useState(null)
  const [showLockManager, setShowLockManager] = useState(false)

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
      Boolean(importModal) ||
      Boolean(confirmState) ||
      remindersOpen ||
      activityOpen ||
      Boolean(unlockModalState) ||
      showLockManager
    if (!overlayOpen) return

    window.dispatchEvent(new Event("bdm:close-selects"))
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [
    mobileNavOpen,
    mobileMoreOpen,
    showCreateDomain,
    createTableTemplate,
    showSettings,
    entryDrawer,
    importModal,
    confirmState,
    remindersOpen,
    activityOpen,
    unlockModalState,
    showLockManager,
  ])

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type })
  }, [])

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_VIEWS_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        const valid = parsed && typeof parsed === "object" && !Array.isArray(parsed) &&
          Object.values(parsed).every((presets) =>
            Array.isArray(presets) &&
            presets.every((preset) =>
              preset &&
              typeof preset.id === "string" &&
              typeof preset.name === "string" &&
              preset.filters &&
              typeof preset.filters === "object",
            ),
          )
        if (!valid) throw new Error("Saved views data is invalid")
        setSavedFiltersByTable(parsed)
      }
      setSavedViewsReady(true)
    } catch (err) {
      notify(
        `Saved views could not be loaded: ${err instanceof Error ? err.message : "storage is unavailable"}`,
        "error",
      )
    }
  }, [notify])

  useEffect(() => {
    if (!savedViewsReady) return
    try {
      window.localStorage.setItem(SAVED_VIEWS_STORAGE_KEY, JSON.stringify(savedFiltersByTable))
    } catch (err) {
      notify(
        `Saved views could not be saved: ${err instanceof Error ? err.message : "storage is unavailable"}`,
        "error",
      )
    }
  }, [notify, savedFiltersByTable, savedViewsReady])

  useEffect(() => {
    const handleApiWarning = (event) => {
      notify(String(event.detail || "A related activity could not be recorded."), "error")
    }
    window.addEventListener("bdm:api-warning", handleApiWarning)
    return () => window.removeEventListener("bdm:api-warning", handleApiWarning)
  }, [notify])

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
  const savedViewKey = activeTableMeta ? `${activeTableMeta.domain}::${activeTableMeta.table}` : ""
  const savedFilters = savedViewKey ? savedFiltersByTable[savedViewKey] || [] : []
  const anyLocksConfigured = useMemo(() => hasAnyLocks(lockConfig), [lockConfig])
  const isActiveDomainLocked = !sessionUnlocked && isDomainLocked(lockConfig, selectedDomain)
  const isActiveTableLocked =
    !sessionUnlocked &&
    (isActiveDomainLocked || isTableLocked(lockConfig, selectedDomain, selectedTable))
  const isCurrentViewLocked = isActiveDomainLocked || isActiveTableLocked

  useEffect(() => {
    function handleTablePaste(event) {
      if (!activeTableMeta || isCurrentViewLocked) return
      if (
        mobileNavOpen ||
        mobileMoreOpen ||
        showCreateDomain ||
        createTableTemplate ||
        showSettings ||
        entryDrawer ||
        importModal ||
        confirmState ||
        remindersOpen ||
        activityOpen ||
        unlockModalState ||
        showLockManager
      ) {
        return
      }
      const el = document.activeElement
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable)
      ) {
        return
      }
      const text = event.clipboardData?.getData("text/plain") || ""
      const trimmed = text.trim()
      if (!trimmed) return
      const looksStructured =
        trimmed.includes("\t") ||
        trimmed.includes("\n") ||
        trimmed.startsWith("[") ||
        trimmed.startsWith("{")
      if (!looksStructured) return
      event.preventDefault()
      setImportModal({ initialText: text })
    }

    window.addEventListener("paste", handleTablePaste)
    return () => window.removeEventListener("paste", handleTablePaste)
  }, [
    activeTableMeta,
    isCurrentViewLocked,
    mobileNavOpen,
    mobileMoreOpen,
    showCreateDomain,
    createTableTemplate,
    showSettings,
    entryDrawer,
    importModal,
    confirmState,
    remindersOpen,
    activityOpen,
    unlockModalState,
    showLockManager,
  ])

  const loadMeta = useCallback(
    async (preferredDomain, preferredTable) => {
      setLoadingMeta(true)
      try {
        if (!creationDatesReady.current) {
          await ensureCreationDates()
          creationDatesReady.current = true
        }
        const [list, remoteLocks] = await Promise.all([
          getMeta(),
          getLocks().catch((lockErr) => {
            notify(
              lockErr instanceof Error ? lockErr.message : "Failed to load lock settings",
              "error",
            )
            return { domains: [], tables: [] }
          }),
        ])
        setLockConfig(normalizeLockConfig(remoteLocks))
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
        const message = err instanceof Error ? err.message : "Failed to load rows"
        if (message.startsWith("Locked:")) {
          setSessionUnlockToken("")
          setSessionUnlockedState(false)
        }
        notify(message, "error")
      } finally {
        setLoadingRows(false)
      }
    },
    [notify],
  )

  useEffect(() => {
    if (activeTableMeta?.sheetName && !isCurrentViewLocked) {
      void fetchTableRows(activeTableMeta.sheetName)
    }
  }, [activeTableMeta?.sheetName, fetchTableRows, isCurrentViewLocked])

  const openUnlockPrompt = useCallback((targetLabel, onSuccess) => {
    setUnlockModalState({ targetLabel, onSuccess })
  }, [])

  const handleOpenLockManager = useCallback(() => {
    if (anyLocksConfigured && !sessionUnlocked) {
      openUnlockPrompt("Lock Settings", () => setShowLockManager(true))
      return
    }
    setShowLockManager(true)
  }, [anyLocksConfigured, openUnlockPrompt, sessionUnlocked])

  const handleLockSession = useCallback(() => {
    setSessionUnlocked(false)
    setSessionUnlockedState(false)
    setShowSettings(false)
    setEntryDrawer(null)
    setShowLockManager(false)
    notify("Locked protected modules")
  }, [notify])

  const handleSaveLocks = useCallback(
    async (nextConfig, lockNow) => {
      try {
        const saved = await saveLocks(nextConfig)
        setLockConfig(saved)
        setShowLockManager(false)
        if (lockNow) {
          setSessionUnlocked(false)
          setSessionUnlockedState(false)
          setShowSettings(false)
          setEntryDrawer(null)
          notify("Lock settings saved and session locked")
        } else {
          notify("Lock settings updated")
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not save lock settings", "error")
      }
    },
    [notify],
  )

  const handleToggleTableLock = useCallback(
    async (domainName, tableName) => {
      if (anyLocksConfigured && !sessionUnlocked) {
        openUnlockPrompt(tableName, () => setShowLockManager(true))
        return
      }
      if (isDomainLocked(lockConfig, domainName)) {
        setShowLockManager(true)
        return
      }
      const key = makeTableLockKey(domainName, tableName)
      const exists = lockConfig.tables.includes(key)
      try {
        const next = await saveLocks({
          ...lockConfig,
          tables: exists
            ? lockConfig.tables.filter((item) => item !== key)
            : [...lockConfig.tables, key],
        })
        setLockConfig(next)
        notify(exists ? `Unlocked ${tableName}` : `Locked ${tableName}`)
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not update table lock", "error")
      }
    },
    [anyLocksConfigured, lockConfig, notify, openUnlockPrompt, sessionUnlocked],
  )

  async function showReminders() {
    setRemindersOpen(true)
    setRemindersLoading(true)
    setRemindersError("")
    try {
      setReminders(await getReminders())
    } catch (err) {
      setReminders([])
      const message = err instanceof Error ? err.message : "Could not load reminders"
      setRemindersError(message)
      notify(message, "error")
    } finally {
      setRemindersLoading(false)
    }
  }

  async function showActivityHistory() {
    setActivityOpen(true)
    setActivityLoading(true)
    setActivityError("")
    try {
      setActivityEntries(await getActivityLog())
    } catch (err) {
      setActivityEntries([])
      const message = err instanceof Error ? err.message : "Could not load activity history"
      setActivityError(message)
      notify(message, "error")
    } finally {
      setActivityLoading(false)
    }
  }

  function openReminderTable(reminder) {
    setRemindersOpen(false)
    setSelectedDomain(reminder.domain)
    setSelectedTable(reminder.table)
    resetViewControls()
    setSearch(reminder.subject)
  }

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

  async function handleUpdateColumn(column) {
    if (!activeTableMeta) return
    const previousName = column.columnName
    const res = await updateColumn({
      domain: activeTableMeta.domain,
      table: activeTableMeta.table,
      ...column,
    })
    setMeta((prev) =>
      prev.map((m) =>
        m.domain === activeTableMeta.domain && m.table === activeTableMeta.table
          ? { ...m, columns: res.columns }
          : m,
      ),
    )
    const optionRenames = new Map((column.renames || []).map(({ from, to }) => [String(from), String(to)]))
    setRowsBySheet((prev) => ({
      ...prev,
      [activeTableMeta.sheetName]: (prev[activeTableMeta.sheetName] || []).map((row) => {
        let updated = row
        if (optionRenames.has(String(row[previousName]))) {
          updated = { ...updated, [previousName]: optionRenames.get(String(row[previousName])) }
        }
        if (previousName !== column.name && Object.prototype.hasOwnProperty.call(updated, previousName)) {
          updated = { ...updated, [column.name]: updated[previousName] }
          delete updated[previousName]
        }
        return updated
      }),
    }))
    if (previousName !== column.name) {
      setSort((prev) => prev.column === previousName ? { ...prev, column: column.name } : prev)
      setHiddenCols((prev) => prev.map((name) => name === previousName ? column.name : name))
      setFilters((prev) => {
        const renameKey = (values) => {
          if (!Object.prototype.hasOwnProperty.call(values || {}, previousName)) return values
          const { [previousName]: value, ...remaining } = values
          return { ...remaining, [column.name]: value }
        }
        return {
          ...prev,
          dropdowns: renameKey(prev.dropdowns),
          dates: renameKey(prev.dates),
          ranges: renameKey(prev.ranges),
          texts: renameKey(prev.texts),
        }
      })
    }
    notify(`Column "${column.name}" updated`)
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
    if (["payments", "finance"].includes(templateName)) {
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
      const createdDateColumn = activeTableMeta.columns.find((column) => column.system === "createdDate")
      const newRow = {
        ...data,
        ...(createdDateColumn
          ? { [createdDateColumn.name]: res?.createdDate || today }
          : {}),
        ID: res?.id || `row-${Date.now()}`,
      }
      setRowsBySheet((prev) => ({
        ...prev,
        [sheetName]: [newRow, ...(prev[sheetName] || [])],
      }))
      checkCelebration(activeTableMeta.template, null, newRow)
      notify("Row added")
    }
    setEntryDrawer(null)
  }

  async function handleImportRows(rows) {
    if (!activeTableMeta || !Array.isArray(rows) || rows.length === 0) return
    const sheetName = activeTableMeta.sheetName
    const rowsWithIds = rows.map((data, idx) => ({
      ...data,
      ID:
        data?.ID ||
        (typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `row-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`),
    }))
    const res = await bulkAddRows(sheetName, rowsWithIds)
    const createdDateColumn = activeTableMeta.columns.find((column) => column.system === "createdDate")
    const ids = Array.isArray(res?.ids) ? res.ids : []
    const createdDate = res?.createdDate || today
    const newRows = rowsWithIds.map((data, idx) => ({
      ...data,
      ...(createdDateColumn ? { [createdDateColumn.name]: createdDate } : {}),
      ID: ids[idx] || data.ID,
    }))
    setRowsBySheet((prev) => ({
      ...prev,
      [sheetName]: [...newRows].reverse().concat(prev[sheetName] || []),
    }))
    notify(`Imported ${newRows.length} ${newRows.length === 1 ? "row" : "rows"}`)
  }

  async function handleUpdateImportedColumn(updates) {
    if (!activeTableMeta || !Array.isArray(updates) || updates.length === 0) return
    const sheetName = activeTableMeta.sheetName
    await Promise.all(updates.map(({ id, data }) => updateRow(sheetName, id, data)))
    const updateMap = new Map(updates.map(({ id, data }) => [String(id), data]))
    setRowsBySheet((prev) => ({
      ...prev,
      [sheetName]: (prev[sheetName] || []).map((r) =>
        updateMap.has(String(r.ID)) ? { ...r, ...updateMap.get(String(r.ID)), ID: r.ID } : r,
      ),
    }))
    notify(`Updated ${updates.length} ${updates.length === 1 ? "row" : "rows"}`)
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
      const updated = applyComputedFields({ ...row, [colName]: value }, activeTableMeta.columns)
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
          return updateRow(
            sheetName,
            id,
            applyComputedFields({ ...row, [colName]: value }, activeTableMeta.columns),
          )
        }),
      )
      setRowsBySheet((prev) => ({
        ...prev,
        [sheetName]: (prev[sheetName] || []).map((r) =>
          selectedIds.includes(String(r.ID))
            ? applyComputedFields({ ...r, [colName]: value }, activeTableMeta.columns)
            : r,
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
  const projectSheetName = activeTables.find((t) => t.template === "projects")?.sheetName

  useEffect(() => {
    if (
      !["payments", "finance", "paymentHistory"].includes(activeTableMeta?.template) ||
      !projectSheetName ||
      rowsBySheet[projectSheetName]
    ) return

    let active = true
    getRows(projectSheetName)
      .then((projectRows) => {
        if (active) {
          setRowsBySheet((prev) => ({ ...prev, [projectSheetName]: projectRows }))
        }
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : "Could not load project suggestions", "error")
      })
    return () => {
      active = false
    }
  }, [activeTableMeta?.template, projectSheetName, rowsBySheet, notify])

  // Export filtered data / Copy to clipboard
  function buildCsvString() {
    if (!activeTableMeta) return ""
    const exportCols = ["ID", ...columns.map((c) => c.name)]
    return [exportCols, ...sortedRows.map((row) => exportCols.map((col) => String(row[col] ?? "")))]
      .map((r) => r.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","))
      .join("\n")
  }

  async function exportPdf() {
    if (!activeTableMeta) return
    try {
      const { createTablePdf } = await import("./lib/pdfExport")
      const { doc, filename } = createTablePdf({
        table: activeTableMeta,
        columns,
        rows: sortedRows,
        hiddenColumns: hiddenCols,
        filters,
        search,
        template,
        date: today,
      })
      doc.save(filename)
      setExportOpen(false)
      notify(`PDF downloaded with ${sortedRows.length} filtered ${sortedRows.length === 1 ? "row" : "rows"}`)
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not create PDF", "error")
    }
  }

  async function downloadPaymentReceipt(row) {
    if (!activeTableMeta) return
    try {
      const { createPaymentReceiptPdf } = await import("./lib/pdfExport")
      const { doc, filename } = createPaymentReceiptPdf({
        table: activeTableMeta,
        row,
        date: today,
      })
      doc.save(filename)
      notify(`Receipt downloaded for ${row["Project Name"] || "payment"}`)
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not create payment receipt", "error")
    }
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
          options={domains.map((d) => ({
            value: d.name,
            label: isDomainLocked(lockConfig, d.name) ? `${d.name} (Locked)` : d.name,
          }))}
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
              const tblLocked = isTableLocked(lockConfig, tbl.domain, tbl.table)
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
                    {tblLocked && (
                      <Lock
                        size={12}
                        className={`pill-lock-icon ${sessionUnlocked ? "unlocked" : ""}`}
                        aria-label={sessionUnlocked ? "Unlocked for session" : "Locked"}
                      />
                    )}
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
                        onClick={() => {
                          setOpenMenu(null)
                          handleToggleTableLock(tbl.domain, tbl.table)
                        }}
                      >
                        {tblLocked ? (
                          <>
                            <LockOpen size={14} aria-hidden="true" />{" "}
                            {isDomainLocked(lockConfig, tbl.domain) ? "Manage Lock" : "Unlock Table"}
                          </>
                        ) : (
                          <>
                            <Lock size={14} aria-hidden="true" /> Lock Table
                          </>
                        )}
                      </button>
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

            {activeTableMeta && !isCurrentViewLocked && (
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
              {activeTableMeta && !isCurrentViewLocked && (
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
                        <button type="button" onClick={exportPdf}>
                          <Download size={14} /> Download PDF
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
                    className="glass-btn"
                    onClick={() => setImportModal({ initialText: "" })}
                    title="Import or paste rows, columns, or JSON"
                  >
                    <ClipboardPaste size={15} aria-hidden="true" /> Import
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
                onClick={handleOpenLockManager}
                aria-label="Manage locked modules"
                title="Manage locked modules"
              >
                <ShieldCheck size={16} aria-hidden="true" />
              </button>

              {anyLocksConfigured && (
                <button
                  type="button"
                  className={`glass-btn lock-status-btn ${sessionUnlocked ? "unlocked" : "locked"}`}
                  onClick={() =>
                    sessionUnlocked
                      ? handleLockSession()
                      : openUnlockPrompt(
                          activeTableMeta ? activeTableMeta.table : selectedDomain || "Protected Modules",
                        )
                  }
                  title={
                    sessionUnlocked
                      ? "Lock protected modules now"
                      : "Unlock protected modules for this session"
                  }
                >
                  {sessionUnlocked ? <LockOpen size={15} /> : <Lock size={15} />}
                  <span>{sessionUnlocked ? "Lock" : "Unlock"}</span>
                </button>
              )}

              <button
                type="button"
                className="glass-btn icon-only notification-action"
                onClick={() => void showReminders()}
                aria-label={`Open reminders${reminders.length ? ` (${reminders.length})` : ""}`}
                title="Follow-up and payment reminders"
              >
                <Bell size={16} aria-hidden="true" />
                {reminders.length > 0 && <span className="notification-count">{reminders.length}</span>}
              </button>

              <button
                type="button"
                className="glass-btn icon-only"
                onClick={() => void showActivityHistory()}
                aria-label="Open activity history"
                title="Activity history"
              >
                <Activity size={16} aria-hidden="true" />
              </button>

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
            ) : isCurrentViewLocked ? (
              <section className="glass-empty-card lock-gate-card">
                <div className="lock-gate-icon" aria-hidden="true">
                  <Lock size={28} />
                </div>
                <h2>
                  {isActiveDomainLocked
                    ? `${selectedDomain} is locked`
                    : `${activeTableMeta?.table || selectedTable} is locked`}
                </h2>
                <p>
                  This module is protected. Sign in with your standard email and password to unlock it for this browser session.
                </p>
                <button
                  type="button"
                  className="grad-btn hero-cta"
                  onClick={() =>
                    openUnlockPrompt(
                      isActiveDomainLocked
                        ? selectedDomain
                        : activeTableMeta?.table || selectedTable,
                    )
                  }
                >
                  <LockOpen size={18} aria-hidden="true" /> Unlock with Email &amp; Password
                </button>
              </section>
            ) : !activeTableMeta ? (
              <section className="glass-empty-card">
                <EmptyIllustration variant="table" />
                <h2>Add a table to {selectedDomain}</h2>
                <p>Start with a ready-made template or design your own columns from scratch.</p>
                <div className="quick-template-row">
                  {Object.keys(TEMPLATES).map((tplId, index) => {
                    const tpl = TEMPLATES[tplId]
                    const Icon = TEMPLATE_ICONS[tplId] || Table2
                    return (
                      <button
                        key={tplId}
                        type="button"
                        className={`quick-tpl-card accent-${getTableAccent(tplId, index)}`}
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
                  onSaveFilter={(name) => {
                    if (!savedViewKey) return
                    setSavedFiltersByTable((prev) => ({
                      ...prev,
                      [savedViewKey]: [
                        ...(prev[savedViewKey] || []),
                        {
                          id: `${Date.now()}`,
                          name,
                          filters: structuredClone(filters),
                          search,
                          sort: { ...sort },
                          hiddenCols: [...hiddenCols],
                        },
                      ],
                    }))
                  }}
                  onApplySavedFilter={(preset) => {
                    setFilters(preset.filters)
                    setSearch(preset.search || "")
                    setSort(preset.sort || { column: "", dir: "asc" })
                    setHiddenCols(Array.isArray(preset.hiddenCols) ? preset.hiddenCols : [])
                    setPage(1)
                  }}
                  onDeleteSavedFilter={(id) => {
                    if (!savedViewKey) return
                    setSavedFiltersByTable((prev) => ({
                      ...prev,
                      [savedViewKey]: (prev[savedViewKey] || []).filter((preset) => preset.id !== id),
                    }))
                  }}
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
                      <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="glass-btn"
                          onClick={() => setImportModal({ initialText: "" })}
                        >
                          <ClipboardPaste size={16} /> Paste / Import
                        </button>
                        <button
                          type="button"
                          className="grad-btn"
                          onClick={() => setEntryDrawer({ mode: "add" })}
                        >
                          <Plus size={16} /> Add Row
                        </button>
                      </div>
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
                    onReceipt={(row) => void downloadPaymentReceipt(row)}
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
          {activeTables.slice(0, 3).map((tbl, idx) => {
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
        </nav>
      )}

      {mobileMoreOpen && activeTables.length > 0 && (
        <div
          className="mobile-more-backdrop"
          role="presentation"
          onClick={(e) => e.target === e.currentTarget && setMobileMoreOpen(false)}
        >
          <section className="mobile-more-sheet" role="dialog" aria-modal="true" aria-label="More tables and tools">
            <h2>More tables &amp; tools</h2>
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
              {activeTableMeta && !isCurrentViewLocked && (
                <button
                  type="button"
                  className="mobile-more-action"
                  onClick={() => {
                    setMobileMoreOpen(false)
                    setImportModal({ initialText: "" })
                  }}
                >
                  <ClipboardPaste size={18} aria-hidden="true" /> Import data
                </button>
              )}
              <button
                type="button"
                className="mobile-more-action"
                onClick={() => {
                  setMobileMoreOpen(false)
                  void showReminders()
                }}
              >
                <Bell size={18} aria-hidden="true" /> Reminders
              </button>
              <button
                type="button"
                className="mobile-more-action"
                onClick={() => {
                  setMobileMoreOpen(false)
                  void showActivityHistory()
                }}
              >
                <Activity size={18} aria-hidden="true" /> Activity history
              </button>
              <button
                type="button"
                className="mobile-more-action"
                onClick={() => {
                  setMobileMoreOpen(false)
                  void exportPdf()
                }}
              >
                <Download size={18} aria-hidden="true" /> Download PDF
              </button>
              <button
                type="button"
                className="mobile-more-action"
                onClick={() => {
                  setMobileMoreOpen(false)
                  void copyCsvToClipboard()
                }}
              >
                <Copy size={18} aria-hidden="true" /> Copy to clipboard
              </button>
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
          onUpdateColumn={handleUpdateColumn}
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

      {importModal && activeTableMeta && (
        <ImportDataModal
          tableName={activeTableMeta.table}
          template={template}
          accent={accent}
          columns={columns}
          existingRows={sortedRows}
          selectedIds={selectedIds}
          initialText={importModal.initialText || ""}
          onClose={() => setImportModal(null)}
          onImportRows={handleImportRows}
          onUpdateColumnRows={handleUpdateImportedColumn}
        />
      )}

      {remindersOpen && (
        <ReminderCenter
          reminders={reminders}
          loading={remindersLoading}
          error={remindersError}
          onClose={() => setRemindersOpen(false)}
          onOpenTable={openReminderTable}
        />
      )}

      {activityOpen && (
        <ActivityDrawer
          entries={activityEntries}
          loading={activityLoading}
          error={activityError}
          onClose={() => setActivityOpen(false)}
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

      {unlockModalState && (
        <UnlockModal
          targetLabel={unlockModalState.targetLabel}
          onClose={() => setUnlockModalState(null)}
          onUnlocked={(token) => {
            const callback = unlockModalState.onSuccess
            setSessionUnlockToken(token)
            setSessionUnlockedState(true)
            setUnlockModalState(null)
            notify("Unlocked protected modules for this session")
            if (callback) callback()
          }}
        />
      )}

      {showLockManager && (
        <LockManagerModal
          domains={domains}
          meta={meta}
          lockConfig={lockConfig}
          onClose={() => setShowLockManager(false)}
          onSave={handleSaveLocks}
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

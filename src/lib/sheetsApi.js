import {
  COLUMN_TYPES,
  CREATED_DATE_COLUMN_NAME,
  normalizeOptionColors,
  TEMPLATES,
  validateName,
} from "./templates"
import { todayDateString } from "./dates"
import { buildReminders } from "./reminders"
import {
  getSessionUnlockToken,
  hasAnyLocks,
  isDomainLocked,
  isTableLocked,
  loadLockConfig,
  normalizeLockConfig,
  saveLockConfig as saveLocalLockConfig,
  verifyCredentials,
} from "./moduleLock"

const API_URL = (import.meta.env.VITE_SHEETS_API_URL || "").trim()
const API_KEY = (import.meta.env.VITE_SHEETS_KEY || "").trim()

export const isMockMode = !API_URL

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function normalizeDropdownOptions(rawOptions) {
  if (!Array.isArray(rawOptions)) return []
  const seen = new Set()
  return rawOptions.reduce((options, rawOption) => {
    const option = String(rawOption || "").trim()
    const key = option.toLowerCase()
    if (option && !seen.has(key)) {
      seen.add(key)
      options.push(option)
    }
    return options
  }, [])
}

// ---------------------------------------------------------------------------
// In-memory Mock Store (used only when VITE_SHEETS_API_URL is empty)
// ---------------------------------------------------------------------------
const today = todayDateString()

function createInitialMockStore() {
  const meta = [
    {
      domain: "Web Development",
      table: "Payments",
      sheetName: "Web Development - Payments",
      template: "payments",
      columns: TEMPLATES.payments.columns.map((c) => ({ ...c })),
    },
    {
      domain: "Web Development",
      table: "Projects",
      sheetName: "Web Development - Projects",
      template: "projects",
      columns: TEMPLATES.projects.columns.map((c) => ({ ...c })),
    },
    {
      domain: "Web Development",
      table: "Leads",
      sheetName: "Web Development - Leads",
      template: "leads",
      columns: TEMPLATES.leads.columns.map((c) => ({ ...c })),
    },
    {
      domain: "Digital Marketing",
      table: "Leads",
      sheetName: "Digital Marketing - Leads",
      template: "leads",
      columns: TEMPLATES.leads.columns.map((c) => ({ ...c })),
    },
  ]

  const rowsBySheet = {
    "Web Development - Payments": [
      {
        ID: "pay-101",
        "Project Name": "Maple & Main Rebrand",
        "Total Amount": 185000,
        "Received Amount": 125000,
        "Received Date": "2026-12-04",
        "Balance Amount": 60000,
        "Next Payment Date": "2026-12-13",
      },
      {
        ID: "pay-102",
        "Project Name": "Northstar Launch Site",
        "Total Amount": 240000,
        "Received Amount": 240000,
        "Received Date": "2026-11-28",
        "Balance Amount": 0,
        "Next Payment Date": "",
      },
      {
        ID: "pay-103",
        "Project Name": "Good Goods Storefront",
        "Total Amount": 96000,
        "Received Amount": 32000,
        "Received Date": "2026-12-01",
        "Balance Amount": 64000,
        "Next Payment Date": "2026-12-07",
      },
    ],
    "Web Development - Projects": [
      {
        ID: "prj-101",
        "Project Name": "Maple & Main Rebrand",
        Status: "In Progress",
        "Start Date": "2026-10-22",
        "End Date": "",
        "Duration of Work": "49 days so far",
      },
      {
        ID: "prj-102",
        "Project Name": "Northstar Launch Site",
        Status: "Completed",
        "Start Date": "2026-09-03",
        "End Date": "2026-11-27",
        "Duration of Work": "2 months 25 days",
      },
      {
        ID: "prj-103",
        "Project Name": "Good Goods Storefront",
        Status: "Paused",
        "Start Date": "2026-11-18",
        "End Date": "",
        "Duration of Work": "22 days so far",
      },
    ],
    "Web Development - Leads": [
      {
        ID: "ld-101",
        "Lead Name": "Ari Patel",
        Phone: "+91 98765 43210",
        Source: "Referral",
        Requirement: "Next.js SaaS dashboard",
        Stage: "Negotiation",
        "Follow-up Date": today,
        Notes: "Shared estimate on Monday",
      },
      {
        ID: "ld-102",
        "Lead Name": "Mira Shah",
        Phone: "+91 98123 45678",
        Source: "Instagram",
        Requirement: "E-commerce website",
        Stage: "Proposal Sent",
        "Follow-up Date": "2026-12-08",
        Notes: "Check in after proposal",
      },
      {
        ID: "ld-103",
        "Lead Name": "Dev Rao",
        Phone: "+91 98987 65432",
        Source: "Website",
        Requirement: "Product launch microsite",
        Stage: "Won",
        "Follow-up Date": "",
        Notes: "Kickoff next week",
      },
    ],
    "Digital Marketing - Leads": [
      {
        ID: "dm-101",
        "Lead Name": "Kavya Nair",
        Phone: "+91 97654 32109",
        Source: "WhatsApp",
        Requirement: "Meta Ads & SEO retainer",
        Stage: "Contacted",
        "Follow-up Date": today,
        Notes: "Requested monthly case studies",
      },
    ],
  }

  return { meta, rowsBySheet, activity: [], locks: loadLockConfig(), unlockTokens: new Set() }
}

let mockStore = createInitialMockStore()

function isMockTokenValid(token) {
  const normalized = String(token || "").trim()
  return Boolean(normalized && (mockStore.unlockTokens.has(normalized) || normalized === "unlocked"))
}

function isMockSheetLocked(sheetName) {
  const target = mockStore.meta.find((entry) => entry.sheetName === sheetName)
  if (target) {
    return isTableLocked(mockStore.locks, target.domain, target.table)
  }
  return mockStore.locks.domains.some((domain) => String(sheetName || "").startsWith(`${domain} - `))
}

function requireMockUnlocked(locked, token) {
  if (locked && !isMockTokenValid(token)) {
    throw new Error("Locked: sign in to access this module")
  }
}

function mockDelay() {
  return new Promise((resolve) => setTimeout(resolve, 120))
}

async function mockGet(action, params = {}) {
  await mockDelay()
  const token = params.token || getSessionUnlockToken()
  if (action === "meta") {
    return mockStore.meta.map((item) => ({
      ...item,
      columns: item.columns.map((c) => ({ ...c, options: [...(c.options || [])] })),
    }))
  }
  if (action === "locks") {
    return normalizeLockConfig(mockStore.locks)
  }
  if (action === "rows") {
    const sheet = params.sheet
    requireMockUnlocked(isMockSheetLocked(sheet), token)
    const rows = mockStore.rowsBySheet[sheet]
    if (!rows) return []
    return rows.map((r) => ({ ...r }))
  }
  if (action === "activity") {
    const unlocked = isMockTokenValid(token)
    return mockStore.activity
      .filter((entry) => unlocked || !isTableLocked(mockStore.locks, entry.domain, entry.table))
      .slice(0, 100)
      .map((entry) => ({ ...entry }))
  }
  if (action === "reminders") {
    const unlocked = isMockTokenValid(token)
    const visibleMeta = unlocked
      ? mockStore.meta
      : mockStore.meta.filter((entry) => !isTableLocked(mockStore.locks, entry.domain, entry.table))
    return buildReminders(visibleMeta, mockStore.rowsBySheet, today)
  }
  throw new Error(`Unknown mock action: ${action}`)
}

async function mockPost(payload) {
  await mockDelay()
  const result = await mockPostAction(payload)
  if (payload.action === "ensureCreationDates" || payload.action === "unlock") return result
  const target = mockStore.meta.find((entry) => entry.sheetName && entry.sheetName === payload.sheet)
  const actionLabels = {
    createDomain: "Created domain",
    deleteDomain: "Deleted domain",
    createTable: "Created table",
    deleteTable: "Deleted table",
    addColumn: "Added column",
    updateColumn: "Updated column",
    deleteColumn: "Deleted column",
    updateDropdownOptions: "Updated dropdown options",
    add: "Added row",
    bulkAdd: `Imported ${Array.isArray(payload.rows) ? payload.rows.length : 0} rows`,
    update: "Updated row",
    delete: "Deleted row",
  }
  mockStore.activity.unshift({
    id: newId(),
    timestamp: new Date().toISOString(),
    actor: "Single user",
    action: payload.action,
    domain: payload.domain || target?.domain || "",
    table: payload.table || target?.table || "",
    recordId: result.id || payload.id || "",
    details: actionLabels[payload.action] || payload.action,
  })
  return result
}

async function mockPostAction(payload) {
  const { action } = payload
  const token = payload.token || getSessionUnlockToken()

  if (action === "unlock") {
    const ok = await verifyCredentials(payload.email, payload.password)
    if (!ok) throw new Error("Invalid email or password.")
    const issued = `mock-${newId()}`
    mockStore.unlockTokens.add(issued)
    return { ok: true, token: issued }
  }

  if (action === "saveLocks") {
    requireMockUnlocked(hasAnyLocks(mockStore.locks), token)
    const normalized = saveLocalLockConfig(payload.config)
    mockStore.locks = normalized
    return { ok: true, config: normalized }
  }

  if (action === "ensureCreationDates") {
    const migrationDate = todayDateString()
    mockStore.meta = mockStore.meta.map((entry) => {
      if (!entry.table || !entry.sheetName) return entry
      const columns = [...entry.columns]
      let createdDateColumn = columns.find((col) => col.name.toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase())
      if (createdDateColumn && createdDateColumn.type !== "date") {
        throw new Error(`"${CREATED_DATE_COLUMN_NAME}" must be a date column`)
      }
      if (!createdDateColumn) {
        createdDateColumn = {
          name: CREATED_DATE_COLUMN_NAME,
          type: "date",
          options: [],
          createdDate: migrationDate,
          system: "createdDate",
        }
        columns.push(createdDateColumn)
      } else {
        createdDateColumn.system = "createdDate"
        createdDateColumn.createdDate = createdDateColumn.createdDate || migrationDate
      }
      mockStore.rowsBySheet[entry.sheetName] = (mockStore.rowsBySheet[entry.sheetName] || []).map((row) =>
        row[CREATED_DATE_COLUMN_NAME] ? row : { ...row, [CREATED_DATE_COLUMN_NAME]: migrationDate },
      )
      return { ...entry, columns }
    })
    return { ok: true }
  }

  if (action === "createDomain") {
    const domain = String(payload.domain || "").trim()
    const existing = [...new Set(mockStore.meta.map((m) => m.domain))]
    const err = validateName(domain, "Domain name", existing, 30)
    if (err) throw new Error(err)
    mockStore.meta.push({
      domain,
      table: "",
      sheetName: "",
      template: "blank",
      columns: [],
    })
    return { ok: true, domain }
  }

  if (action === "deleteDomain") {
    const domain = String(payload.domain || "").trim()
    requireMockUnlocked(isDomainLocked(mockStore.locks, domain), token)
    const toDelete = mockStore.meta.filter((m) => m.domain === domain)
    toDelete.forEach((m) => {
      if (m.sheetName) delete mockStore.rowsBySheet[m.sheetName]
    })
    mockStore.meta = mockStore.meta.filter((m) => m.domain !== domain)
    return { ok: true }
  }

  if (action === "createTable") {
    const domain = String(payload.domain || "").trim()
    const table = String(payload.table || "").trim()
    const template = String(payload.template || "blank")
    const createdDate = todayDateString()
    const columns = (payload.columns || []).map((c) => ({
      name: String(c.name).trim(),
      type: c.type || "text",
      options: Array.isArray(c.options) ? c.options : [],
      optionColors: normalizeOptionColors(c.options, c.optionColors),
      createdDate,
    }))
    if (columns.some((col) => col.name.toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase())) {
      throw new Error(`"${CREATED_DATE_COLUMN_NAME}" is added automatically`)
    }
    columns.push({
      name: CREATED_DATE_COLUMN_NAME,
      type: "date",
      options: [],
      createdDate,
      system: "createdDate",
    })

    const existingTables = mockStore.meta
      .filter((m) => m.domain === domain && m.table)
      .map((m) => m.table)
    const err = validateName(table, "Table name", existingTables, 60)
    if (err) throw new Error(err)

    const sheetName = `${domain} - ${table}`
    const entry = { domain, table, sheetName, template, columns, createdDate }

    const placeholderIdx = mockStore.meta.findIndex((m) => m.domain === domain && !m.table)
    if (placeholderIdx >= 0) {
      mockStore.meta[placeholderIdx] = entry
    } else {
      mockStore.meta.push(entry)
    }
    mockStore.rowsBySheet[sheetName] = []
    return { ok: true, entry }
  }

  if (action === "deleteTable") {
    const { domain, table } = payload
    const target = mockStore.meta.find((m) => m.domain === domain && m.table === table)
    if (!target) throw new Error("Table not found")
    if (target.sheetName) delete mockStore.rowsBySheet[target.sheetName]

    const siblings = mockStore.meta.filter((m) => m.domain === domain && m.table && m.table !== table)
    if (siblings.length === 0) {
      mockStore.meta = mockStore.meta.map((m) =>
        m.domain === domain && m.table === table
          ? { domain, table: "", sheetName: "", template: "blank", columns: [], createdDate: "" }
          : m,
      )
    } else {
      mockStore.meta = mockStore.meta.filter((m) => !(m.domain === domain && m.table === table))
    }
    return { ok: true }
  }

  if (action === "addColumn") {
    const { domain, table, column } = payload
    const target = mockStore.meta.find((m) => m.domain === domain && m.table === table)
    if (!target) throw new Error("Table not found")
    const err = validateName(
      column?.name,
      "Column name",
      target.columns.map((c) => c.name),
      80,
    )
    if (err) throw new Error(err)
    if (String(column.name).trim().toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase()) {
      throw new Error(`"${CREATED_DATE_COLUMN_NAME}" is added automatically`)
    }
    const newCol = {
      name: String(column.name).trim(),
      type: column.type || "text",
      options: Array.isArray(column.options) ? column.options : [],
      optionColors: normalizeOptionColors(column.options, column.optionColors),
      createdDate: todayDateString(),
    }
    target.columns = [...target.columns, newCol]
    const rows = mockStore.rowsBySheet[target.sheetName] || []
    mockStore.rowsBySheet[target.sheetName] = rows.map((r) => ({ ...r, [newCol.name]: "" }))
    return { ok: true, columns: target.columns }
  }

  if (action === "deleteColumn") {
    const { domain, table, columnName } = payload
    if (String(columnName).toLowerCase() === "id") throw new Error("ID column cannot be deleted")
    const target = mockStore.meta.find((m) => m.domain === domain && m.table === table)
    if (!target) throw new Error("Table not found")
    if (target.columns.some((col) => col.name === columnName && col.system === "createdDate")) {
      throw new Error(`"${CREATED_DATE_COLUMN_NAME}" is managed automatically`)
    }
    target.columns = target.columns.filter((c) => c.name !== columnName)
    const rows = mockStore.rowsBySheet[target.sheetName] || []
    mockStore.rowsBySheet[target.sheetName] = rows.map((r) => {
      const copy = { ...r }
      delete copy[columnName]
      return copy
    })
    return { ok: true, columns: target.columns }
  }

  if (action === "updateColumn") {
    const { domain, table, columnName } = payload
    const newName = String(payload.name || "").trim()
    const target = mockStore.meta.find((m) => m.domain === domain && m.table === table)
    if (!target) throw new Error("Table not found")
    const column = target.columns.find((item) => item.name === columnName)
    if (!column) throw new Error("Column not found")
    if (column.system === "createdDate") throw new Error(`"${CREATED_DATE_COLUMN_NAME}" is managed automatically`)

    const nameError = validateName(
      newName,
      "Column name",
      target.columns.filter((item) => item.name !== columnName).map((item) => item.name),
      80,
    )
    if (nameError) throw new Error(nameError)
    if (newName.toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase()) {
      throw new Error(`"${CREATED_DATE_COLUMN_NAME}" is managed automatically`)
    }

    const type = String(payload.type || "")
    if (!COLUMN_TYPES.some((item) => item.value === type)) throw new Error("Invalid column type")
    const options = type === "dropdown" ? normalizeDropdownOptions(payload.options) : []
    if (type === "dropdown" && options.length === 0) throw new Error("A dropdown must have at least one option")
    const optionColors = normalizeOptionColors(options, payload.optionColors)

    const renames = new Map((payload.renames || []).map(({ from, to }) => [String(from), String(to)]))
    if (type === "dropdown" && column.type === "dropdown") {
      mockStore.rowsBySheet[target.sheetName] = (mockStore.rowsBySheet[target.sheetName] || []).map((row) => {
        if (!renames.has(String(row[columnName]))) return row
        const updated = { ...row, [columnName]: renames.get(String(row[columnName])) }
        return updated
      })
    }
    if (newName !== columnName) {
      mockStore.rowsBySheet[target.sheetName] = (mockStore.rowsBySheet[target.sheetName] || []).map((row) => {
        if (!Object.prototype.hasOwnProperty.call(row, columnName)) return row
        const updated = { ...row, [newName]: row[columnName] }
        delete updated[columnName]
        return updated
      })
    }
    column.name = newName
    column.type = type
    column.options = options
    column.optionColors = optionColors
    return { ok: true, columns: target.columns }
  }

  if (action === "updateDropdownOptions") {
    const { domain, table, columnName } = payload
    const target = mockStore.meta.find((m) => m.domain === domain && m.table === table)
    if (!target) throw new Error("Table not found")
    const column = target.columns.find((c) => c.name === columnName)
    if (!column || column.type !== "dropdown") throw new Error("Dropdown column not found")
    const options = normalizeDropdownOptions(payload.options)
    if (options.length === 0) throw new Error("A dropdown must have at least one option")
    const optionColors = normalizeOptionColors(options, column.optionColors)

    const renameMap = new Map((payload.renames || []).map(({ from, to }) => [String(from), String(to)]))
    mockStore.rowsBySheet[target.sheetName] = (mockStore.rowsBySheet[target.sheetName] || []).map((row) =>
      renameMap.has(String(row[columnName]))
        ? { ...row, [columnName]: renameMap.get(String(row[columnName])) }
        : row,
    )
    column.options = options
    column.optionColors = optionColors
    return { ok: true, columns: target.columns }
  }

  if (action === "add") {
    const { sheet, data } = payload
    requireMockUnlocked(isMockSheetLocked(sheet), token)
    const id = data?.ID || newId()
    const target = mockStore.meta.find((entry) => entry.sheetName === sheet)
    const createdDateColumn = target?.columns.find((col) => col.system === "createdDate")
    const row = {
      ...data,
      ...(createdDateColumn ? { [createdDateColumn.name]: todayDateString() } : {}),
      ID: id,
    }
    if (!mockStore.rowsBySheet[sheet]) mockStore.rowsBySheet[sheet] = []
    mockStore.rowsBySheet[sheet] = [row, ...mockStore.rowsBySheet[sheet]]
    return { ok: true, id, createdDate: createdDateColumn ? row[createdDateColumn.name] : "" }
  }

  if (action === "bulkAdd") {
    const { sheet, rows } = payload
    requireMockUnlocked(isMockSheetLocked(sheet), token)
    if (!Array.isArray(rows) || rows.length === 0) {
      return { ok: true, ids: [], createdDate: "" }
    }
    const target = mockStore.meta.find((entry) => entry.sheetName === sheet)
    const createdDateColumn = target?.columns.find((col) => col.system === "createdDate")
    const createdDate = createdDateColumn ? todayDateString() : ""
    const ids = []
    const newRows = rows.map((data) => {
      const id = data?.ID || newId()
      ids.push(id)
      return {
        ...data,
        ...(createdDateColumn ? { [createdDateColumn.name]: createdDate } : {}),
        ID: id,
      }
    })
    if (!mockStore.rowsBySheet[sheet]) mockStore.rowsBySheet[sheet] = []
    mockStore.rowsBySheet[sheet] = [...newRows.reverse(), ...mockStore.rowsBySheet[sheet]]
    return { ok: true, ids, createdDate }
  }

  if (action === "update") {
    const { sheet, id, data } = payload
    requireMockUnlocked(isMockSheetLocked(sheet), token)
    const rows = mockStore.rowsBySheet[sheet] || []
    const target = mockStore.meta.find((entry) => entry.sheetName === sheet)
    const createdDateColumn = target?.columns.find((col) => col.system === "createdDate")
    mockStore.rowsBySheet[sheet] = rows.map((r) =>
      String(r.ID) === String(id)
        ? {
            ...r,
            ...data,
            ...(createdDateColumn ? { [createdDateColumn.name]: r[createdDateColumn.name] } : {}),
            ID: id,
          }
        : r,
    )
    return { ok: true }
  }

  if (action === "delete") {
    const { sheet, id } = payload
    requireMockUnlocked(isMockSheetLocked(sheet), token)
    const rows = mockStore.rowsBySheet[sheet] || []
    mockStore.rowsBySheet[sheet] = rows.filter((r) => String(r.ID) !== String(id))
    return { ok: true }
  }

  throw new Error(`Unknown action: ${action}`)
}

// ---------------------------------------------------------------------------
// Live Google Apps Script HTTP Client
// ---------------------------------------------------------------------------
async function parseResponse(response, fallbackError) {
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error || fallbackError)
  }
  if (payload?.error) {
    throw new Error(payload.error)
  }
  return payload
}

async function apiGet(action, params = {}) {
  if (isMockMode) return mockGet(action, params)

  const url = new URL(API_URL)
  if (API_KEY) url.searchParams.set("key", API_KEY)
  url.searchParams.set("action", action)
  const token = getSessionUnlockToken()
  if (token) url.searchParams.set("token", token)
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v))
  })

  const response = await fetch(url.toString(), { cache: "no-store" })
  return parseResponse(response, "Could not load spreadsheet data")
}

async function apiGetFeature(action, feature) {
  try {
    return await apiGet(action)
  } catch (error) {
    if (error instanceof Error && error.message === `Unknown action: ${action}`) {
      throw new Error(
        `${feature} requires an updated Apps Script deployment. Deploy the latest google-apps-script/Code.gs as a new version.`,
      )
    }
    throw error
  }
}

async function apiPost(payload) {
  if (isMockMode) return mockPost(payload)

  const token = getSessionUnlockToken()
  const response = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ key: API_KEY, ...(token ? { token } : {}), ...payload }),
  })
  const result = await parseResponse(response, "Could not save spreadsheet data")
  if (result?.activityWarning && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("bdm:api-warning", { detail: result.activityWarning }))
  }
  return result
}

// ---------------------------------------------------------------------------
// Public API Methods
// ---------------------------------------------------------------------------
export async function getMeta() {
  const data = await apiGet("meta")
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.meta)) return data.meta
  throw new Error("Invalid metadata response from Google Sheets")
}

export async function getLocks() {
  const data = await apiGetFeature("locks", "Module locks")
  return normalizeLockConfig(data?.config || data)
}

export async function saveLocks(config) {
  try {
    const result = await apiPost({ action: "saveLocks", config: normalizeLockConfig(config) })
    return normalizeLockConfig(result?.config || config)
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid action: saveLocks") {
      throw new Error(
        "Module locks require the latest Apps Script deployment. Deploy the updated google-apps-script/Code.gs as a new version.",
      )
    }
    throw error
  }
}

export async function unlockModuleSession(email, password) {
  try {
    return await apiPost({ action: "unlock", email, password })
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid action: unlock") {
      throw new Error(
        "Module unlock requires the latest Apps Script deployment. Deploy the updated google-apps-script/Code.gs as a new version.",
      )
    }
    throw error
  }
}

export async function ensureCreationDates() {
  try {
    return await apiPost({ action: "ensureCreationDates" })
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid action: ensureCreationDates") {
      throw new Error(
        "Creation dates require the latest Apps Script deployment. Deploy the updated google-apps-script/Code.gs as a new version.",
      )
    }
    throw error
  }
}

export async function getRows(sheetName) {
  const data = await apiGet("rows", { sheet: sheetName })
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.rows)) return data.rows
  throw new Error("Invalid rows response from Google Sheets")
}

export async function getActivityLog() {
  const data = await apiGetFeature("activity", "Activity history")
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.entries)) return data.entries
  throw new Error("Invalid activity history response from Google Sheets")
}

export async function getReminders() {
  const data = await apiGetFeature("reminders", "Reminders")
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.reminders)) return data.reminders
  throw new Error("Invalid reminders response from Google Sheets")
}

export const createDomain = (domain) => apiPost({ action: "createDomain", domain })
export const deleteDomain = (domain) => apiPost({ action: "deleteDomain", domain })

export const createTable = ({ domain, table, template, columns }) =>
  apiPost({ action: "createTable", domain, table, template, columns })

export const deleteTable = ({ domain, table }) =>
  apiPost({ action: "deleteTable", domain, table })

export const addColumn = ({ domain, table, column }) =>
  apiPost({ action: "addColumn", domain, table, column })

export const deleteColumn = ({ domain, table, columnName }) =>
  apiPost({ action: "deleteColumn", domain, table, columnName })

export async function updateColumn({ domain, table, columnName, name, type, options, optionColors, renames }) {
  try {
    return await apiPost({ action: "updateColumn", domain, table, columnName, name, type, options, optionColors, renames })
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid action: updateColumn") {
      throw new Error(
        "Column editing requires the latest Apps Script deployment. Deploy the updated google-apps-script/Code.gs as a new version.",
      )
    }
    throw error
  }
}

export async function updateDropdownOptions({ domain, table, columnName, options, renames }) {
  try {
    return await apiPost({ action: "updateDropdownOptions", domain, table, columnName, options, renames })
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid action: updateDropdownOptions") {
      throw new Error(
        "Dropdown option editing requires the latest Apps Script deployment. Deploy the updated google-apps-script/Code.gs as a new version.",
      )
    }
    throw error
  }
}

export const addRow = (sheet, data) => apiPost({ action: "add", sheet, data })
export async function bulkAddRows(sheet, rows) {
  try {
    return await apiPost({ action: "bulkAdd", sheet, rows })
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid action: bulkAdd") {
      const ids = []
      let createdDate = ""
      for (const data of rows) {
        const res = await addRow(sheet, data)
        ids.push(res?.id || "")
        if (!createdDate && res?.createdDate) createdDate = res.createdDate
      }
      return { ok: true, ids, createdDate }
    }
    throw error
  }
}
export const updateRow = (sheet, id, data) => apiPost({ action: "update", sheet, id, data })
export const deleteRow = (sheet, id) => apiPost({ action: "delete", sheet, id })

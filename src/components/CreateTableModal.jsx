import { useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CircleDollarSign,
  FileSpreadsheet,
  FileText,
  LifeBuoy,
  ListTodo,
  Loader2,
  Megaphone,
  Plus,
  Receipt,
  Table2,
  Trash2,
  Truck,
  UsersRound,
  Wallet,
  X,
} from "lucide-react"
import { COLUMN_TYPES, CREATED_DATE_COLUMN_NAME, TEMPLATES, validateName } from "../lib/templates"
import { CustomSelect } from "./CustomSelect"

const TEMPLATE_LIST = [
  { id: "blank", icon: FileSpreadsheet },
  { id: "payments", icon: CircleDollarSign },
  { id: "finance", icon: Wallet },
  { id: "projects", icon: BriefcaseBusiness },
  { id: "leads", icon: UsersRound },
  { id: "paymentHistory", icon: Receipt },
  { id: "clients", icon: Building2 },
  { id: "tasks", icon: ListTodo },
  { id: "invoices", icon: FileText },
  { id: "expenses", icon: Wallet },
  { id: "vendors", icon: Truck },
  { id: "campaigns", icon: Megaphone },
  { id: "contentCalendar", icon: CalendarDays },
  { id: "supportTickets", icon: LifeBuoy },
  { id: "contracts", icon: Table2 },
  { id: "quotation", icon: FileText },
]

function cloneColumns(cols) {
  return cols.map((c, idx) => ({
    key: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    name: c.name,
    type: c.type,
    optionsText: Array.isArray(c.options) ? c.options.join(", ") : "",
  }))
}

export function CreateTableModal({ domain, existingTables, initialTemplate = "blank", onClose, onCreate }) {
  const [tableName, setTableName] = useState("")
  const [template, setTemplate] = useState(initialTemplate)
  const [columns, setColumns] = useState(() => cloneColumns(TEMPLATES[initialTemplate]?.columns || TEMPLATES.blank.columns))
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  function selectTemplate(tplId) {
    setTemplate(tplId)
    setColumns(cloneColumns(TEMPLATES[tplId].columns))
    setError("")
  }

  function updateCol(idx, patch) {
    setColumns((prev) => prev.map((col, i) => (i === idx ? { ...col, ...patch } : col)))
    if (error) setError("")
  }

  function addCol() {
    setColumns((prev) => [
      ...prev,
      { key: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: "", type: "text", optionsText: "" },
    ])
  }

  function removeCol(idx) {
    if (columns.length <= 1) return
    setColumns((prev) => prev.filter((_, i) => i !== idx))
  }

  function moveCol(idx, dir) {
    const nextIdx = idx + dir
    if (nextIdx < 0 || nextIdx >= columns.length) return
    setColumns((prev) => {
      const copy = [...prev]
      const [item] = copy.splice(idx, 1)
      copy.splice(nextIdx, 0, item)
      return copy
    })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const submittedTableName = String(new FormData(e.currentTarget).get("tableName") || "")
    const normalizedTableName = submittedTableName.trim()
    const tableErr = validateName(normalizedTableName, "Table name", existingTables, 60)
    if (tableErr) {
      setError(tableErr)
      return
    }
    if (columns.length === 0) {
      setError("Add at least one column.")
      return
    }

    const seen = []
    const parsedCols = []
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i]
      const colErr = validateName(col.name, `Column #${i + 1} name`, seen, 80)
      if (colErr) {
        setError(colErr)
        return
      }
      const isBuiltInCreatedDate =
        template === "supportTickets" &&
        col.type === "date" &&
        col.name.trim().toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase()
      if (col.name.trim().toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase() && !isBuiltInCreatedDate) {
        setError(`"${CREATED_DATE_COLUMN_NAME}" is added automatically.`)
        return
      }
      seen.push(col.name.trim())
      if (isBuiltInCreatedDate) continue
      const options =
        col.type === "dropdown"
          ? col.optionsText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : []
      if (col.type === "dropdown" && options.length === 0) {
        setError(`Column "${col.name.trim()}" is a Dropdown and needs at least one option.`)
        return
      }
      parsedCols.push({
        name: col.name.trim(),
        type: col.type,
        options,
      })
    }

    setSaving(true)
    setError("")
    try {
      await onCreate({
        domain,
        table: normalizedTableName,
        template,
        columns: parsedCols,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create table")
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="glass-modal wide-modal" role="dialog" aria-modal="true" aria-labelledby="create-table-title">
        <div className="modal-grad-header accent-indigo">
          <div>
            <span className="drawer-kicker">{domain.toUpperCase()}</span>
            <h2 id="create-table-title">Create Table</h2>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} disabled={saving} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="modal-form-body" onSubmit={handleSubmit}>
          <label className="field-block full">
            <span>
              Table Name <em>*</em>
            </span>
            <input
              name="tableName"
              autoFocus
              placeholder="e.g. Payments, Client Leads, Invoices"
              value={tableName}
              onChange={(e) => {
                setTableName(e.target.value)
                if (error) setError("")
              }}
              disabled={saving}
            />
          </label>

          <div className="builder-section">
            <span className="builder-label">Start from template</span>
            <div className="template-grid">
              {TEMPLATE_LIST.map(({ id, icon: Icon }) => {
                const tpl = TEMPLATES[id]
                const selected = template === id
                return (
                  <button
                    key={id}
                    type="button"
                    className={`template-card ${selected ? `selected ${tpl.accent}` : ""}`}
                    onClick={() => selectTemplate(id)}
                    disabled={saving}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <strong>{tpl.label}</strong>
                    <small>{tpl.description}</small>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="builder-section">
            <div className="builder-header-row">
              <div>
                <span className="builder-label">Columns</span>
                <small className="builder-sub">ID and Created Date are added automatically.</small>
              </div>
              <button type="button" className="glass-btn compact-btn" onClick={addCol} disabled={saving}>
                <Plus size={14} aria-hidden="true" /> Add Column
              </button>
            </div>

            <div className="col-builder-list">
              {columns.map((col, idx) => (
                <div className="col-builder-row" key={col.key}>
                  <div className="col-builder-main">
                    <input
                      aria-label={`Column ${idx + 1} name`}
                      placeholder="Column name"
                      value={col.name}
                      onChange={(e) => updateCol(idx, { name: e.target.value })}
                      disabled={saving}
                    />
                    <CustomSelect
                      compact
                      value={col.type}
                      options={COLUMN_TYPES}
                      onChange={(val) => updateCol(idx, { type: val })}
                      disabled={saving}
                      ariaLabel={`Column ${idx + 1} type`}
                    />
                    <div className="col-row-actions">
                      <button
                        type="button"
                        className="icon-mini"
                        onClick={() => moveCol(idx, -1)}
                        disabled={saving || idx === 0}
                        aria-label="Move column up"
                        title="Move up"
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-mini"
                        onClick={() => moveCol(idx, 1)}
                        disabled={saving || idx === columns.length - 1}
                        aria-label="Move column down"
                        title="Move down"
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-mini danger"
                        onClick={() => removeCol(idx)}
                        disabled={saving || columns.length <= 1}
                        aria-label="Remove column"
                        title="Remove column"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  {col.type === "dropdown" && (
                    <input
                      className="col-options-input"
                      aria-label={`Column ${idx + 1} dropdown options`}
                      placeholder="Dropdown options (comma-separated, e.g. New, Won, Lost)"
                      value={col.optionsText}
                      onChange={(e) => updateCol(idx, { optionsText: e.target.value })}
                      disabled={saving}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="modal-actions">
            <button type="button" className="glass-btn" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="grad-btn" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="spin" size={16} aria-hidden="true" /> Creating Table…
                </>
              ) : (
                "Create Table"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

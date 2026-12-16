import { useState } from "react"
import { Check, Loader2, Lock, Plus, Trash2, X } from "lucide-react"
import {
  COLUMN_TYPES,
  CREATED_DATE_COLUMN_NAME,
  getOptionColor,
  validateName,
} from "../lib/templates"
import { CustomSelect } from "./CustomSelect"
import { displayDate } from "../lib/dates"
import { getOptionTone } from "../lib/tones"

const TONE_COLORS = {
  indigo: "#4F46E5",
  "indigo-light": "#C7D2FE",
  teal: "#14B8A6",
  amber: "#F59E0B",
  red: "#EF4444",
  slate: "#64748B",
}

function getAutomaticOptionColor(value, index) {
  return TONE_COLORS[getOptionTone(value, index)] || TONE_COLORS.indigo
}

export function TableSettingsDrawer({
  tableMeta,
  onClose,
  onAddColumn,
  onUpdateColumn,
  onDeleteColumn,
}) {
  const [colName, setColName] = useState("")
  const [colType, setColType] = useState("text")
  const [optionsText, setOptionsText] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [confirmDeleteCol, setConfirmDeleteCol] = useState(null)
  const [editingColumn, setEditingColumn] = useState("")
  const [columnNameDraft, setColumnNameDraft] = useState("")
  const [columnTypeDraft, setColumnTypeDraft] = useState("text")
  const [optionDraft, setOptionDraft] = useState([])

  const columns = tableMeta?.columns || []

  async function handleAdd(e) {
    e.preventDefault()
    const err = validateName(
      colName,
      "Column name",
      columns.map((c) => c.name),
      80,
    )
    if (err) {
      setError(err)
      return
    }
    if (colName.trim().toLowerCase() === CREATED_DATE_COLUMN_NAME.toLowerCase()) {
      setError(`"${CREATED_DATE_COLUMN_NAME}" is added automatically.`)
      return
    }
    const options =
      colType === "dropdown"
        ? optionsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : []
    if (colType === "dropdown" && options.length === 0) {
      setError("Enter at least one comma-separated option for Dropdown.")
      return
    }

    setSaving(true)
    setError("")
    try {
      await onAddColumn({
        name: colName.trim(),
        type: colType,
        options,
      })
      setColName("")
      setColType("text")
      setOptionsText("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add column")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(columnName) {
    setSaving(true)
    setError("")
    try {
      await onDeleteColumn(columnName)
      setConfirmDeleteCol(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete column")
    } finally {
      setSaving(false)
    }
  }

  function startEditingColumn(column) {
    setEditingColumn(column.name)
    setColumnNameDraft(column.name)
    setColumnTypeDraft(column.type)
    setOptionDraft((column.options || []).map((value) => ({
      original: value,
      value,
      color: getOptionColor(column.optionColors, value),
    })))
    setError("")
  }

  async function handleSaveColumn(column) {
    const nameError = validateName(
      columnNameDraft,
      "Column name",
      columns.filter((item) => item.name !== column.name).map((item) => item.name),
      80,
    )
    if (nameError) {
      setError(nameError)
      return
    }

    const options = columnTypeDraft === "dropdown"
      ? optionDraft.map((option) => option.value.trim()).filter(Boolean)
      : []
    if (columnTypeDraft === "dropdown" && options.length === 0) {
      setError("A dropdown must have at least one option.")
      return
    }
    if (options.some((option, idx) =>
      options.findIndex((other) => other.toLowerCase() === option.toLowerCase()) !== idx,
    )) {
      setError("Dropdown options must be unique.")
      return
    }

    const renames = optionDraft
      .filter((option) => option.original && option.value.trim() && option.original !== option.value.trim())
      .map((option) => ({ from: option.original, to: option.value.trim() }))
    const optionColors = Object.fromEntries(
      optionDraft
        .filter((option) => option.value.trim() && option.color)
        .map((option) => [option.value.trim(), option.color]),
    )

    setSaving(true)
    setError("")
    try {
      await onUpdateColumn({
        columnName: column.name,
        name: columnNameDraft.trim(),
        type: columnTypeDraft,
        options,
        optionColors,
        renames,
      })
      setEditingColumn("")
      setOptionDraft([])
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update column")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <aside className="glass-drawer right" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <div className="drawer-grad-header accent-indigo">
          <div>
            <span className="drawer-kicker">TABLE SETTINGS</span>
            <h2 id="drawer-title">{tableMeta.table}</h2>
            <small className="table-created-date">
              Created {tableMeta.createdDate ? displayDate(tableMeta.createdDate) : "date not recorded"}
            </small>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} disabled={saving} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          <div className="builder-section" style={{ marginTop: 0 }}>
            <span className="builder-label">Columns in Google Sheet</span>
            <div className="drawer-col-list">
              <div className="drawer-col-item locked">
                <div>
                  <strong>ID</strong>
                  <small>Built-in • Auto UUID</small>
                </div>
                <span className="locked-pill">
                  <Lock size={12} aria-hidden="true" /> Required
                </span>
              </div>
              {columns.map((col) => {
                const typeLabel = COLUMN_TYPES.find((t) => t.value === col.type)?.label || col.type
                const isConfirming = confirmDeleteCol === col.name
                const isEditing = editingColumn === col.name
                return (
                  <div className="drawer-col-item-wrap" key={col.name}>
                    <div className="drawer-col-item">
                      <div>
                        <strong>{col.name}</strong>
                        <small>
                          {typeLabel}
                          {col.type === "dropdown" && col.options?.length ? ` (${col.options.join(", ")})` : ""}
                          {` · Created ${col.createdDate ? displayDate(col.createdDate) : "date not recorded"}`}
                          {col.system === "createdDate" ? " · System-managed" : ""}
                        </small>
                      </div>
                      <div className="drawer-col-actions">
                        {col.system !== "createdDate" && (
                          <button
                            type="button"
                            className="glass-btn compact-btn"
                            disabled={saving}
                            onClick={() => isEditing ? setEditingColumn("") : startEditingColumn(col)}
                          >
                            {isEditing ? "Cancel" : "Edit"}
                          </button>
                        )}
                        {isConfirming ? (
                          <div className="inline-confirm">
                            <button
                              type="button"
                              className="grad-btn danger compact-btn"
                              disabled={saving}
                              onClick={() => handleDelete(col.name)}
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              className="glass-btn compact-btn"
                              disabled={saving}
                              onClick={() => setConfirmDeleteCol(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="icon-mini danger"
                            disabled={saving || columns.length <= 1 || col.system === "createdDate"}
                            title={
                              col.system === "createdDate"
                                ? `${col.name} is managed automatically`
                                : columns.length <= 1
                                  ? "At least one column is required"
                                  : `Delete ${col.name}`
                            }
                            aria-label={`Delete column ${col.name}`}
                            onClick={() => setConfirmDeleteCol(col.name)}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                    {isEditing && (
                      <div className="dropdown-option-editor">
                        <label className="field-block full">
                          <span>Column name</span>
                          <input
                            value={columnNameDraft}
                            onChange={(e) => setColumnNameDraft(e.target.value)}
                            disabled={saving}
                          />
                        </label>
                        <div className="field-block full">
                          <span>Type</span>
                          <CustomSelect
                            value={columnTypeDraft}
                            options={COLUMN_TYPES}
                            onChange={setColumnTypeDraft}
                            disabled={saving}
                            ariaLabel={`Type for ${col.name}`}
                          />
                        </div>
                        {columnTypeDraft === "dropdown" && (
                          <>
                            <span className="builder-label">Options</span>
                            {optionDraft.map((option, idx) => (
                              <div className="dropdown-option-row" key={`${col.name}-${idx}`}>
                                <input
                                  aria-label={`Option ${idx + 1} for ${col.name}`}
                                  value={option.value}
                                  onChange={(e) => setOptionDraft((prev) =>
                                    prev.map((item, itemIdx) =>
                                      itemIdx === idx ? { ...item, value: e.target.value } : item,
                                    ),
                                  )}
                                  disabled={saving}
                                />
                                <input
                                  type="color"
                                  className="dropdown-option-color"
                                  aria-label={`Color for option ${idx + 1} of ${col.name}`}
                                  title={option.color || "Automatic color"}
                                  value={option.color || getAutomaticOptionColor(option.value, idx)}
                                  onChange={(e) => setOptionDraft((prev) =>
                                    prev.map((item, itemIdx) =>
                                      itemIdx === idx ? { ...item, color: e.target.value } : item,
                                    ),
                                  )}
                                  disabled={saving}
                                />
                                {!option.color && <small className="dropdown-option-auto">Auto</small>}
                                {option.color && (
                                  <button
                                    type="button"
                                    className="glass-btn compact-btn"
                                    aria-label={`Use automatic color for option ${option.value || idx + 1}`}
                                    title="Use automatic color"
                                    disabled={saving}
                                    onClick={() => setOptionDraft((prev) =>
                                      prev.map((item, itemIdx) =>
                                        itemIdx === idx ? { ...item, color: "" } : item,
                                      ),
                                    )}
                                  >
                                    Auto
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="icon-mini danger"
                                  aria-label={`Remove option ${option.value || idx + 1}`}
                                  title="Remove option"
                                  disabled={saving}
                                  onClick={() => setOptionDraft((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            ))}
                          </>
                        )}
                        <div className="dropdown-options-actions">
                          {columnTypeDraft === "dropdown" && (
                            <button
                              type="button"
                              className="glass-btn compact-btn"
                              disabled={saving}
                              onClick={() => setOptionDraft((prev) => [...prev, { original: "", value: "", color: "" }])}
                            >
                              <Plus size={14} aria-hidden="true" /> Add option
                            </button>
                          )}
                          <button
                            type="button"
                            className="grad-btn compact-btn"
                            disabled={saving}
                            onClick={() => handleSaveColumn(col)}
                          >
                            {saving ? <Loader2 className="spin" size={14} /> : <Check size={14} />}
                            Save changes
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <form className="drawer-add-form" onSubmit={handleAdd}>
            <span className="builder-label">Add New Column</span>
            <label className="field-block full">
              <span>Column Name</span>
              <input
                placeholder="e.g. Priority, Invoice #, City"
                value={colName}
                onChange={(e) => {
                  setColName(e.target.value)
                  if (error) setError("")
                }}
                disabled={saving}
              />
            </label>
            <div className="field-block full">
              <span>Type</span>
              <CustomSelect
                value={colType}
                options={COLUMN_TYPES}
                onChange={setColType}
                disabled={saving}
                ariaLabel="Column type"
              />
            </div>
            {colType === "dropdown" && (
              <label className="field-block full">
                <span>Options (comma-separated)</span>
                <input
                  placeholder="e.g. High, Medium, Low"
                  value={optionsText}
                  onChange={(e) => setOptionsText(e.target.value)}
                  disabled={saving}
                />
              </label>
            )}

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="grad-btn" style={{ width: "100%", justifyContent: "center" }} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="spin" size={16} aria-hidden="true" /> Saving…
                </>
              ) : (
                <>
                  <Plus size={16} aria-hidden="true" /> Add Column
                </>
              )}
            </button>
          </form>
        </div>
      </aside>
    </div>
  )
}

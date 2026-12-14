import { useState } from "react"
import { Calendar, Hash, IndianRupee, Loader2, Phone, Sparkles, Tag, Type, X } from "lucide-react"
import { computeDurationText, displayDate, isValidBusinessDate, normalizeDateValue, todayDateString } from "../lib/dates"
import { formatINR, isComputedColumn } from "../lib/templates"
import { CustomSelect } from "./CustomSelect"

export function EntryDrawer({
  title,
  accent = "indigo",
  template = "blank",
  columns = [],
  projectSuggestions = [],
  initial = {},
  onClose,
  onSave,
}) {
  const [values, setValues] = useState(() => {
    const start = {}
    columns.forEach((col) => {
      const raw = initial[col.name]
      if (col.system === "createdDate") {
        start[col.name] = normalizeDateValue(raw) || todayDateString()
      } else if (col.type === "date") {
        start[col.name] = normalizeDateValue(raw)
      } else if (col.type === "dropdown") {
        start[col.name] = raw !== undefined && raw !== "" ? String(raw) : col.options?.[0] || ""
      } else {
        start[col.name] = raw !== undefined && raw !== null ? String(raw) : ""
      }
    })
    return start
  })

  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  function setValue(name, val) {
    setValues((prev) => ({ ...prev, [name]: val }))
    if (error) setError("")
  }

  const computedBalance =
    template === "payments"
      ? Number(values["Total Amount"] || 0) - Number(values["Received Amount"] || 0)
      : null

  const computedDuration =
    template === "projects"
      ? computeDurationText(values["Start Date"], values["End Date"])
      : null

  async function handleSubmit(e) {
    e.preventDefault()

    for (const col of columns) {
      if (col.type === "date") {
        const val = String(values[col.name] || "").trim()
        if (val && !isValidBusinessDate(val)) {
          setError(`Enter a valid date for "${col.name}".`)
          return
        }
      }
    }

    if (template === "payments") {
      const hasTotal = columns.some((c) => c.name === "Total Amount")
      const hasReceived = columns.some((c) => c.name === "Received Amount")
      if (hasTotal && hasReceived) {
        const total = Number(values["Total Amount"] || 0)
        const received = Number(values["Received Amount"] || 0)
        if (received < 0 || total < 0) {
          setError("Amounts cannot be negative.")
          return
        }
        if (received > total) {
          setError("Received Amount cannot be greater than Total Amount.")
          return
        }
      }
    }

    if (template === "projects") {
      const start = normalizeDateValue(values["Start Date"])
      const end = normalizeDateValue(values["End Date"])
      if (start && end && end < start) {
        setError("End Date cannot be earlier than Start Date.")
        return
      }
    }

    if (template === "paymentHistory") {
      const amount = Number(values.Amount)
      if (!String(values["Project Name"] || "").trim()) {
        setError("Project Name is required for a payment record.")
        return
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        setError("Payment amount must be greater than zero.")
        return
      }
      if (!isValidBusinessDate(normalizeDateValue(values["Payment Date"]))) {
        setError("Enter a valid Payment Date.")
        return
      }
    }

    const payload = { ...values }
    columns.forEach((col) => {
      if (col.type === "date") {
        payload[col.name] = normalizeDateValue(values[col.name])
      } else if (col.type === "number" || col.type === "currency") {
        payload[col.name] = values[col.name] === "" ? "" : Number(values[col.name])
      }
    })

    if (template === "payments" && columns.some((c) => c.name === "Balance Amount")) {
      payload["Balance Amount"] = Number(values["Total Amount"] || 0) - Number(values["Received Amount"] || 0)
    }
    if (template === "projects" && columns.some((c) => c.name === "Duration of Work")) {
      payload["Duration of Work"] = computeDurationText(values["Start Date"], values["End Date"])
    }

    setSaving(true)
    setError("")
    try {
      await onSave(payload)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save entry")
      setSaving(false)
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <aside className="glass-drawer right" role="dialog" aria-modal="true" aria-labelledby="entry-drawer-title">
        <div className={`drawer-grad-header accent-${accent}`}>
          <div>
            <span className="drawer-kicker">RECORD DETAILS</span>
            <h2 id="entry-drawer-title">{title}</h2>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} disabled={saving} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="drawer-form" onSubmit={handleSubmit}>
          <div className="drawer-fields-stack">
            {columns.map((col) => {
              const isCreatedDate = col.system === "createdDate"
              const computed = isComputedColumn(template, col.name) || isCreatedDate
              const val = values[col.name] ?? ""

              if (computed) {
                const displayVal =
                  template === "payments" && col.name === "Balance Amount"
                    ? formatINR(computedBalance)
                    : template === "projects" && col.name === "Duration of Work"
                      ? computedDuration || "—"
                      : isCreatedDate
                        ? displayDate(val)
                        : val || "—"
                return (
                  <div className="float-field readonly" key={col.name}>
                    <span className="float-icon" aria-hidden="true">
                      <Sparkles size={15} />
                    </span>
                    <div className="float-control">
                      <label>{col.name} ({isCreatedDate ? "automatic" : "auto-calculated"})</label>
                      <input aria-label={`${col.name} (${isCreatedDate ? "automatic" : "auto-calculated"})`} value={displayVal} readOnly />
                    </div>
                  </div>
                )
              }

              // Payments Project Name combobox suggesting from Projects table
              if (
                col.name === "Project Name" &&
                (template === "paymentHistory" || (template === "payments" && projectSuggestions.length > 0))
              ) {
                return (
                  <div className="float-field select-field" key={col.name}>
                    <label className="select-label">{col.name}</label>
                    <CustomSelect
                      value={val}
                      options={projectSuggestions}
                      allowCustom
                      searchable
                      placeholder="Select or type project name…"
                      onChange={(v) => setValue(col.name, v)}
                      disabled={saving}
                      ariaLabel={col.name}
                    />
                  </div>
                )
              }

              if (col.type === "dropdown") {
                return (
                  <div className="float-field select-field" key={col.name}>
                    <label className="select-label">{col.name}</label>
                    <CustomSelect
                      value={val}
                      options={col.options || []}
                      showBadges
                      searchable={(col.options || []).length > 6}
                      onChange={(v) => setValue(col.name, v)}
                      disabled={saving}
                      ariaLabel={col.name}
                    />
                  </div>
                )
              }

              const Icon =
                col.type === "date"
                  ? Calendar
                  : col.type === "currency"
                    ? IndianRupee
                    : col.type === "number"
                      ? Hash
                      : col.type === "phone"
                        ? Phone
                        : col.name.toLowerCase().includes("status") || col.name.toLowerCase().includes("source")
                          ? Tag
                          : Type

              return (
                <div className="float-field" key={col.name}>
                  <span className="float-icon" aria-hidden="true">
                    <Icon size={15} />
                  </span>
                  <div className="float-control">
                    <label htmlFor={`field-${col.name}`}>
                      {col.name}
                      {col.type === "currency" ? " (₹)" : ""}
                    </label>
                    <input
                      id={`field-${col.name}`}
                      type={
                        col.type === "date"
                          ? "date"
                          : col.type === "currency" || col.type === "number"
                            ? "number"
                            : col.type === "phone"
                              ? "tel"
                              : "text"
                      }
                      step={col.type === "currency" || col.type === "number" ? "any" : undefined}
                      min={col.type === "currency" ? "0" : undefined}
                      placeholder={col.type === "phone" ? "+91 98765 43210" : " "}
                      value={val}
                      onChange={(e) => setValue(col.name, e.target.value)}
                      disabled={saving}
                    />
                    {col.type === "currency" && val !== "" && Number.isFinite(Number(val)) && (
                      <small className="field-hint">{formatINR(Number(val))}</small>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="drawer-footer">
            <button type="button" className="glass-btn" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="grad-btn" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="spin" size={16} aria-hidden="true" /> Saving…
                </>
              ) : (
                "Save Changes"
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}

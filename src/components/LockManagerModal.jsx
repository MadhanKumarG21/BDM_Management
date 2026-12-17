import { useState } from "react"
import { Lock, LockOpen, ShieldCheck, X } from "lucide-react"
import { makeTableLockKey, normalizeLockConfig } from "../lib/moduleLock"

/**
 * Modal for choosing which domains and tables are password-protected.
 */
export function LockManagerModal({ domains, meta, lockConfig, onClose, onSave }) {
  const [draft, setDraft] = useState(() => normalizeLockConfig(lockConfig))

  function toggleDomain(domainName) {
    setDraft((prev) => {
      const exists = prev.domains.includes(domainName)
      return {
        ...prev,
        domains: exists
          ? prev.domains.filter((d) => d !== domainName)
          : [...prev.domains, domainName],
      }
    })
  }

  function toggleTable(domainName, tableName) {
    const key = makeTableLockKey(domainName, tableName)
    setDraft((prev) => {
      const exists = prev.tables.includes(key)
      return {
        ...prev,
        tables: exists ? prev.tables.filter((t) => t !== key) : [...prev.tables, key],
      }
    })
  }

  const totalLocked = draft.domains.length + draft.tables.length

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="glass-modal lock-manager-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lock-manager-title"
      >
        <div className="modal-grad-header">
          <div className="confirm-title-row">
            <span className="lock-grad-icon" aria-hidden="true">
              <ShieldCheck size={20} />
            </span>
            <div>
              <span className="drawer-kicker">MODULE ACCESS</span>
              <h2 id="lock-manager-title">Manage Locked Modules</h2>
            </div>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-form-body">
          <p className="confirm-message">
            Select which domains or individual tables require your standard email and password. Locking a domain protects all tables inside it.
          </p>

          <div className="lock-manager-list">
            {domains.length === 0 ? (
              <p className="confirm-message">No domains available yet.</p>
            ) : (
              domains.map((domainObj) => {
                const domainLocked = draft.domains.includes(domainObj.name)
                const domainTables = meta.filter((m) => m.domain === domainObj.name)

                return (
                  <div className="lock-domain-card" key={domainObj.name}>
                    <div className="lock-domain-row">
                      <div>
                        <strong>{domainObj.name}</strong>
                        <small>
                          {domainLocked
                            ? "Entire domain locked"
                            : `${domainTables.length} table${domainTables.length === 1 ? "" : "s"}`}
                        </small>
                      </div>
                      <button
                        type="button"
                        className={`lock-toggle-pill ${domainLocked ? "locked" : ""}`}
                        onClick={() => toggleDomain(domainObj.name)}
                      >
                        {domainLocked ? <Lock size={13} /> : <LockOpen size={13} />}
                        {domainLocked ? "Locked" : "Unlocked"}
                      </button>
                    </div>

                    {domainTables.length > 0 && (
                      <div className="lock-table-chips">
                        {domainTables.map((tbl) => {
                          const key = makeTableLockKey(tbl.domain, tbl.table)
                          const tableExplicitlyLocked = draft.tables.includes(key)
                          const effectiveLocked = domainLocked || tableExplicitlyLocked
                          return (
                            <button
                              key={key}
                              type="button"
                              className={`lock-table-chip ${effectiveLocked ? "locked" : ""}`}
                              disabled={domainLocked}
                              onClick={() => toggleTable(tbl.domain, tbl.table)}
                              title={
                                domainLocked
                                  ? "Locked by parent domain"
                                  : effectiveLocked
                                    ? `Unlock ${tbl.table}`
                                    : `Lock ${tbl.table}`
                              }
                            >
                              {effectiveLocked ? <Lock size={12} /> : <LockOpen size={12} />}
                              <span>{tbl.table}</span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>

          <div className="modal-actions lock-manager-actions">
            <span className="lock-summary-note">
              {totalLocked === 0
                ? "No modules locked"
                : `${draft.domains.length} domain${draft.domains.length === 1 ? "" : "s"}, ${draft.tables.length} table${draft.tables.length === 1 ? "" : "s"}`}
            </span>
            <div className="lock-action-btns">
              <button type="button" className="glass-btn" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="glass-btn"
                onClick={() => onSave(draft, true)}
                disabled={totalLocked === 0}
                title="Save lock settings and lock the session immediately"
              >
                Save &amp; Lock Now
              </button>
              <button type="button" className="grad-btn" onClick={() => onSave(draft, false)}>
                Save Locks
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

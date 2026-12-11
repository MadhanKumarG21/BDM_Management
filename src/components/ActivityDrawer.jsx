import { Activity, History, X } from "lucide-react"

function formatTimestamp(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value || "Unknown time")
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

export function ActivityDrawer({ entries, loading, error, onClose }) {
  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <aside className="glass-drawer right" role="dialog" aria-modal="true" aria-labelledby="activity-title">
        <div className="drawer-grad-header accent-indigo">
          <div>
            <span className="drawer-kicker">RECENT CHANGES</span>
            <h2 id="activity-title">Activity history</h2>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} aria-label="Close activity history">
            <X size={18} />
          </button>
        </div>
        <div className="drawer-body">
          {loading ? (
            <p className="activity-empty"><Activity size={16} /> Loading recent changes…</p>
          ) : error ? (
            <p className="form-error" role="alert">{error}</p>
          ) : entries.length === 0 ? (
            <p className="activity-empty"><History size={16} /> No activity has been recorded yet.</p>
          ) : (
            <ol className="activity-list">
              {entries.map((entry, index) => (
                <li className="activity-item" key={`${entry.timestamp}-${entry.id || index}`}>
                  <span className="activity-dot" aria-hidden="true" />
                  <div>
                    <strong>{entry.details || entry.action}</strong>
                    <small>
                      {[entry.domain, entry.table, entry.recordId && `ID ${entry.recordId}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    <small>{entry.actor || "Single user"} · {formatTimestamp(entry.timestamp)}</small>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </div>
  )
}

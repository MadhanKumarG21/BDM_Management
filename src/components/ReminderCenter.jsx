import { Bell, Calendar, CircleDollarSign, UsersRound, X } from "lucide-react"
import { displayDate } from "../lib/dates"
import { formatINR } from "../lib/templates"

export function ReminderCenter({ reminders, loading, error, onClose, onOpenTable }) {
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <section className="glass-modal wide-modal reminder-modal" role="dialog" aria-modal="true" aria-labelledby="reminder-title">
        <div className="modal-grad-header accent-indigo">
          <div>
            <span className="drawer-kicker">UPCOMING ACTIONS</span>
            <h2 id="reminder-title">Reminders</h2>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} aria-label="Close reminders">
            <X size={18} />
          </button>
        </div>
        <div className="modal-form-body">
          {loading ? (
            <p className="reminder-empty">Checking leads and payment due dates…</p>
          ) : error ? (
            <p className="form-error" role="alert">{error}</p>
          ) : reminders.length === 0 ? (
            <p className="reminder-empty">Nothing is due in the next 7 days.</p>
          ) : (
            <ul className="reminder-list">
              {reminders.map((reminder) => {
                const isPayment = reminder.kind === "payment"
                const Icon = isPayment ? CircleDollarSign : UsersRound
                const dueLabel =
                  reminder.daysUntil < 0
                    ? `${Math.abs(reminder.daysUntil)} days overdue`
                    : reminder.daysUntil === 0
                      ? "Due today"
                      : `Due in ${reminder.daysUntil} days`
                return (
                  <li className="reminder-item" key={`${reminder.sheetName}-${reminder.id}`}>
                    <span className={`reminder-icon ${isPayment ? "payment" : "lead"}`} aria-hidden="true">
                      <Icon size={17} />
                    </span>
                    <div className="reminder-main">
                      <strong>{reminder.subject}</strong>
                      <small>
                        {isPayment ? "Payment" : "Lead follow-up"} · {reminder.domain} / {reminder.table}
                      </small>
                      <span className="reminder-detail">
                        <Calendar size={13} aria-hidden="true" />
                        {dueLabel} · {displayDate(reminder.dueDate)}
                        {isPayment ? ` · Balance ${formatINR(reminder.amount)}` : ""}
                      </span>
                    </div>
                    <button type="button" className="glass-btn compact-btn" onClick={() => onOpenTable(reminder)}>
                      Open table
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div className="modal-actions reminder-footer">
          <span>
            <Bell size={14} aria-hidden="true" /> Leads and payments due within 7 days
          </span>
          <button type="button" className="glass-btn" onClick={onClose}>Close</button>
        </div>
      </section>
    </div>
  )
}

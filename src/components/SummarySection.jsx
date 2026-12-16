import { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Layers,
  PauseCircle,
  Sparkles,
  TrendingUp,
  Trophy,
  UsersRound,
  XCircle,
} from "lucide-react"
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { daysUntil, normalizeDateValue } from "../lib/dates"
import { calculateBalanceAmount, formatINR, formatNumberIN, getOptionColor } from "../lib/templates"

function useAnimatedNumber(target, duration = 450) {
  const [display, setDisplay] = useState(target)

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(target)
      return
    }
    const start = display
    const diff = target - start
    if (diff === 0) return

    let startTime = null
    let rafId = 0
    const step = (ts) => {
      if (!startTime) startTime = ts
      const progress = Math.min(1, (ts - startTime) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(start + diff * eased)
      if (progress < 1) {
        rafId = requestAnimationFrame(step)
      } else {
        setDisplay(target)
      }
    }
    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  return display
}

function AnimatedStatValue({ value, format = "number" }) {
  const animated = useAnimatedNumber(Number.isFinite(value) ? value : 0)
  if (format === "currency") return <>{formatINR(Math.round(animated))}</>
  return <>{formatNumberIN(Math.round(animated))}</>
}

function ProgressRing({ percent = 0, color = "var(--brand-secondary)" }) {
  const clamped = Math.max(0, Math.min(100, percent))
  const r = 16
  const circ = 2 * Math.PI * r
  const offset = circ - (clamped / 100) * circ
  return (
    <div className="mini-ring-wrap" title={`${Math.round(clamped)}%`}>
      <svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true">
        <circle cx="21" cy="21" r={r} fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="4" />
        <circle
          cx="21"
          cy="21"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          transform="rotate(-90 21 21)"
        />
      </svg>
      <span>{Math.round(clamped)}%</span>
    </div>
  )
}

function MiniBars({ values = [], color = "var(--brand-primary)" }) {
  const max = Math.max(1, ...values)
  return (
    <div className="mini-sparkline" aria-hidden="true">
      {values.map((v, i) => (
        <span
          key={i}
          style={{
            height: `${Math.max(18, Math.round((v / max) * 100))}%`,
            background: color,
            opacity: 0.45 + (i / Math.max(1, values.length)) * 0.55,
          }}
        />
      ))}
    </div>
  )
}

export function SummarySection({ template, columns, rows, isFiltered }) {
  const [insightsOpen, setInsightsOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true,
  )

  // Compute 4 stat cards per template
  const stats = useMemo(() => {
    if (template === "payments") {
      const totalVal = rows.reduce((s, r) => s + (Number(r["Total Amount"]) || 0), 0)
      const receivedVal = rows.reduce((s, r) => s + (Number(r["Received Amount"]) || 0), 0)
      const pendingVal = rows.reduce((s, r) => {
        const bal = calculateBalanceAmount(r, columns) ??
          (r["Balance Amount"] !== undefined && r["Balance Amount"] !== ""
            ? Number(r["Balance Amount"])
            : (Number(r["Total Amount"]) || 0) - (Number(r["Received Amount"]) || 0))
        return s + (Number.isFinite(bal) ? bal : 0)
      }, 0)
      const overdueCount = rows.filter((r) => {
        const bal = calculateBalanceAmount(r, columns) ??
          (r["Balance Amount"] !== undefined && r["Balance Amount"] !== ""
            ? Number(r["Balance Amount"])
            : (Number(r["Total Amount"]) || 0) - (Number(r["Received Amount"]) || 0))
        const d = daysUntil(r["Next Payment Date"])
        return bal > 0 && d !== null && d < 0
      }).length
      const pctReceived = totalVal > 0 ? (receivedVal / totalVal) * 100 : 0

      return [
        {
          label: "Total Value",
          value: totalVal,
          format: "currency",
          tone: "indigo",
          icon: CircleDollarSign,
          visual: <MiniBars values={rows.slice(0, 6).map((r) => Number(r["Total Amount"]) || 0)} color="var(--brand-primary)" />,
        },
        {
          label: "Received",
          value: receivedVal,
          format: "currency",
          tone: "teal",
          icon: CheckCircle2,
          visual: <ProgressRing percent={pctReceived} color="var(--brand-secondary)" />,
        },
        {
          label: "Pending",
          value: pendingVal,
          format: "currency",
          tone: "amber",
          icon: Clock3,
          visual: <ProgressRing percent={100 - pctReceived} color="var(--brand-accent)" />,
        },
        {
          label: "Overdue",
          value: overdueCount,
          format: "number",
          tone: "red",
          icon: AlertTriangle,
          visual: <MiniBars values={[overdueCount, Math.max(0, rows.length - overdueCount)]} color="var(--brand-accent)" />,
        },
      ]
    }

    if (template === "projects") {
      const inProg = rows.filter((r) => r.Status === "In Progress").length
      const completed = rows.filter((r) => r.Status === "Completed").length
      const paused = rows.filter((r) => r.Status === "Paused").length
      const others = Math.max(0, rows.length - inProg - completed - paused)
      const total = Math.max(1, rows.length)
      return [
        {
          label: "In Progress",
          value: inProg,
          format: "number",
          tone: "indigo",
          icon: BriefcaseBusiness,
          visual: <ProgressRing percent={(inProg / total) * 100} color="var(--brand-primary)" />,
        },
        {
          label: "Completed",
          value: completed,
          format: "number",
          tone: "teal",
          icon: CheckCircle2,
          visual: <ProgressRing percent={(completed / total) * 100} color="var(--brand-secondary)" />,
        },
        {
          label: "Paused",
          value: paused,
          format: "number",
          tone: "amber",
          icon: PauseCircle,
          visual: <ProgressRing percent={(paused / total) * 100} color="var(--brand-accent)" />,
        },
        {
          label: "Others",
          value: others,
          format: "number",
          tone: "slate",
          icon: Layers,
          visual: <ProgressRing percent={(others / total) * 100} color="var(--slate-muted)" />,
        },
      ]
    }

    if (template === "leads") {
      const total = rows.length
      const active = rows.filter((r) => !["Won", "Lost"].includes(String(r.Stage || ""))).length
      const won = rows.filter((r) => r.Stage === "Won").length
      const lost = rows.filter((r) => r.Stage === "Lost").length
      const stages = ["New", "Contacted", "Proposal Sent", "Negotiation", "Won"]
      const funnelVals = stages.map((st) => rows.filter((r) => r.Stage === st).length)
      return [
        {
          label: "Total Leads",
          value: total,
          format: "number",
          tone: "indigo",
          icon: UsersRound,
          visual: <MiniBars values={funnelVals} color="var(--brand-primary)" />,
        },
        {
          label: "Active",
          value: active,
          format: "number",
          tone: "indigo",
          icon: TrendingUp,
          visual: <ProgressRing percent={total ? (active / total) * 100 : 0} color="var(--brand-primary)" />,
        },
        {
          label: "Won",
          value: won,
          format: "number",
          tone: "teal",
          icon: Trophy,
          visual: <ProgressRing percent={total ? (won / total) * 100 : 0} color="var(--brand-secondary)" />,
        },
        {
          label: "Lost",
          value: lost,
          format: "number",
          tone: "red",
          icon: XCircle,
          visual: <ProgressRing percent={total ? (lost / total) * 100 : 0} color="var(--slate-muted)" />,
        },
      ]
    }

    // Custom / Blank table
    const cards = [
      {
        label: "Total Rows",
        value: rows.length,
        format: "number",
        tone: "indigo",
        icon: Layers,
        visual: <MiniBars values={[rows.length, Math.max(1, Math.ceil(rows.length / 2))]} color="var(--brand-primary)" />,
      },
    ]
    const numCols = columns.filter((c) => c.type === "currency" || c.type === "number").slice(0, 3)
    const tones = ["teal", "amber", "indigo"]
    const chartColors = ["var(--brand-secondary)", "var(--brand-accent)", "var(--brand-primary)"]
    numCols.forEach((col, i) => {
      const sum = rows.reduce((s, r) => {
        const computedBalance = col.name === "Balance Amount" ? calculateBalanceAmount(r, columns) : null
        return s + (computedBalance ?? (Number(r[col.name]) || 0))
      }, 0)
      cards.push({
        label: `Total ${col.name}`,
        value: sum,
        format: col.type === "currency" ? "currency" : "number",
        tone: tones[i % tones.length],
        icon: col.type === "currency" ? CircleDollarSign : Sparkles,
        visual: (
          <MiniBars
            values={rows.slice(0, 6).map((r) => {
              const balance = col.name === "Balance Amount" ? calculateBalanceAmount(r, columns) : null
              return Math.max(0, balance ?? (Number(r[col.name]) || 0))
            })}
            color={chartColors[i % chartColors.length]}
          />
        ),
      })
    })
    return cards
  }, [template, columns, rows])

  // Recharts Insights Data
  const chartData = useMemo(() => {
    if (template === "payments") {
      const byMonth = new Map()
      rows.forEach((r) => {
        const d = normalizeDateValue(r["Received Date"]) || normalizeDateValue(r["Next Payment Date"])
        const monthKey = d ? d.slice(0, 7) : "Unscheduled"
        if (!byMonth.has(monthKey)) byMonth.set(monthKey, { name: monthKey, Received: 0, Pending: 0 })
        const entry = byMonth.get(monthKey)
        const rec = Number(r["Received Amount"]) || 0
        const bal = calculateBalanceAmount(r, columns) ??
          (r["Balance Amount"] !== undefined && r["Balance Amount"] !== ""
            ? Number(r["Balance Amount"])
            : (Number(r["Total Amount"]) || 0) - rec)
        entry.Received += rec
        entry.Pending += Math.max(0, bal)
      })
      return Array.from(byMonth.values()).sort((a, b) => a.name.localeCompare(b.name))
    }

    if (template === "projects") {
      const optionColors = columns.find((col) => col.name === "Status")?.optionColors || {}
      const fallbackColors = {
        "In Progress": "var(--brand-primary)",
        Completed: "var(--brand-secondary)",
        Paused: "var(--brand-accent)",
        Canceled: "var(--slate-muted)",
        Abandoned: "var(--slate-muted)",
        Stopped: "var(--slate-muted)",
      }
      const counts = new Map()
      rows.forEach((r) => {
        const st = r.Status || "Unknown"
        counts.set(st, (counts.get(st) || 0) + 1)
      })
      return Array.from(counts.entries()).map(([name, value]) => ({
        name,
        value,
        fill: getOptionColor(optionColors, name) ||
          fallbackColors[name] ||
          "var(--brand-primary)",
      }))
    }

    if (template === "leads") {
      const stageColors = columns.find((col) => col.name === "Stage")?.optionColors || {}
      const stages = ["New", "Contacted", "Proposal Sent", "Negotiation", "Won", "Lost"]
      const colors = [
        "var(--slate-muted)",
        "var(--brand-primary-medium)",
        "var(--brand-primary)",
        "var(--brand-accent)",
        "var(--brand-secondary)",
        "var(--slate-muted)",
      ]
      return stages.map((stage, i) => ({
        name: stage,
        count: rows.filter((r) => r.Stage === stage).length,
        fill: getOptionColor(stageColors, stage) || colors[i],
      }))
    }

    // Custom table: first dropdown or first numeric column
    const dropCol = columns.find((c) => c.type === "dropdown")
    if (dropCol) {
      const counts = new Map()
      rows.forEach((r) => {
        const k = r[dropCol.name] || "Unspecified"
        counts.set(k, (counts.get(k) || 0) + 1)
      })
      const palette = ["var(--brand-primary)", "var(--brand-secondary)", "var(--brand-accent)", "var(--slate-muted)"]
      return Array.from(counts.entries()).map(([name, value], idx) => ({
        name,
        value,
        fill: getOptionColor(dropCol.optionColors, name) || palette[idx % palette.length],
      }))
    }
    return []
  }, [template, columns, rows])

  return (
    <div className="summary-section">
      <div className={`stat-grid cols-${Math.min(4, stats.length)}`}>
        {stats.map((card) => {
          const Icon = card.icon
          return (
            <div className={`glass-stat-card tone-${card.tone}`} key={card.label}>
              <div className="stat-card-top">
                <span className={`stat-icon-box tone-${card.tone}`} aria-hidden="true">
                  <Icon size={18} />
                </span>
                {isFiltered && <span className="filtered-tag">filtered</span>}
              </div>
              <div className="stat-card-body">
                <div>
                  <span className="stat-card-label">{card.label}</span>
                  <div className="stat-card-number">
                    <AnimatedStatValue value={card.value} format={card.format} />
                  </div>
                </div>
                {card.visual}
              </div>
            </div>
          )
        })}
      </div>

      {chartData.length > 0 && (
        <div className="insights-panel">
          <button
            type="button"
            className="insights-toggle"
            onClick={() => setInsightsOpen((v) => !v)}
            aria-expanded={insightsOpen}
          >
            <span className="insights-title">
              <BarChart3 size={16} aria-hidden="true" />
              Insights
              <small>
                {template === "payments"
                  ? "Received vs Pending by month"
                  : template === "projects"
                    ? "Project status distribution"
                    : template === "leads"
                      ? "Lead stage funnel"
                      : "Breakdown"}
              </small>
            </span>
            <ChevronDown size={16} className={`cselect-chevron ${insightsOpen ? "open" : ""}`} aria-hidden="true" />
          </button>

          {insightsOpen && (
            <div className="insights-chart-wrap">
              <ResponsiveContainer width="100%" height={200}>
                {template === "payments" ? (
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <XAxis
                      dataKey="name"
                      interval="preserveStartEnd"
                      tick={{ fontSize: 10 }}
                      tickFormatter={(value) => (/^\d{4}-\d{2}$/.test(String(value)) ? String(value).slice(5) : String(value).slice(0, 8))}
                      stroke="var(--ink-soft)"
                    />
                    <YAxis tick={{ fontSize: 11 }} stroke="var(--ink-soft)" />
                    <Tooltip
                      contentStyle={{
                        background: "var(--glass-strong)",
                        border: "1px solid var(--glass-border)",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Legend verticalAlign="bottom" height={24} />
                    <Bar dataKey="Received" fill="var(--brand-secondary)" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Pending" fill="var(--brand-primary)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                ) : template === "projects" || template === "blank" ? (
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={75}
                      paddingAngle={3}
                    >
                      {chartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: "var(--glass-strong)",
                        border: "1px solid var(--glass-border)",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Legend verticalAlign="bottom" height={24} />
                  </PieChart>
                ) : (
                  <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 20, left: 20, bottom: 0 }}>
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} stroke="var(--ink-soft)" />
                    <YAxis type="category" dataKey="name" width={95} tick={{ fontSize: 12 }} stroke="var(--ink-soft)" />
                    <Tooltip
                      contentStyle={{
                        background: "var(--glass-strong)",
                        border: "1px solid var(--glass-border)",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Legend verticalAlign="bottom" height={24} />
                    <Bar
                      dataKey={template === "leads" ? "count" : "value"}
                      name="Count"
                      radius={[0, 6, 6, 0]}
                    >
                      {chartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

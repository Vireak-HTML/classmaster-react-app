import { asMaps, asNum, textOr } from '@/lib/json'
import { moneyText } from '@/lib/portal'
import { percentText, plural } from '@/lib/text'
import { dateText, months as monthNames } from '@/lib/time'
import { Note } from '@/ui/basics'
import { BarRow, Bars, Section } from './parts'

/** Fee collection under 90% is shown in red. */
export const isLowCollection = (rate) => (asNum(rate) ?? 100) < 90

const shortMoney = (amount) =>
  amount >= 1000 ? `$${(amount / 1000).toFixed(amount % 1000 === 0 ? 0 : 1)}k` : `$${Math.round(amount)}`

/** Bar chart of the fees collected in each of the last months. */
export function FeesChart({ months }) {
  const amounts = months.map((m) => asNum(m.collected) ?? 0)
  const highest = Math.max(0, ...amounts)
  return (
    <Section title={`Fees collected, last ${plural(months.length, 'month')}`}>
      {highest === 0 ? (
        <div className="grid h-44 place-items-center">
          <Note>No payments recorded in this period.</Note>
        </div>
      ) : (
        <ol className="flex h-48 items-end gap-2">
          {months.map((m, i) => (
            <li
              key={textOr(m.month, String(i))}
              title={moneyText(amounts[i])}
              className="flex h-full min-w-0 grow basis-0 flex-col items-center justify-end gap-1.5 text-detail"
            >
              <span className="font-semibold tabular-nums">{shortMoney(amounts[i])}</span>
              <span
                aria-hidden
                className="w-full max-w-11 rounded-md bg-primary"
                style={{ height: `${(amounts[i] / highest) * 75}%` }}
              />
              <span className="text-muted">
                {monthNames[Number(String(m.month).split('-').pop()) - 1] ?? textOr(m.month)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}

/** For the best grades; every grade after these is red. */
const gradeColors = ['success', 'primary', 'warning']

/** How many percent of graded work got each grade of the school's grading scale, best grade first. */
export const GradeChart = ({ grades }) => (
  <Section title="Grade distribution">
    <Bars empty="No grading scale saved.">
      {asMaps(grades).map((g, i) => (
        <BarRow
          key={i}
          label={`${g.grade} (${g.min} to ${g.max})`}
          progress={(asNum(g.percent) ?? 0) / 100}
          value={percentText(g.percent)}
          color={gradeColors[i] ?? 'danger'}
        />
      ))}
    </Bars>
  </Section>
)

/** Weekly attendance as a line, with the target as a dashed line. */
export function AttendanceChart({ trend, target }) {
  const points = trend.flatMap((t) => {
    const value = asNum(t.attendance)
    return value === null ? [] : [{ label: dateText(t.week_of).split(',')[0], value }]
  })
  if (points.length === 0)
    return <Note className="py-8 text-center text-muted">No attendance recorded in this period.</Note>

  // The scale covers every point and the target, in round steps.
  const lowest = Math.min(target, ...points.map((p) => p.value))
  const step = lowest > 80 ? 5 : lowest > 50 ? 10 : 25
  const bottom = lowest <= 0 ? 0 : Math.floor((lowest - 0.1) / step) * step
  const lines = Array.from({ length: (100 - bottom) / step + 1 }, (_, i) => 100 - i * step)
  const y = (value) => ((100 - value) / (100 - bottom)) * 100
  const x = (i) => (points.length === 1 ? 50 : 3 + (94 * i) / (points.length - 1))
  // With many weeks, only every few get a label so they do not overlap.
  const every = Math.ceil(points.length / 8)
  return (
    <figure>
      <figcaption className="mb-2 flex items-center justify-end gap-2 text-detail text-warning">
        <span aria-hidden className="w-6 border-t-2 border-dashed border-current" />
        Target {percentText(target)}
      </figcaption>
      <div
        role="img"
        aria-label={`Weekly attendance: ${points.map((p) => `${p.label} ${percentText(p.value)}`).join(', ')}`}
        className="relative h-52 pr-2 pb-6 pl-11 text-xs text-muted"
      >
        <div className="relative h-full">
          {lines.map((value) => (
            <div key={value} className="absolute inset-x-0 border-t border-line" style={{ top: `${y(value)}%` }}>
              <span className="absolute -top-2 right-full pr-2 tabular-nums">{percentText(value)}</span>
            </div>
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <line
              x1={0}
              x2={100}
              y1={y(target)}
              y2={y(target)}
              strokeDasharray="5 4"
              strokeWidth={1.5}
              className="stroke-warning"
              vectorEffect="non-scaling-stroke"
            />
            <polyline
              points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}
              fill="none"
              strokeWidth={2.5}
              strokeLinejoin="round"
              className="stroke-primary"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {points.map((p, i) => (
            <span
              key={i}
              title={`${p.label}: ${percentText(p.value)}`}
              className="absolute size-2.5 -translate-1/2 rounded-full bg-primary ring-2 ring-card"
              style={{ left: `${x(i)}%`, top: `${y(p.value)}%` }}
            />
          ))}
          {points.map(
            (p, i) =>
              i % every === 0 && (
                <span
                  key={i}
                  className="absolute top-full -translate-x-1/2 pt-2 whitespace-nowrap"
                  style={{ left: `${x(i)}%` }}
                >
                  {p.label}
                </span>
              ),
          )}
        </div>
      </div>
    </figure>
  )
}

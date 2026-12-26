import { useLayoutEffect, useRef, useState } from 'react'
import { MdChevronRight } from 'react-icons/md'
import { Link } from 'react-router'
import { cx } from '@/lib/cx'
import { Button } from './button'

const PAGE = 50

/**
 * A table where there is room for its columns, and a list of blocks where there isn't.
 * - `label`: What the table lists, for screen readers.
 * - `columns`: `{ title, cell(row), end }`. Numbers are easier to compare when they end at the same place: `end: true`.
 * - `to`: The page a row opens.
 * - `actions`: Buttons at the end of a row.
 * - `compact`: What a row looks like where the columns don't fit. By default each value goes below its title.
 */
export function Table({ label, rows, columns, to, onOpen, rowKey = (row) => row.id, actions, compact }) {
  const box = useRef(null)
  const [narrow, setNarrow] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const needed = Math.max(400, 112 * columns.length)

  useLayoutEffect(() => {
    if (!box.current) return
    const watch = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < needed))
    setNarrow(box.current.clientWidth < needed)
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [needed])

  const visible = rows.slice(0, shown)
  const cover =
    'after:absolute after:inset-0 font-medium text-left hover:text-primary-text focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink'
  /** Makes the whole row react, while the first cell is what screen readers and the keyboard get. */
  const opener = (row, content) => {
    const path = to?.(row)
    if (path)
      return (
        <Link to={path} className={cover}>
          {content}
        </Link>
      )
    if (onOpen)
      return (
        <button type="button" onClick={() => onOpen(row)} className={cover}>
          {content}
        </button>
      )
    return <span className="font-medium">{content}</span>
  }
  const opens = (row) => Boolean(onOpen || to?.(row))

  return (
    <div ref={box}>
      {narrow ? (
        <ul aria-label={label} className="divide-y divide-divider">
          {visible.map((row) => (
            <li
              key={rowKey(row)}
              className={cx(
                'relative flex items-center gap-2 px-4 py-3',
                opens(row) && 'transition-colors hover:bg-hover',
              )}
            >
              <div className="min-w-0 grow">
                {compact ? (
                  <>
                    {opens(row) && <span className="sr-only">{opener(row, columns[0].cell(row))}</span>}
                    {compact(row)}
                  </>
                ) : (
                  <>
                    <div className="text-body">{opener(row, columns[0].cell(row))}</div>
                    <dl className="mt-1.5 grid grid-cols-[minmax(5.5rem,auto)_1fr] gap-x-3 gap-y-1 text-detail">
                      {columns.slice(1).map((column) => (
                        <div key={column.title} className="contents">
                          <dt className="text-muted">{column.title}</dt>
                          <dd className="min-w-0 wrap-anywhere">{column.cell(row)}</dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
              </div>
              {actions && <div className="relative z-1 shrink-0">{actions(row)}</div>}
              {!actions && opens(row) && <MdChevronRight aria-hidden className="size-5 shrink-0 text-muted" />}
            </li>
          ))}
        </ul>
      ) : (
        <table className="w-full border-collapse text-body">
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr className="border-b border-line text-left text-detail text-muted">
              {columns.map((column) => (
                <th
                  key={column.title}
                  scope="col"
                  className={cx('px-3 py-2.5 font-medium first:pl-5 last:pr-5', column.end && 'text-right')}
                >
                  {column.title}
                </th>
              ))}
              {actions && (
                <th scope="col" className="w-0 pr-5">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-divider">
            {visible.map((row) => (
              <tr key={rowKey(row)} className={cx('relative', opens(row) && 'transition-colors hover:bg-hover')}>
                {columns.map((column, i) => (
                  <td
                    key={column.title}
                    className={cx(
                      'px-3 py-3 align-middle wrap-break-word first:pl-5 last:pr-5',
                      column.end && 'text-right tabular-nums',
                    )}
                  >
                    {i === 0 ? opener(row, column.cell(row)) : column.cell(row)}
                  </td>
                ))}
                {actions && <td className="relative z-1 py-2 pr-4 text-right whitespace-nowrap">{actions(row)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows.length > shown && (
        <div className="flex items-center justify-center gap-3 border-t border-divider p-3 text-detail text-muted">
          {shown} of {rows.length}
          <Button small kind="soft" onClick={() => setShown(shown + PAGE)}>
            Show more
          </Button>
        </div>
      )}
    </div>
  )
}

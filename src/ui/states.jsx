import { useEffect, useState } from 'react'
import { MdOutlineCloudOff } from 'react-icons/md'
import { errorText } from '@/api/client'
import { cx } from '@/lib/cx'
import { EmptyNote, Note } from './basics'
import { Button } from './button'

/** True after a while, for things that only matter when it takes long. */
export function useLate(ms) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), ms)
    return () => clearTimeout(timer)
  }, [ms])
  return late
}

/** Explains a long wait: free hosting sleeps when nobody uses it and needs up to a minute to wake up. */
export function SlowNote() {
  return useLate(5000) ? (
    <div role="status" className="text-center">
      <Note>ClassMaster is waking up. The first time can take up to a minute.</Note>
    </div>
  ) : null
}

/** The shape of what is loading, so the page doesn't jump when it arrives. */
export function Loading({ blocks = ['h-18', 'h-30', 'h-30'], className }) {
  const show = useLate(150)
  return (
    <div role="status" aria-label="Loading" className={cx('space-y-4', !show && 'invisible', className)}>
      {blocks.map((height, i) => (
        <div key={i} className={cx('animate-pulse-soft rounded-card bg-track', height)} />
      ))}
      <SlowNote />
    </div>
  )
}

export const LoadFailed = ({ error, onRetry, other }) => (
  <EmptyNote
    icon={MdOutlineCloudOff}
    action={
      <>
        <Button onClick={onRetry}>Try again</Button>
        {other}
      </>
    }
  >
    {errorText(error)}
  </EmptyNote>
)

/** Several queries as one, for a page that needs all of them. */
export const together = (...all) => ({
  data: all.every((q) => q.data !== undefined) ? all.map((q) => q.data) : undefined,
  error: all.find((q) => q.data === undefined && q.error)?.error,
  isFetching: all.some((q) => q.data === undefined && q.isFetching),
  refetch: () => all.filter((q) => q.data === undefined).forEach((q) => void q.refetch()),
})

/** What was loaded, or what stands in for it while it loads or when that fails. */
export function Loaded({ query, children, loading }) {
  if (query.data !== undefined) return children(query.data)
  if (query.error && !query.isFetching) return <LoadFailed error={query.error} onRetry={() => void query.refetch()} />
  return loading ?? <Loading />
}

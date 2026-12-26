import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query'
import { api } from './client'

/** What the API sent. The client in client.js already tries again while the server wakes up. */
export const queries = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 10_000, refetchOnWindowFocus: true } },
})

/** Loads a path of the API and keeps it fresh. `keep` shows the old list while a filter loads the new one. */
export const useGet = (path, query, { keep, ...options } = {}) =>
  useQuery({
    queryKey: [path, query ?? {}],
    queryFn: ({ signal }) => api.get(path, query, signal),
    placeholderData: keep ? keepPreviousData : undefined,
    ...options,
  })

/** After a change anything on screen can be out of date, so it is loaded again in the background. */
export const refreshAll = () => queries.invalidateQueries()

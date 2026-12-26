import { useState } from 'react'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { asBool, asMaps, textOr } from '@/lib/json'
import { plural } from '@/lib/text'
import { Note, Pill } from '@/ui/basics'
import { Button } from '@/ui/button'
import { Select } from '@/ui/fields'
import { LeaveGuard, useAction } from '@/ui/form'
import { Loaded, together } from '@/ui/states'
import { Grid, Page, Records, Section, useAccess, withChange } from './parts'

const scopes = [
  ['own_branch', 'Own branch'],
  ['view_only', 'View only'],
  ['all_branches', 'All branches'],
  ['none', 'No access'],
]

const savedScope = (p) => (asBool(p.branch_manager_allowed) ? textOr(p.branch_manager_scope, 'own_branch') : 'none')
const Scope = ({ scope }) =>
  scope === 'none' ? <Note>No access</Note> : <Pill>{scopes.find(([key]) => key === scope)?.[1] ?? scope}</Pill>

/** What each role of the portal can see and do. Only the Director can change it. */
export function Permissions() {
  const { director, canOpen } = useAccess()
  const permissions = useGet('/roles-permissions')
  const staff = useGet('/staff', undefined, { enabled: canOpen('/director/staff') })
  const { busy, run } = useAction()
  /** What was picked for the Branch Manager but not saved yet. */
  const [changes, setChanges] = useState({})
  const changed = Object.keys(changes).length > 0

  const pick = (p, scope) => setChanges((now) => withChange(now, p.permission_key, scope, savedScope(p)))
  const save = async () => {
    const list = Object.entries(changes).map(([key, scope]) => ({
      permission_key: key,
      branch_manager_allowed: scope !== 'none',
      branch_manager_scope: scope,
    }))
    const saved = await run(async () => {
      await api.put('/roles-permissions', { permissions: list })
      await permissions.refetch()
    }, 'Permissions saved.')
    if (saved) setChanges({})
  }

  return (
    <Page
      title="Roles & Permissions"
      subtitle={director ? 'Decide what each web role can see and do' : 'What each web role can see and do'}
      actions={
        director && (
          <Button busy={busy} disabled={!changed} onClick={() => void save()}>
            Save changes
          </Button>
        )
      }
    >
      <LeaveGuard active={changed} />
      <Loaded query={together(permissions)}>
        {([list]) => (
          <>
            <Grid min="two">
              <Section
                title="School Director"
                note="Oversees every branch. Full access, and the only role that approves requests and changes permissions."
              >
                <Pill>All branches</Pill>
              </Section>
              <Section
                title="Branch Manager"
                note="Runs one branch. Sees only that branch, and sends hiring, leave and budget requests to the Director."
              >
                <div className="flex flex-wrap gap-2">
                  <Pill tone="warning">Own branch only</Pill>
                  {director && staff.data && (
                    <Pill tone="success">
                      {plural(asMaps(staff.data).filter((s) => s.role === 'branch_manager').length, 'user')}
                    </Pill>
                  )}
                </div>
              </Section>
            </Grid>
            <Records
              title="Permissions"
              empty="No permissions are set up yet."
              rows={asMaps(list)}
              rowKey={(p) => p.permission_key}
              columns={[
                { title: 'Permission', cell: (p) => textOr(p.label) },
                {
                  title: 'School Director',
                  cell: (p) => <Scope scope={asBool(p.director_allowed) ? textOr(p.director_scope) : 'none'} />,
                },
                {
                  title: 'Branch Manager',
                  cell: (p) => {
                    const scope = changes[p.permission_key] ?? savedScope(p)
                    if (!director) return <Scope scope={scope} />
                    return (
                      <Select
                        hideLabel
                        className="max-w-44"
                        label={`Branch Manager: ${textOr(p.label)}`}
                        // Managers never get every branch, but an older setting may still say so.
                        options={scopes.filter(([key]) => key !== 'all_branches' || scope === key)}
                        value={scope}
                        disabled={busy}
                        onChange={(value) => pick(p, value)}
                      />
                    )
                  },
                },
              ]}
            />
          </>
        )}
      </Loaded>
    </Page>
  )
}

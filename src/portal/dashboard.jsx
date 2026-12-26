import { useState } from 'react'
import { MdRefresh, MdSearch, MdSearchOff } from 'react-icons/md'
import { useSearchParams } from 'react-router'
import { refreshAll, useGet } from '@/api/queries'
import { asInt, asMap, asMaps, asNum, textOr } from '@/lib/json'
import { branchLabel, relationName } from '@/lib/portal'
import { joinText, percentText, plural } from '@/lib/text'
import { agoText } from '@/lib/time'
import { Avatar, EmptyNote, Pill } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { FilterPills } from '@/ui/fields'
import { Loaded } from '@/ui/states'
import {
  count,
  Grid,
  Page,
  PageLoading,
  ProgressBar,
  RecordList,
  RecordRow,
  Section,
  Split,
  Stat,
  StatusPill,
  useAccess,
} from './parts'
import { SearchBox } from './shell'

export function Dashboard() {
  const { user, can, canOpen } = useAccess()
  const wholeSchool = can('view_school_dashboard', true)
  const query = useGet('/director/dashboard')
  return (
    <Page
      title={wholeSchool ? 'School overview' : 'Branch overview'}
      subtitle={wholeSchool ? 'All branches' : branchLabel(user)}
      actions={
        <Button
          kind="soft"
          icon={MdRefresh}
          busy={query.isFetching && Boolean(query.data)}
          disabled={query.isFetching}
          onClick={() => void refreshAll()}
        >
          Refresh
        </Button>
      }
    >
      <Loaded query={query} loading={<PageLoading stats={4} />}>
        {(data) => {
          const kpis = asMap(data.kpis)
          const branches = asMaps(data.branches)
          const target = asNum(kpis.attendance_target) ?? 95
          const today = asNum(kpis.attendance_today)
          return (
            <>
              <Grid>
                <Stat
                  label="Students"
                  value={count(kpis.students)}
                  pill={<Pill>{plural(branches.length, 'branch', 'branches')}</Pill>}
                />
                <Stat label="Teachers" value={count(kpis.teachers)} note="teaching staff" />
                <Stat
                  label="Attendance today"
                  value={percentText(today)}
                  note={today === null && 'not marked yet'}
                  pill={
                    today !== null && (
                      <Pill tone={today >= target ? 'success' : 'warning'}>Target {percentText(target)}</Pill>
                    )
                  }
                />
                <Stat label="Average grade" value={percentText(kpis.average_grade)} note="all graded work" />
              </Grid>
              <Split>
                <Section
                  title="Branches"
                  action={
                    <ButtonLink small kind="text" to="/director/branches">
                      View all
                    </ButtonLink>
                  }
                >
                  <RecordList empty="No branches found.">
                    {branches.map((b) => (
                      <RecordRow
                        key={b.id}
                        to={canOpen(`/director/branches/${b.id}`) ? `/director/branches/${b.id}` : undefined}
                        title={textOr(b.name)}
                        subtitle={joinText([
                          b.city,
                          `${count(b.students_count)} of ${count(b.student_capacity)} places taken`,
                        ])}
                        end={<StatusPill status={b.status} />}
                        below={
                          <ProgressBar
                            progress={count(b.students_count) / Math.max(1, count(b.student_capacity))}
                            color={b.status === 'needs_attention' ? 'danger' : 'primary'}
                          />
                        }
                      />
                    ))}
                  </RecordList>
                </Section>
                <Section
                  title="Pending approvals"
                  action={
                    <ButtonLink small kind="text" to="/director/approvals">
                      Review all
                    </ButtonLink>
                  }
                >
                  <RecordList empty="No pending requests.">
                    {asMaps(data.pending_approvals).map((a) => (
                      <RecordRow
                        key={a.id}
                        to={`/director/approvals?request=${a.id}`}
                        title={textOr(a.title)}
                        subtitle={joinText([relationName(a.branch), relationName(a.requester), agoText(a.created_at)])}
                        end={<StatusPill status={a.status} />}
                      />
                    ))}
                  </RecordList>
                </Section>
              </Split>
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}

// ── Search ───────────────────────────────────────────────────────────────────

const kinds = [
  ['students', 'Students'],
  ['teachers', 'Teachers'],
  ['classes', 'Classes'],
]

export function Search() {
  const [params] = useSearchParams()
  const text = params.get('q') ?? ''
  const query = useGet('/director/search', { q: text }, { enabled: text !== '' })
  const [only, setOnly] = useState('all')
  const found = asMap(query.data)
  const total = kinds.reduce((sum, [kind]) => sum + asMaps(found[kind]).length, 0)
  return (
    <Page title="Search results" subtitle={query.data && `${plural(total, 'match', 'matches')} for “${text}”`}>
      <div className="md:hidden">
        <SearchBox autoFocus={!text} />
      </div>
      {!text ? (
        <EmptyNote icon={MdSearch} title="Search your school">
          Type a name, email, or subject in the search field.
        </EmptyNote>
      ) : (
        <Loaded query={query}>
          {() =>
            total === 0 ? (
              <EmptyNote icon={MdSearchOff} title={`No results for “${text}”`}>
                Check the spelling, or try a shorter word.
              </EmptyNote>
            ) : (
              <>
                <FilterPills
                  label="Show"
                  options={[
                    ['all', `All (${total})`],
                    ...kinds.map(([kind, name]) => [kind, `${name} (${asMaps(found[kind]).length})`]),
                  ]}
                  value={only}
                  onChange={setOnly}
                />
                {kinds
                  .filter(([kind]) => (only === 'all' ? asMaps(found[kind]).length > 0 : only === kind))
                  .map(([kind, name]) => (
                    <Section key={kind} title={name}>
                      <RecordList empty={`No ${kind} found.`}>
                        {asMaps(found[kind]).map((item) => (
                          <Match key={item.id} kind={kind} item={item} />
                        ))}
                      </RecordList>
                    </Section>
                  ))}
              </>
            )
          }
        </Loaded>
      )}
    </Page>
  )
}

function Match({ kind, item }) {
  const { canOpen } = useAccess()
  const [badge, details, path] = {
    students: ['Student', [item.email, item.grade_level], `/director/students/${asInt(item.id)}`],
    teachers: ['Teacher', [item.email, item.subject], `/director/staff/${asInt(item.id)}`],
    classes: ['Class', [item.subject, relationName(item.teacher, 'Unassigned')], ''],
  }[kind]
  return (
    <RecordRow
      leading={<Avatar name={item.name} size={36} />}
      title={textOr(item.name)}
      subtitle={joinText(details)}
      end={<Pill>{badge}</Pill>}
      to={path && canOpen(path) ? path : undefined}
    />
  )
}

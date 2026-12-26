import { useState } from 'react'
import { MdAdd } from 'react-icons/md'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { isTeacher, useUser } from '@/api/session'
import { need } from '@/lib/checks'
import { asBool, asInt, asMap, asMaps, asNum, textOr } from '@/lib/json'
import { joinText, matches, numberText, percentText, plural } from '@/lib/text'
import { dayText, months, parseTime } from '@/lib/time'
import { Avatar, Card, ListCard, Note, Row, SectionTitle } from '@/ui/basics'
import { Button } from '@/ui/button'
import { Dialog } from '@/ui/dialog'
import { ChoicePills, Field, SearchField, TextField } from '@/ui/fields'
import { Form, FormProblem, SubmitButton, useAction, useForm } from '@/ui/form'
import { Loaded } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { MessageLink } from './classes'
import { ClassPage, GradeHero, QuoteBox, useClass } from './parts'
import { GradeReport } from './roster'

export const Grades = () => (isTeacher(useUser()) ? <GradeReport /> : <MyGrades />)

function MyGrades() {
  const { id } = useClass()
  const query = useGet(`/classes/${id}/my-grades`)
  return (
    <ClassPage title="Grade Breakdown">
      {() => (
        <Loaded query={query}>
          {(data) => {
            const top = asInt(data.top_percent)
            const recent = asMaps(data.recent)
            const progress = asMaps(data.term_progress)
            const visible = asBool(data.grades_visible)
            return (
              <>
                <div className="grid items-stretch gap-4 lg:grid-cols-2">
                  <GradeHero
                    label={joinText(['Current grade', top !== null && top <= 50 && `top ${top}%`])}
                    grade={data.average_grade}
                    letter={data.letter}
                    visible={visible}
                    detail={`${asInt(data.completed) ?? 0} of ${plural(asInt(data.total) ?? 0, 'assignment')} completed`}
                  />
                  {/* A line needs at least two months. */}
                  {progress.length > 1 && (
                    <Card>
                      <h2 className="mb-3 text-heading">Progress</h2>
                      <ProgressChart points={progress} />
                    </Card>
                  )}
                </div>
                {visible && <SectionTitle title="Graded work" />}
                {visible && recent.length === 0 && <Note>Nothing has been graded yet.</Note>}
                <div className="grid gap-4 lg:grid-cols-2">
                  {recent.map((g, i) => {
                    const graded = parseTime(g.graded_at)
                    return (
                      <Card key={textOr(g.id, String(i))} className="p-4">
                        <div className="flex items-start gap-3">
                          <h3 className="min-w-0 grow text-heading wrap-anywhere">{textOr(g.title)}</h3>
                          <span className="font-semibold whitespace-nowrap text-primary-text">
                            {joinText([percentText(g.percent), g.letter], ' ')}
                          </span>
                        </div>
                        <Note>
                          {joinText([
                            `${numberText(g.score)} of ${numberText(g.points)} points`,
                            graded && dayText(graded),
                          ])}
                        </Note>
                        {textOr(g.feedback) && (
                          <div className="mt-3">
                            <QuoteBox>{textOr(g.feedback)}</QuoteBox>
                          </div>
                        )}
                      </Card>
                    )
                  })}
                </div>
              </>
            )
          }}
        </Loaded>
      )}
    </ClassPage>
  )
}

/** The average per month as a line, with the numbers below it. */
function ProgressChart({ points }) {
  const values = points.map((p) => asNum(p.average) ?? 0)
  const names = points.map((p) => months[Number(String(p.month).split('-').pop()) - 1] ?? '')
  const low = Math.max(0, Math.min(...values) - 5)
  const range = Math.max(1, Math.min(100, Math.max(...values) + 5) - low)
  const width = 400
  // Each point is above the middle of its column of text.
  const at = values.map((v, i) => [((i + 0.5) * width) / values.length, 84 - (78 * (v - low)) / range])
  return (
    <div>
      <svg aria-hidden viewBox={`0 0 ${width} 90`} preserveAspectRatio="none" className="h-24 w-full overflow-visible">
        {[1, 45, 89].map((y) => (
          <line key={y} x1={0} x2={width} y1={y} y2={y} className="stroke-divider" vectorEffect="non-scaling-stroke" />
        ))}
        <polyline
          points={at.map((p) => p.join(',')).join(' ')}
          fill="none"
          strokeWidth={2.5}
          strokeLinejoin="round"
          className="stroke-primary-text"
          vectorEffect="non-scaling-stroke"
        />
        {/* Lines without length and with round ends stay round when the drawing is stretched. */}
        {at.map(([x, y]) => (
          <line
            key={x}
            x1={x}
            y1={y}
            x2={x}
            y2={y}
            strokeWidth={9}
            strokeLinecap="round"
            className="stroke-primary-text"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <ol className="mt-2 flex text-center text-xs text-muted">
        {values.map((v, i) => (
          <li key={i} className="min-w-0 grow basis-0">
            <span className="block font-medium text-ink">{percentText(v)}</span>
            {names[i]}
          </li>
        ))}
      </ol>
    </div>
  )
}

// ── Classmates and study groups ──────────────────────────────────────────────

const days = [
  ['Monday', 'Mon'],
  ['Tuesday', 'Tue'],
  ['Wednesday', 'Wed'],
  ['Thursday', 'Thu'],
  ['Friday', 'Fri'],
  ['Saturday', 'Sat'],
  ['Sunday', 'Sun'],
]

export function Classmates() {
  const { id } = useClass()
  const me = useUser()
  const roster = useGet(`/classes/${id}/students`)
  const groups = useGet(`/classes/${id}/study-groups`)
  const { busy, run } = useAction()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)

  return (
    <ClassPage title="Classmates">
      {() => (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            <SectionTitle
              title="Study groups"
              action={
                <Button small kind="text" icon={MdAdd} onClick={() => setCreating(true)}>
                  New group
                </Button>
              }
            />
            <Loaded query={groups}>
              {(data) =>
                asMaps(data).length === 0 ? (
                  <Note>No study groups yet. Start one and your classmates can join.</Note>
                ) : (
                  <ListCard>
                    {asMaps(data).map((g) => {
                      const joined = asBool(g.joined)
                      const path = `/study-groups/${g.id}/join`
                      return (
                        <Row
                          key={g.id}
                          title={textOr(g.name)}
                          subtitle={joinText([
                            plural(asInt(g.members_count) ?? 0, 'member'),
                            g.meets_on && `meets ${g.meets_on}s`,
                          ])}
                          end={
                            <Button
                              small
                              kind={joined ? 'soft' : 'primary'}
                              disabled={busy}
                              onClick={() => void run(() => (joined ? api.delete(path) : api.post(path)))}
                              aria-label={`${joined ? 'Leave' : 'Join'} ${textOr(g.name)}`}
                            >
                              {joined ? 'Leave' : 'Join'}
                            </Button>
                          }
                        />
                      )
                    })}
                  </ListCard>
                )
              }
            </Loaded>
          </section>
          <section className="space-y-3">
            <Loaded query={roster}>
              {(data) => {
                const students = asMaps(asMap(data).students).filter((s) => asInt(s.id) !== asInt(me.id))
                const shown = students.filter((s) => matches(search, [s.name]))
                return (
                  <>
                    <SectionTitle title="Classmates" subtitle={plural(students.length, 'person', 'people')} />
                    {students.length === 0 ? (
                      <Note>Nobody else has joined yet.</Note>
                    ) : (
                      <>
                        <SearchField hint="Search classmates" value={search} onChange={setSearch} />
                        {shown.length === 0 ? (
                          <Note className="text-center text-muted">No classmate matches.</Note>
                        ) : (
                          <ListCard>
                            {shown.map((s) => (
                              <Row
                                key={s.id}
                                leading={<Avatar name={s.name} url={s.avatar_url} />}
                                title={textOr(s.name, 'Student')}
                                end={<MessageLink person={s} />}
                              />
                            ))}
                          </ListCard>
                        )}
                      </>
                    )}
                  </>
                )
              }}
            </Loaded>
          </section>
          {creating && <NewGroup path={`/classes/${id}/study-groups`} onClose={() => setCreating(false)} />}
        </div>
      )}
    </ClassPage>
  )
}

function NewGroup({ path, onClose }) {
  const form = useForm({ name: '', day: '' }, { name: need('Enter a name for the group.') })
  const create = form.submit(async (v) => {
    await api.post(path, { name: v.name.trim(), meets_on: v.day || null })
    return () => {
      onClose()
      showMessage('Study group created.')
    }
  })
  return (
    <Dialog isForm title="New study group" onClose={onClose}>
      <Form form={form} onSubmit={create} guard={false}>
        <TextField label="Name" hint="e.g. Lab partners" autoFocus {...form.field('name')} />
        <Field id="meets" label="Meets on (optional)" group>
          <ChoicePills
            label="Meets on"
            options={days}
            selected={form.values.day ? [form.values.day] : []}
            onPick={(day) => form.set({ day: form.values.day === day ? '' : day })}
          />
        </Field>
        <FormProblem form={form} />
        <SubmitButton form={form} wide>
          Create group
        </SubmitButton>
      </Form>
    </Dialog>
  )
}

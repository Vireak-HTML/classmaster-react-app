import { useState } from 'react'
import { MdAdd, MdOutlineTaskAlt } from 'react-icons/md'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { need } from '@/lib/checks'
import { cx } from '@/lib/cx'
import { asInt, asMap, asMaps, textOr } from '@/lib/json'
import { moneyText, parseAmount, relationName } from '@/lib/portal'
import { joinText } from '@/lib/text'
import { agoText, dateText } from '@/lib/time'
import { Avatar, EmptyNote } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { askForText, confirm, Dialog } from '@/ui/dialog'
import { FilterPills, Select, TextArea, TextField } from '@/ui/fields'
import { Form, useAction, useForm } from '@/ui/form'
import { Loaded, Loading } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { count, DialogEnd, Info, Page, Pair, Section, StatusPill, useAccess, useFilter } from './parts'

const statuses = ['all', 'pending', 'needs_info', 'approved', 'rejected']

/** Requests from Branch Managers, with the chosen one beside the list, or below it on a phone. */
export function Approvals() {
  const { director } = useAccess()
  const query = useGet('/approvals')
  const requests = asMaps(query.data)
  const [status, setStatus] = useFilter('status')
  const [selectedId, setSelected] = useFilter('request')
  const [asking, setAsking] = useState(false)
  // Directors start with what waits for them; managers start with everything they asked for.
  const filter = statuses.find((s) => s === status) ?? (director ? 'pending' : 'all')
  const of = (s) => requests.filter((r) => s === 'all' || r.status === s)
  const shown = of(filter)
  const selected = shown.find((r) => String(r.id) === selectedId) ?? shown[0]
  const pending = of('pending').length

  return (
    <Page
      title="Approvals"
      subtitle={
        !query.data
          ? 'Requests from Branch Managers'
          : director
            ? `${pending} waiting for your decision`
            : `${pending} waiting for the School Director`
      }
      actions={
        !director && (
          <Button icon={MdAdd} disabled={!query.data} onClick={() => setAsking(true)}>
            New request
          </Button>
        )
      }
    >
      <Loaded query={query}>
        {() => (
          <>
            <FilterPills
              label="Status"
              options={[
                ['all', `All (${requests.length})`],
                ['pending', `Pending (${pending})`],
                ['needs_info', `Needs info (${of('needs_info').length})`],
                ['approved', 'Approved'],
                ['rejected', 'Rejected'],
              ]}
              value={filter}
              onChange={setStatus}
            />
            {!selected ? (
              director && filter === 'pending' ? (
                <EmptyNote
                  icon={MdOutlineTaskAlt}
                  title="All caught up"
                  action={
                    requests.length > 0 && (
                      <Button kind="soft" onClick={() => setStatus('all')}>
                        View past requests
                      </Button>
                    )
                  }
                >
                  New requests from Branch Managers will show up here.
                </EmptyNote>
              ) : (
                <EmptyNote title={requests.length === 0 ? 'No requests yet' : 'No requests here'}>
                  {requests.length === 0 &&
                    !director &&
                    'Use “New request” to ask for a hire, a class, leave or a budget.'}
                </EmptyNote>
              )
            ) : (
              <div className="grid items-start gap-4.5 lg:grid-cols-[7fr_4fr]">
                <ul className="min-w-0 space-y-3">
                  {shown.map((r) => (
                    <li key={r.id} className="space-y-3">
                      <RequestCard r={r} selected={r === selected} onSelect={() => setSelected(String(r.id))} />
                      {r === selected && (
                        <div className="lg:hidden">
                          <Details r={r} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] overflow-y-auto lg:block">
                  <Details r={selected} key={selected.id} />
                </div>
              </div>
            )}
          </>
        )}
      </Loaded>
      {asking && <NewRequest onClose={() => setAsking(false)} />}
    </Page>
  )
}

const RequestCard = ({ r, selected, onSelect }) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onSelect}
    className={cx(
      'card flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors',
      selected ? 'border-primary ring-1 ring-primary' : 'hover:bg-hover',
    )}
  >
    <Avatar name={textOr(r.type, '?').charAt(0)} size={36} />
    <span className="min-w-0 grow">
      <span className="block text-body font-semibold wrap-anywhere">{textOr(r.title)}</span>
      <span className="block text-detail text-muted">
        {joinText([relationName(r.branch), relationName(r.requester), agoText(r.created_at)])}
      </span>
    </span>
    <StatusPill status={r.status} />
  </button>
)

function Details({ r }) {
  const { user, director, can } = useAccess()
  const { busy, run } = useAction()
  const path = `/approvals/${r.id}`
  const who = relationName(r.requester, 'The requester')
  const mine = asInt(r.requested_by ?? asMap(r.requester).id) === asInt(user.id)
  // A manager may be allowed to decide, but never on their own request.
  const canDecide =
    ['pending', 'needs_info'].includes(r.status) && (director || (can('approve_reject_requests') && !mine))
  const hire = r.type === 'hire'
  const canCarryOut = r.status === 'approved' && (hire || r.type === 'class')
  const [rejecting, setRejecting] = useState(false)

  const approve = async () => {
    const sure = await confirm({
      title: 'Approve this request?',
      message: `${who} will be told right away that “${textOr(r.title)}” was approved.`,
      action: 'Approve',
      danger: false,
    })
    if (sure) await run(() => api.post(`${path}/approve`, {}), 'Request approved.')
  }
  const askInfo = async () => {
    const question = await askForText({
      title: 'Ask for more information',
      label: 'What do you need to know?',
      hint: 'e.g. Please add a cost estimate',
      action: 'Send question',
      required: 'Enter your question.',
    })
    if (question) await run(() => api.post(`${path}/ask-info`, { director_note: question }), 'Question sent.')
  }
  const reply = async () => {
    const answer = await askForText({
      title: 'Reply to the School Director',
      label: textOr(r.director_note, 'Your answer'),
      hint: 'Write your answer',
      action: 'Send reply',
      required: 'Enter your answer.',
    })
    if (answer)
      await run(
        () => api.post(`${path}/reply`, { requester_reply: answer }),
        'Reply sent. The request is waiting for a decision again.',
      )
  }

  const facts = [
    ['Type', requestTypes[r.type]?.label ?? textOr(r.type)],
    ['Requested by', `${relationName(r.requester)}, ${relationName(r.branch)}`],
    ['Position or subject', textOr(r.position_or_subject)],
    ...(r.amount !== null && r.amount !== undefined ? [['Amount', moneyText(r.amount)]] : []),
    ['Needed from', dateText(r.needed_from)],
    ...(r.needed_until ? [['Needed until', dateText(r.needed_until)]] : []),
    ['Reason', textOr(r.reason)],
    ...(count(r.classes_affected) > 0 ? [['Classes affected', count(r.classes_affected)]] : []),
    ...(textOr(r.director_note) ? [['Note from the School Director', textOr(r.director_note)]] : []),
    ...(textOr(r.requester_reply) ? [['Reply', textOr(r.requester_reply)]] : []),
    ...(canCarryOut && r.fulfilled_at ? [[hire ? 'Teacher added' : 'Class created', dateText(r.fulfilled_at)]] : []),
  ]
  return (
    <Section title="Request details">
      <dl className="space-y-3.5">
        {facts.map(([label, value]) => (
          <Info key={label} label={label}>
            {value}
          </Info>
        ))}
      </dl>
      <div className="mt-4.5 flex flex-wrap gap-2 empty:hidden">
        {/* Opens the matching form, already filled in. */}
        {canCarryOut && !r.fulfilled_at && (
          <ButtonLink to={`/director/approvals/${r.id}/${hire ? 'staff' : 'class'}`}>
            {hire ? 'Add teacher' : 'Create class'}
          </ButtonLink>
        )}
        {r.status === 'needs_info' && mine && (
          <Button disabled={busy} onClick={() => void reply()}>
            Reply
          </Button>
        )}
        {canDecide && (
          <>
            <Button disabled={busy} onClick={() => void approve()}>
              Approve
            </Button>
            <Button kind="danger" disabled={busy} onClick={() => setRejecting(true)}>
              Reject
            </Button>
            <Button kind="soft" disabled={busy} onClick={() => void askInfo()}>
              Ask for info
            </Button>
          </>
        )}
      </div>
      {rejecting && (
        <Reject
          path={path}
          recipient={relationName(r.requester, 'the requester')}
          onClose={() => setRejecting(false)}
        />
      )}
    </Section>
  )
}

const reasons = ['Not needed right now', 'Exceeds budget', 'Insufficient details'].map((r) => [r, r])

function Reject({ path, recipient, onClose }) {
  const form = useForm({ reason: reasons[0][0], message: '' })
  const send = form.submit(async (v) => {
    await api.post(`${path}/reject`, {
      director_note: v.message.trim() ? `${v.reason}: ${v.message.trim()}` : v.reason,
    })
    return () => {
      onClose()
      showMessage('Request rejected.')
    }
  })
  return (
    <Dialog isForm title="Reject this request?" onClose={onClose}>
      <Form form={form} onSubmit={send} guard={false}>
        <Select label="Reason" options={reasons} {...form.field('reason')} />
        <TextArea
          label={`Message to ${recipient} (optional)`}
          hint="Add a short explanation"
          rows={3}
          {...form.field('message')}
        />
        <DialogEnd danger form={form} action="Reject" onClose={onClose} />
      </Form>
    </Dialog>
  )
}

/** What a manager can ask for: its name, what its subject field asks for, and how the title of the request starts. */
const requestTypes = {
  hire: { label: 'Hire request', subject: 'Position or subject', hint: 'e.g. Physics teacher', title: 'New hire' },
  class: { label: 'New class request', subject: 'Class or subject', hint: 'e.g. Grade 9 Biology', title: 'New class' },
  leave: { label: 'Leave request', subject: 'Kind of leave', hint: 'e.g. Medical', title: 'Leave' },
  budget: { label: 'Budget request', subject: 'What is it for?', hint: 'e.g. Lab equipment', title: 'Budget' },
  schedule: {
    label: 'Schedule change',
    subject: 'Class to change',
    hint: 'e.g. Grade 8 Mathematics',
    title: 'Schedule change',
  },
}

function NewRequest({ onClose }) {
  const { user, canOpen } = useAccess()
  const mayPick = canOpen('/director/staff')
  const staff = useGet('/staff', undefined, { enabled: mayPick })
  const people = asMaps(staff.data)
  const form = useForm(
    { type: 'hire', person: '', subject: '', amount: '', from: '', until: '', reason: '' },
    {
      person: (id, v) => (v.type === 'leave' && !id ? 'Choose who it is for.' : undefined),
      subject: need('Fill this in.'),
      amount: (text, v) =>
        v.type === 'budget' && !((parseAmount(text) ?? 0) > 0) ? 'Enter the amount as a number, like 1500.' : undefined,
      from: (day, v) => (v.type === 'leave' && !day ? 'Choose the first day.' : undefined),
      until: (day, v) =>
        v.type === 'leave' && day && day < v.from ? 'The last day is before the first day.' : undefined,
      reason: need('Enter a reason.'),
    },
  )
  const type = requestTypes[form.values.type]
  const leave = form.values.type === 'leave'
  const send = form.submit(async (v) => {
    const subject = v.subject.trim()
    const person = people.find((p) => String(p.id) === v.person)
    await api.post('/approvals', {
      branch_id: user.branch_id,
      type: v.type,
      title: `${type.title}: ${leave ? textOr(person?.name) : subject}`,
      position_or_subject: subject,
      reason: v.reason.trim(),
      ...(v.from && { needed_from: v.from }),
      ...(leave && { staff_id: Number(v.person), ...(v.until && { needed_until: v.until }) }),
      ...(v.type === 'budget' && { amount: parseAmount(v.amount) }),
    })
    return () => {
      onClose()
      showMessage('Request sent to the School Director.')
    }
  })
  return (
    <Dialog isForm title="New request" onClose={onClose}>
      {mayPick && !staff.data ? (
        <Loaded query={staff} loading={<Loading blocks={['h-14', 'h-14', 'h-24']} />}>
          {() => null}
        </Loaded>
      ) : (
        <Form form={form} onSubmit={send} guard={false}>
          <Select
            label="Type"
            options={Object.entries(requestTypes).map(([key, t]) => [key, t.label])}
            {...form.field('type')}
          />
          {leave && (
            <Select
              label="Who is it for?"
              hint="Choose"
              options={people.map((p) => [String(p.id), textOr(p.name)])}
              {...form.field('person')}
            />
          )}
          <TextField label={type.subject} hint={type.hint} {...form.field('subject')} />
          {form.values.type === 'budget' && (
            <TextField label="Amount (USD)" hint="e.g. 1500" prefix="$" inputMode="decimal" {...form.field('amount')} />
          )}
          {leave ? (
            <Pair>
              <TextField label="First day" type="date" {...form.field('from')} />
              <TextField label="Last day (optional)" type="date" min={form.values.from} {...form.field('until')} />
            </Pair>
          ) : (
            <TextField label="Needed from (optional)" type="date" {...form.field('from')} />
          )}
          <TextArea label="Reason" hint="What should the School Director know?" rows={3} {...form.field('reason')} />
          <DialogEnd form={form} action="Send request" onClose={onClose} />
        </Form>
      )}
    </Dialog>
  )
}

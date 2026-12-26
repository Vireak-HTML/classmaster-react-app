import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { need } from '@/lib/checks'
import { asInt, asMap, asMaps, textOr } from '@/lib/json'
import { isDirector } from '@/lib/portal'
import { plural } from '@/lib/text'
import { agoText, clockText, dateText, isoDate, parseTime } from '@/lib/time'
import { Notice } from '@/ui/basics'
import { Button } from '@/ui/button'
import { confirm, Dialog } from '@/ui/dialog'
import { ChoicePills, Field, TextArea, TextField } from '@/ui/fields'
import { Form, FormProblem, SubmitButton, useAction, useForm, useLeave } from '@/ui/form'
import { Loaded } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import {
  BarRow,
  Bars,
  count,
  DialogEnd,
  Page,
  Pair,
  RecordList,
  RecordRow,
  Section,
  Split,
  StatusPill,
  today,
  useAccess,
} from './parts'

const home = '/director/announcements'

const audienceOf = (a) =>
  ({ teachers: 'Teachers', students: 'Students', parents: 'Parents' })[textOr(a.audience)] ??
  (a.branch_id ? 'Everyone in the branch' : 'All branches')

/** "2 h ago" once sent, or the date and time it is planned for. */
function timeOf(a) {
  if (a.status !== 'scheduled') return agoText(a.sent_at ?? a.created_at)
  const at = parseTime(a.scheduled_at)
  return at ? `${dateText(isoDate(at))}, ${clockText(at.getHours(), at.getMinutes())}` : 'Not sent'
}

export function Announcements() {
  const { can } = useAccess()
  const canSend = can('send_announcements')
  const query = useGet('/announcements')
  const recent = (
    <Section title="Recent announcements">
      <Loaded query={query}>
        {(data) => (
          <RecordList empty="Nothing sent yet.">
            {asMaps(data).map((a) => (
              <RecordRow
                key={a.id}
                to={`${home}/${a.id}`}
                title={textOr(a.title)}
                subtitle={`${audienceOf(a)} · ${timeOf(a)}`}
                end={<StatusPill status={a.status} />}
              />
            ))}
          </RecordList>
        )}
      </Loaded>
    </Section>
  )
  return (
    <Page
      title="Announcements"
      subtitle={canSend ? 'Message branches, teachers, students and parents' : 'Messages for you and your branch'}
    >
      {canSend ? (
        <Split>
          <Composer />
          {recent}
        </Split>
      ) : (
        recent
      )}
    </Page>
  )
}

function Composer() {
  const { user } = useAccess()
  const navigate = useNavigate()
  const [planning, setPlanning] = useState(null)
  const form = useForm(
    { audience: 'all_branches', title: '', message: '' },
    { title: need('Enter a title.'), message: need('Enter a message.') },
  )
  const audiences = [
    ['all_branches', isDirector(user) ? 'All branches' : 'Everyone in my branch'],
    ['teachers', 'Teachers'],
    ['students', 'Students'],
    ['parents', 'Parents'],
  ]

  const post = async (v, at) => {
    const created = await api.post('/announcements', {
      audience: v.audience,
      title: v.title.trim(),
      message: v.message.trim(),
      ...(at && { scheduled_at: at.toISOString() }),
    })
    return () => {
      navigate(`${home}/${created.id}`)
      showMessage(at ? 'Announcement saved.' : 'Announcement sent.')
    }
  }
  const send = form.submit((v) => post(v))
  return (
    <Section title="New announcement">
      <Form form={form} onSubmit={send}>
        <Field id="audience" label="Send to" group>
          <ChoicePills
            label="Send to"
            options={audiences}
            selected={[form.values.audience]}
            onPick={(audience) => form.set({ audience })}
          />
        </Field>
        {form.values.audience === 'parents' && (
          <Notice>Parents do not have accounts yet, so nobody will receive this.</Notice>
        )}
        <TextField label="Title" hint="e.g. Parent meeting on Friday" maxLength={255} {...form.field('title')} />
        <TextArea label="Message" hint="Write your announcement" rows={5} {...form.field('message')} />
        <FormProblem form={form} />
        <div className="flex flex-wrap gap-2.5 max-sm:*:grow">
          <SubmitButton form={form}>Send now</SubmitButton>
          {/* Checks the title and the message first, like sending does. */}
          <Button
            kind="soft"
            disabled={form.busy}
            onClick={() => (form.check() ? setPlanning(form.values) : undefined)}
          >
            Schedule
          </Button>
        </div>
      </Form>
      {planning && (
        <Plan
          onClose={() => setPlanning(null)}
          onSave={async (at) => {
            const done = await post(planning, at)
            form.markSaved()
            return done
          }}
        />
      )}
    </Section>
  )
}

function Plan({ onSave, onClose }) {
  const [soon] = useState(() => new Date(Date.now() + 3_600_000))
  const two = (n) => String(n).padStart(2, '0')
  const at = (day, time) => new Date(`${day}T${time}`)
  const form = useForm(
    { day: isoDate(soon), time: `${two(soon.getHours())}:${two(soon.getMinutes())}` },
    {
      day: need('Choose a day.'),
      time: (time, v) =>
        !time ? 'Choose a time.' : v.day && at(v.day, time) <= new Date() ? 'Choose a time in the future.' : undefined,
    },
  )
  const save = form.submit((v) => onSave(at(v.day, v.time)))
  return (
    <Dialog isForm title="Schedule announcement" onClose={onClose}>
      <Form form={form} onSubmit={save} guard={false}>
        <Notice tone="info">
          Scheduled announcements do not go out by themselves yet. Open it and choose “Send now” when it is time.
        </Notice>
        <Pair>
          <TextField label="Day" type="date" min={today()} {...form.field('day')} />
          <TextField label="Time" type="time" {...form.field('time')} />
        </Pair>
        <DialogEnd form={form} action="Save" onClose={onClose} />
      </Form>
    </Dialog>
  )
}

export function Announcement() {
  const { announcementId } = useParams()
  const { user, director, can } = useAccess()
  const leave = useLeave()
  const path = `/announcements/${announcementId}`
  const query = useGet(path)
  const { busy, run } = useAction()
  const a = asMap(query.data)
  const loaded = Boolean(query.data)
  const planned = a.status === 'scheduled'
  /** Branch Managers can only change announcements that belong to their own branch. */
  const canManage =
    loaded &&
    (director || (can('send_announcements') && a.branch_id !== null && asInt(a.branch_id) === asInt(user.branch_id)))

  // A manager reading the Director's announcement counts as read.
  const reads = loaded && !director && asInt(a.created_by) !== asInt(user.id)
  useEffect(() => {
    if (reads) void api.post(`${path}/read`).catch(() => {})
  }, [reads, path])

  const resend = async () => {
    let sent = 0
    if (await run(async () => void (sent = count((await api.post(`${path}/resend`)).sent_to))))
      showMessage(`Sent to ${plural(sent, 'person', 'people')}.`)
  }
  const remove = async () => {
    const sure = await confirm({
      title: 'Delete this announcement?',
      message: `“${textOr(a.title)}” will be removed for everyone. This cannot be undone.`,
      action: 'Delete',
    })
    if (sure && (await run(() => api.delete(path)))) leave(home, 'Announcement deleted.')
  }

  const delivery = asMap(a.delivery)
  const delivered = count(delivery.delivered)
  return (
    <Page
      title={textOr(a.title, 'Announcement')}
      subtitle={
        loaded && (planned ? `Planned for ${timeOf(a)} · ${audienceOf(a)}` : `Sent to ${audienceOf(a)} · ${timeOf(a)}`)
      }
      parents={[['Announcements', home]]}
      actions={
        canManage && (
          <>
            <Button kind="soft" disabled={busy} onClick={() => void resend()}>
              {planned ? 'Send now' : 'Send again'}
            </Button>
            <Button kind="danger" disabled={busy} onClick={() => void remove()}>
              Delete
            </Button>
          </>
        )
      }
    >
      <Loaded query={query}>
        {() => (
          <Split sides="2-1">
            <Section title="Message">
              <p className="text-body leading-relaxed whitespace-pre-line wrap-anywhere">{textOr(a.message)}</p>
            </Section>
            <Section title="Delivery">
              {planned ? (
                <p className="text-body">
                  Not sent yet. Scheduled announcements do not go out by themselves yet, so choose “Send now” when it is
                  time.
                </p>
              ) : (
                <Bars empty="">
                  {[
                    ['Delivered', 'delivered', 'primary'],
                    ['Read', 'read', 'success'],
                    ['Not read', 'not_read', 'warning'],
                  ].map(([label, key, color]) => (
                    <BarRow
                      key={key}
                      label={label}
                      progress={delivered === 0 ? 0 : count(delivery[key]) / delivered}
                      value={count(delivery[key])}
                      color={color}
                    />
                  ))}
                </Bars>
              )}
            </Section>
          </Split>
        )}
      </Loaded>
    </Page>
  )
}

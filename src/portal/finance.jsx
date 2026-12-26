import { useState } from 'react'
import { MdAdd, MdDeleteOutline } from 'react-icons/md'
import { useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { need } from '@/lib/checks'
import { asInt, asMap, asMaps, asNum, textOr } from '@/lib/json'
import { balanceOf, branchLabel, exactMoney, invoiceStatus, moneyText, parseAmount, relationName } from '@/lib/portal'
import { joinText, matches, percentText, plural } from '@/lib/text'
import { dateText, isoDate, parseTime } from '@/lib/time'
import { Card, Pill } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { confirm, Dialog } from '@/ui/dialog'
import { FilterPills, SearchField, Select, TextField } from '@/ui/fields'
import { Form, useAction, useForm, useLeave } from '@/ui/form'
import { Loaded, together } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { FeesChart, isLowCollection } from './charts'
import { ExportButton } from './export'
import {
  branchOptions,
  DialogEnd,
  FormEnd,
  Grid,
  notInFuture,
  Page,
  PageLoading,
  Pair,
  PercentBar,
  Person,
  RecordList,
  RecordRow,
  Records,
  SearchPicker,
  Section,
  Split,
  Stat,
  StatusPill,
  Tabs,
  today,
  useAccess,
  useFilter,
} from './parts'

const home = '/director/finance'
const invoicesPath = `${home}/invoices`

const FinanceTabs = () => (
  <Tabs
    label="Finance"
    tabs={[
      ['Overview', home],
      ['Invoices', invoicesPath],
      ['Expenses', `${home}/expenses`],
    ]}
  />
)

const checkAmount = (text) => ((parseAmount(text) ?? 0) > 0 ? undefined : 'Enter an amount, like 250 or 49.50.')

export function Finance() {
  const { user, can } = useAccess()
  const query = useGet('/finance/summary')
  const branchPath = (b) => `/director/branches/${b.branch_id}/finance`
  return (
    <Page
      title="Finance"
      subtitle={`Fees and expenses · ${branchLabel(user)}`}
      tabs={<FinanceTabs />}
      actions={can('export_reports') && <ExportButton type="finance" label="Export finance report" />}
    >
      <Loaded query={query} loading={<PageLoading stats={4} />}>
        {(finance) => {
          const branches = asMaps(finance.by_branch)
          const overdue = branches
            .filter((b) => (asNum(b.overdue) ?? 0) > 0)
            .sort((a, b) => asNum(b.overdue) - asNum(a.overdue))
          return (
            <>
              <Grid>
                <Stat label="Fees collected" value={moneyText(finance.fees_collected)} note="all invoices" />
                <Stat label="Outstanding" value={moneyText(finance.outstanding)} note="still to be paid" />
                <Stat
                  label="Collection rate"
                  value={percentText(finance.collection_rate)}
                  note="collected out of billed"
                />
                <Stat label="Expenses" value={moneyText(finance.expenses)} note="recorded so far" />
              </Grid>
              <Split sides="2-1">
                <FeesChart months={asMaps(finance.monthly_collected)} />
                <Section title="Needs follow-up">
                  <RecordList empty="No overdue fees.">
                    {overdue.slice(0, 4).map((b) => (
                      <RecordRow
                        key={b.branch_id}
                        to={branchPath(b)}
                        title={textOr(b.branch)}
                        subtitle={`${moneyText(b.overdue)} overdue`}
                        end={
                          (asNum(b.collection_rate) ?? 0) < 85 ? (
                            <Pill tone="danger">High</Pill>
                          ) : (
                            <Pill tone="warning">Medium</Pill>
                          )
                        }
                      />
                    ))}
                  </RecordList>
                </Section>
              </Split>
              <Records
                title="By branch"
                label="Fees by branch"
                empty="No branches yet."
                rows={branches}
                rowKey={(b) => b.branch_id}
                to={branchPath}
                columns={[
                  { title: 'Branch', cell: (b) => textOr(b.branch) },
                  { title: 'Collected', cell: (b) => moneyText(b.collected), end: true },
                  { title: 'Outstanding', cell: (b) => moneyText(b.outstanding), end: true },
                  {
                    title: 'Collection rate',
                    cell: (b) => <PercentBar value={b.collection_rate} low={isLowCollection(b.collection_rate)} />,
                  },
                ]}
              />
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}

// ── Invoices ─────────────────────────────────────────────────────────────────

const shows = [
  ['', 'To be paid'],
  ['overdue', 'Overdue'],
  ['paid', 'Paid'],
  ['all', 'All'],
]

const belongs = (invoice, show) =>
  show === 'all' || (show ? invoiceStatus(invoice) === show : invoiceStatus(invoice) !== 'paid')

export function Invoices() {
  const { user, director, canOpen } = useAccess()
  const query = useGet('/finance/invoices')
  const [show, setShow] = useFilter('show')
  const [search, setSearch] = useState('')
  const all = asMaps(query.data)
  const shown = all.filter(
    (i) => belongs(i, show) && matches(search, [relationName(i.student), i.title, relationName(i.branch)]),
  )
  const open = shown.reduce((sum, i) => sum + balanceOf(i), 0)
  return (
    <Page
      title="Invoices"
      subtitle={`Fees for students · ${branchLabel(user)}`}
      tabs={<FinanceTabs />}
      actions={
        canOpen(`${invoicesPath}/add`) && (
          <ButtonLink icon={MdAdd} to={`${invoicesPath}/add`}>
            Add invoice
          </ButtonLink>
        )
      }
    >
      <Loaded query={query}>
        {() => (
          <>
            <FilterPills
              label="Show"
              options={shows.map(([key, name]) => [key, `${name} (${all.filter((i) => belongs(i, key)).length})`])}
              value={show}
              onChange={setShow}
            />
            <Records
              key={show}
              title={plural(shown.length, 'invoice')}
              label="Invoices"
              note={open > 0 && `${exactMoney(open)} still to be paid`}
              empty={all.length === 0 ? 'No invoices yet.' : 'No invoices match.'}
              before={<SearchField hint="Search by student, invoice or branch" value={search} onChange={setSearch} />}
              rows={shown}
              to={(i) => `${invoicesPath}/${i.id}`}
              columns={[
                { title: 'Student', cell: (i) => <Person name={relationName(i.student)} /> },
                { title: 'Invoice', cell: (i) => textOr(i.title) },
                ...(director ? [{ title: 'Branch', cell: (i) => relationName(i.branch) }] : []),
                { title: 'Due', cell: (i) => dateText(i.due_date) },
                { title: 'Amount', cell: (i) => exactMoney(i.amount), end: true },
                { title: 'To be paid', cell: (i) => exactMoney(balanceOf(i)), end: true },
                { title: 'Status', cell: (i) => <StatusPill status={invoiceStatus(i)} /> },
              ]}
            />
          </>
        )}
      </Loaded>
    </Page>
  )
}

export function Invoice() {
  const { invoiceId } = useParams()
  const { director, can } = useAccess()
  const leave = useLeave()
  const query = useGet(`/finance/invoices/${invoiceId}`)
  const { busy, run } = useAction()
  const [paying, setPaying] = useState(false)
  const invoice = asMap(query.data)
  const payments = asMaps(invoice.payments)
  const balance = balanceOf(invoice)
  const canEdit = Boolean(query.data) && can('edit_fee_structure')

  const remove = async () => {
    const sure = await confirm({
      title: 'Delete this invoice?',
      message: `${relationName(invoice.student)} no longer has to pay “${textOr(invoice.title)}”.`,
      action: 'Delete invoice',
    })
    if (sure && (await run(() => api.delete(`/finance/invoices/${invoiceId}`)))) leave(invoicesPath, 'Invoice deleted.')
  }
  const takeBack = async (p) => {
    const sure = await confirm({
      title: 'Remove this payment?',
      message: `Only do this when it was entered by mistake. ${exactMoney(p.amount)} is then still to be paid.`,
      action: 'Remove payment',
    })
    if (sure) await run(() => api.delete(`/finance/payments/${p.id}`), 'Payment removed.')
  }

  return (
    <Page
      title={textOr(invoice.title, 'Invoice')}
      subtitle={query.data && joinText([relationName(invoice.student), relationName(invoice.branch)])}
      parents={[['Invoices', invoicesPath]]}
      actions={
        <>
          {canEdit && payments.length === 0 && balance === asNum(invoice.amount) && (
            <Button kind="soft" icon={MdDeleteOutline} busy={busy} onClick={() => void remove()}>
              Delete invoice
            </Button>
          )}
          {canEdit && balance > 0 && (
            <Button icon={MdAdd} disabled={busy} onClick={() => setPaying(true)}>
              Record payment
            </Button>
          )}
        </>
      }
    >
      <Loaded query={query} loading={<PageLoading stats={3} />}>
        {() => (
          <>
            <Grid min="three">
              <Stat label="Amount" value={exactMoney(invoice.amount)} note={`due ${dateText(invoice.due_date)}`} />
              <Stat label="Paid" value={exactMoney(invoice.paid_amount)} />
              <Stat
                label="To be paid"
                value={exactMoney(balance)}
                pill={<StatusPill status={invoiceStatus(invoice)} />}
              />
            </Grid>
            <Records
              title="Payments"
              empty="Nothing was paid yet."
              rows={payments}
              columns={[
                { title: 'Date', cell: (p) => localDate(p.paid_at) },
                { title: 'Entered by', cell: (p) => relationName(p.recorder) },
                { title: 'Amount', cell: (p) => exactMoney(p.amount), end: true },
              ]}
              actions={
                director
                  ? (p) => (
                      <Button small kind="soft" disabled={busy} onClick={() => void takeBack(p)}>
                        Remove
                      </Button>
                    )
                  : undefined
              }
            />
          </>
        )}
      </Loaded>
      {paying && <Payment invoice={invoice} onClose={() => setPaying(false)} />}
    </Page>
  )
}

/** The day of a moment, in the time zone of the person who looks at it. */
const localDate = (value) => {
  const at = parseTime(value)
  return at ? dateText(isoDate(at)) : '—'
}

function Payment({ invoice, onClose }) {
  const balance = balanceOf(invoice)
  const form = useForm(
    { amount: exactMoney(balance).slice(1), date: today() },
    {
      amount: (text) =>
        checkAmount(text) ??
        (parseAmount(text) > balance ? `Only ${exactMoney(balance)} is still to be paid.` : undefined),
      date: need('Choose the day.', notInFuture),
    },
  )
  const save = form.submit(async (v) => {
    await api.post(`/finance/invoices/${invoice.id}/pay`, { paid_amount: parseAmount(v.amount), paid_on: v.date })
    return () => {
      onClose()
      showMessage('Payment saved.')
    }
  })
  return (
    <Dialog isForm title="Record payment" onClose={onClose}>
      <Form form={form} onSubmit={save} guard={false}>
        <Pair>
          <TextField label="Amount received" prefix="$" inputMode="decimal" autoFocus {...form.field('amount')} />
          <TextField label="Received on" type="date" max={today()} {...form.field('date')} />
        </Pair>
        <DialogEnd form={form} action="Save payment" onClose={onClose} />
      </Form>
    </Dialog>
  )
}

export function NewInvoice() {
  const query = together(useGet('/branches'), useGet('/students'))
  return (
    <Page narrow title="Add invoice" parents={[['Invoices', invoicesPath]]}>
      <Loaded query={query}>
        {([branches, students]) => <InvoiceForm branches={asMaps(branches)} students={asMaps(students)} />}
      </Loaded>
    </Page>
  )
}

function InvoiceForm({ branches, students }) {
  const leave = useLeave()
  const form = useForm(
    { branch: branches.length === 1 ? String(branches[0].id) : '', student: null, title: '', amount: '', due: '' },
    {
      branch: need('Choose a branch.'),
      student: (id) => (id === null ? 'Choose a student from the list.' : undefined),
      title: need('Enter what it is for.'),
      amount: checkAmount,
      due: need('Choose a due date.'),
    },
  )
  const { branch } = form.values
  const save = form.submit(async (v) => {
    await api.post('/finance/invoices', {
      branch_id: Number(v.branch),
      student_id: v.student,
      title: v.title.trim(),
      amount: parseAmount(v.amount),
      due_date: v.due,
    })
    return () => leave(invoicesPath, 'Invoice added.')
  })
  return (
    <Card className="p-5">
      <Form form={form} onSubmit={save}>
        {branches.length > 1 && (
          <Select
            label="Branch"
            hint="Choose"
            options={branchOptions(branches)}
            {...form.field('branch')}
            onChange={(b) => form.set({ branch: b, student: null })}
          />
        )}
        <SearchPicker
          key={branch} // another branch has other students, so what was typed goes too
          label="Student"
          hint={branch ? 'Type a name or student number' : 'Choose the branch first'}
          disabled={!branch}
          items={students
            .filter((s) => String(s.branch_id) === branch)
            .map((s) => ({ id: asInt(s.id), label: textOr(s.name), note: joinText([s.grade_level, s.student_code]) }))}
          {...form.field('student')}
        />
        <TextField label="What it is for" hint="e.g. Term 1 fees" {...form.field('title')} />
        <Pair>
          <TextField label="Amount" prefix="$" inputMode="decimal" {...form.field('amount')} />
          <TextField label="Due date" type="date" {...form.field('due')} />
        </Pair>
        <FormEnd form={form} action="Add invoice" onCancel={() => leave(invoicesPath)} />
      </Form>
    </Card>
  )
}

// ── Expenses ─────────────────────────────────────────────────────────────────

const categories = ['Salaries', 'Rent', 'Utilities', 'Supplies', 'Maintenance', 'Transport', 'Other'].map((c) => [c, c])

export function Expenses() {
  const { user, director, can } = useAccess()
  const query = together(useGet('/finance/expenses'), useGet('/branches'))
  const { busy, run } = useAction()
  const [adding, setAdding] = useState(false)
  const expenses = asMaps(query.data?.[0])
  const branches = asMaps(query.data?.[1])
  const canEdit = can('edit_fee_structure')
  const total = expenses.reduce((sum, e) => sum + (asNum(e.amount) ?? 0), 0)

  const remove = async (e) => {
    const sure = await confirm({
      title: 'Delete this expense?',
      message: `${textOr(e.category)}, ${exactMoney(e.amount)}, ${dateText(e.incurred_on)}. It no longer counts in the totals.`,
      action: 'Delete expense',
    })
    if (sure) await run(() => api.delete(`/finance/expenses/${e.id}`), 'Expense deleted.')
  }
  return (
    <Page
      title="Expenses"
      subtitle={`What the school spends · ${branchLabel(user)}`}
      tabs={<FinanceTabs />}
      actions={
        canEdit &&
        branches.length > 0 && (
          <Button icon={MdAdd} onClick={() => setAdding(true)}>
            Add expense
          </Button>
        )
      }
    >
      <Loaded query={query}>
        {() => (
          <Records
            title={plural(expenses.length, 'expense')}
            label="Expenses"
            note={expenses.length > 0 && `${exactMoney(total)} in total`}
            empty="No expenses yet."
            rows={expenses}
            columns={[
              { title: 'Category', cell: (e) => textOr(e.category) },
              { title: 'Details', cell: (e) => textOr(e.description, '—') },
              ...(director ? [{ title: 'Branch', cell: (e) => relationName(e.branch) }] : []),
              { title: 'Date', cell: (e) => dateText(e.incurred_on) },
              { title: 'Amount', cell: (e) => exactMoney(e.amount), end: true },
            ]}
            actions={
              canEdit
                ? (e) => (
                    <Button small kind="soft" disabled={busy} onClick={() => void remove(e)}>
                      Delete
                    </Button>
                  )
                : undefined
            }
          />
        )}
      </Loaded>
      {adding && <NewExpense branches={branches} onClose={() => setAdding(false)} />}
    </Page>
  )
}

function NewExpense({ branches, onClose }) {
  const form = useForm(
    {
      branch: branches.length === 1 ? String(branches[0].id) : '',
      category: '',
      amount: '',
      date: today(),
      details: '',
    },
    {
      branch: need('Choose a branch.'),
      category: need('Choose a category.'),
      amount: checkAmount,
      date: need('Choose the day.', notInFuture),
    },
  )
  const save = form.submit(async (v) => {
    await api.post('/finance/expenses', {
      branch_id: Number(v.branch),
      category: v.category,
      description: v.details.trim() || null,
      amount: parseAmount(v.amount),
      incurred_on: v.date,
    })
    return () => {
      onClose()
      showMessage('Expense saved.')
    }
  })
  return (
    <Dialog isForm title="Add expense" onClose={onClose}>
      <Form form={form} onSubmit={save} guard={false}>
        {branches.length > 1 && (
          <Select label="Branch" hint="Choose" options={branchOptions(branches)} {...form.field('branch')} />
        )}
        <Select label="Category" hint="Choose" options={categories} {...form.field('category')} />
        <Pair>
          <TextField label="Amount" prefix="$" inputMode="decimal" {...form.field('amount')} />
          <TextField label="Date" type="date" max={today()} {...form.field('date')} />
        </Pair>
        <TextField label="Details (optional)" hint="e.g. Electricity for November" {...form.field('details')} />
        <DialogEnd form={form} action="Save expense" onClose={onClose} />
      </Form>
    </Dialog>
  )
}

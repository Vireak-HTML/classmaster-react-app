import { useState } from 'react'
import { MdFileDownload } from 'react-icons/md'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { asMaps, textOr } from '@/lib/json'
import { isoDate } from '@/lib/time'
import { Note } from '@/ui/basics'
import { Button } from '@/ui/button'
import { Dialog } from '@/ui/dialog'
import { Select } from '@/ui/fields'
import { Form, useForm } from '@/ui/form'
import { Loaded } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { DialogEnd } from './parts'

/** Every term of every academic year, to limit a report to one of them. */
export const termOptions = (years) => [
  ['', 'All dates'],
  ...asMaps(years).flatMap((y) => asMaps(y.terms).map((t) => [String(t.id), `${textOr(t.name)}, ${textOr(y.label)}`])),
]

/** Saves a report that already exists as a CSV file. */
export const downloadReport = (report) => {
  const name = textOr(report.title, 'report')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
  return api.download(`/reports/${report.id}/download`, `${name}-${isoDate(new Date())}.csv`)
}

/** Asks for the dates, then creates the report and downloads it. */
export function ExportButton({ type, label, kind }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button kind={kind} icon={MdFileDownload} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && <ExportDialog type={type} onClose={() => setOpen(false)} />}
    </>
  )
}

function ExportDialog({ type, onClose }) {
  const years = useGet('/settings/academic-years')
  const form = useForm({ term: '' })
  const save = form.submit(async (v) => {
    const made = await api.post('/reports/export', {
      report_type: type,
      format: 'csv',
      ...(v.term && { term_id: Number(v.term) }),
    })
    await downloadReport({ id: made.report_id, title: `${type} report` })
    return () => {
      onClose()
      showMessage('Report downloaded.')
    }
  })
  return (
    <Dialog isForm title="Export report" onClose={onClose}>
      <Loaded query={years}>
        {(data) => (
          <Form form={form} onSubmit={save} guard={false}>
            <Select label="Dates" options={termOptions(data)} {...form.field('term')} />
            <Note>The file is a CSV, which opens in Excel and Google Sheets.</Note>
            <DialogEnd form={form} action="Export" onClose={onClose} />
          </Form>
        )}
      </Loaded>
    </Dialog>
  )
}

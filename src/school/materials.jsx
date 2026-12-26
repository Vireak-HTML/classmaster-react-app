import { useState } from 'react'
import { MdAdd, MdMoreVert, MdOpenInNew, MdOutlineMenuBook } from 'react-icons/md'
import { useNavigate, useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { isTeacher, useUser } from '@/api/session'
import { checkLink, need } from '@/lib/checks'
import { asInt, asMaps, textOr } from '@/lib/json'
import { materialTypes } from '@/lib/school'
import { matches } from '@/lib/text'
import { EmptyNote, ListCard, Note, SectionTitle } from '@/ui/basics'
import { IconButton } from '@/ui/button'
import { choose, confirm } from '@/ui/dialog'
import { FilterPills, SearchField, Select, TextField } from '@/ui/fields'
import { FileBadge, FileField, openLink } from '@/ui/files'
import { Form, FormProblem, SubmitButton, useAction, useForm, useLeave } from '@/ui/form'
import { Loaded } from '@/ui/states'
import { ClassPage, useClass } from './parts'

const unitOf = (m) => textOr(m.unit_name, 'Other')
const typeName = (type) => materialTypes.find(([key]) => key === type)?.[1] ?? ''

/** Files of a class, grouped by unit. Its teacher can also add, change and delete them. */
export function Materials() {
  const { id } = useClass()
  const teacher = isTeacher(useUser())
  const query = useGet(`/classes/${id}/materials`)
  const [type, setType] = useState('')
  const [search, setSearch] = useState('')
  return (
    <ClassPage
      title="Course Material"
      primary={teacher ? { label: 'Add material', icon: MdAdd, to: `/teacher/classes/${id}/materials/new` } : undefined}
    >
      {() => (
        <Loaded query={query}>
          {(data) => {
            const all = asMaps(data)
            const shown = all.filter((m) => (!type || m.type === type) && matches(search, [m.title, m.description]))
            const units = [...new Set(shown.map(unitOf))]
            if (all.length === 0) {
              return (
                <EmptyNote title="No material yet" icon={MdOutlineMenuBook}>
                  {teacher
                    ? 'Add a syllabus, reading, slides or video for your class.'
                    : 'Your teacher has not shared anything yet.'}
                </EmptyNote>
              )
            }
            return (
              <>
                <div className="gap-4 space-y-3 md:flex md:items-center md:space-y-0">
                  <SearchField hint="Search materials" value={search} onChange={setSearch} className="md:w-80" />
                  <FilterPills
                    label="Type"
                    options={[['', 'All'], ...materialTypes.filter(([key]) => all.some((m) => m.type === key))]}
                    value={type}
                    onChange={setType}
                  />
                </div>
                {shown.length === 0 && <Note className="text-center text-muted">Nothing matches.</Note>}
                <div className="grid items-start gap-x-6 gap-y-4 lg:grid-cols-2">
                  {units.map((unit) => (
                    <section key={unit} className="space-y-2">
                      <SectionTitle title={unit} />
                      <ListCard>
                        {shown
                          .filter((m) => unitOf(m) === unit)
                          .map((m) => (
                            <MaterialRow key={m.id} m={m} classId={id} teacher={teacher} />
                          ))}
                      </ListCard>
                    </section>
                  ))}
                </div>
              </>
            )
          }}
        </Loaded>
      )}
    </ClassPage>
  )
}

function MaterialRow({ m, classId, teacher }) {
  const navigate = useNavigate()
  const { busy, run } = useAction()
  const menu = async () => {
    const action = await choose({
      title: textOr(m.title),
      options: [
        ['open', 'Open'],
        ['edit', 'Edit'],
        ['delete', 'Delete'],
      ],
    })
    if (action === 'open') openLink(textOr(m.file_url))
    if (action === 'edit') navigate(`/teacher/classes/${classId}/materials/${m.id}/edit`)
    if (action === 'delete') {
      const sure = await confirm({
        title: 'Delete this material?',
        message: `Students will no longer see “${textOr(m.title)}”.`,
        action: 'Delete',
      })
      if (sure) await run(() => api.delete(`/classes/${classId}/materials/${m.id}`), 'Material deleted.')
    }
  }
  return (
    <div className="relative flex items-center gap-3 py-3 pr-2 pl-4 transition-colors hover:bg-hover">
      <FileBadge url={textOr(m.file_url)} />
      <button
        type="button"
        onClick={() => openLink(textOr(m.file_url))}
        className="min-w-0 grow text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
      >
        <span className="block font-medium wrap-anywhere">{textOr(m.title)}</span>
        <span className="block text-detail text-muted wrap-anywhere">{textOr(m.description, typeName(m.type))}</span>
      </button>
      {teacher ? (
        <IconButton
          label={`More for ${textOr(m.title)}`}
          icon={MdMoreVert}
          disabled={busy}
          onClick={() => void menu()}
          className="z-1 text-muted"
        />
      ) : (
        <MdOpenInNew aria-hidden className="mr-2 size-5 shrink-0 text-primary-text" />
      )}
    </div>
  )
}

export const NewMaterial = () => (
  <ClassPage narrow form title="Add Material">
    {(c) => <MaterialForm c={c} />}
  </ClassPage>
)
export function EditMaterial() {
  const { id } = useClass()
  const { materialId } = useParams()
  const query = useGet(`/classes/${id}/materials`)
  return (
    <ClassPage narrow form title="Edit Material" back={`/teacher/classes/${id}/materials`}>
      {(c) => (
        <Loaded query={query}>
          {(data) => {
            const old = asMaps(data).find((m) => asInt(m.id) === Number(materialId))
            return old ? (
              <MaterialForm c={c} old={old} />
            ) : (
              <EmptyNote icon={MdOutlineMenuBook}>This material is no longer there.</EmptyNote>
            )
          }}
        </Loaded>
      )}
    </ClassPage>
  )
}

function MaterialForm({ c, old }) {
  const leave = useLeave()
  const oldUrl = textOr(old?.file_url)
  // Files uploaded here are stored under /uploads/. Anything else is a link.
  const uploaded = oldUrl.includes('/uploads/')
  const form = useForm(
    {
      title: textOr(old?.title),
      type: textOr(old?.type, 'reading'),
      unit: textOr(old?.unit_name),
      description: textOr(old?.description),
      file: uploaded ? oldUrl : null,
      link: uploaded ? '' : oldUrl,
    },
    {
      title: need('Enter a title.'),
      link: (text, v) => (v.file ? undefined : need('Upload a file or paste a link.', checkLink)(text, v)),
    },
  )
  const path = `/classes/${c.id}/materials`
  const save = form.submit(async (v) => {
    const body = {
      title: v.title.trim(),
      unit_name: textOr(v.unit, v.type === 'syllabus' ? 'Syllabus' : 'General'),
      description: v.description.trim(),
      type: v.type,
      file_url: v.file ?? v.link.trim(),
    }
    await (old ? api.patch(`${path}/${old.id}`, body) : api.post(path, body))
    return () => leave(`/teacher${path}`, old ? 'Material updated.' : 'Material added.')
  })
  return (
    <Form form={form} onSubmit={save} className="space-y-5">
      <TextField label="Title" hint="e.g. Chapter 8 Reading" {...form.field('title')} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Select label="Type" options={materialTypes} {...form.field('type')} />
        <TextField label="Unit (optional)" hint="e.g. Unit 4: Photosynthesis" {...form.field('unit')} />
      </div>
      <TextField label="Description (optional)" {...form.field('description')} />
      <SectionTitle title="File or link" />
      <FileField value={form.values.file} onChange={(file) => form.set({ file })} />
      {!form.values.file && <TextField label="Or paste a link" type="url" hint="https://…" {...form.field('link')} />}
      <FormProblem form={form} />
      <div className="md:text-right max-md:*:w-full">
        <SubmitButton form={form}>{old ? 'Save changes' : 'Add material'}</SubmitButton>
      </div>
    </Form>
  )
}

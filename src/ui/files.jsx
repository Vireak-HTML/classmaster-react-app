import { useId, useRef, useState } from 'react'
import { MdClose, MdOpenInNew, MdOutlineUploadFile } from 'react-icons/md'
import { errorText, upload } from '@/api/client'
import { isWebLink } from '@/lib/checks'
import { cx } from '@/lib/cx'
import { textOr } from '@/lib/json'
import { ListCard, Row, SquareBadge } from './basics'
import { IconButton, Spinner } from './button'
import { showMessage } from './toast'

/** The same types the API accepts. */
const TYPES = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp,.mp4,.mov'

/** The last part of an address, shown when the original file name isn't known. */
export function fileNameOf(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean)
    return parts.length ? decodeURIComponent(parts[parts.length - 1]) : url
  } catch {
    return url
  }
}

const badges = {
  pdf: ['PDF', 'danger'],
  doc: ['DOC', 'info'],
  docx: ['DOC', 'info'],
  txt: ['DOC', 'info'],
  ppt: ['PPT', 'warning'],
  pptx: ['PPT', 'warning'],
  xls: ['XLS', 'success'],
  xlsx: ['XLS', 'success'],
  csv: ['XLS', 'success'],
  mp4: ['VID', 'info'],
  mov: ['VID', 'info'],
  png: ['IMG', 'warning'],
  jpg: ['IMG', 'warning'],
  jpeg: ['IMG', 'warning'],
  webp: ['IMG', 'warning'],
}

/** "PDF", "DOC", … on a colored square. */
export function FileBadge({ url }) {
  const [label, tone] = badges[fileNameOf(url).toLowerCase().split('.').pop() ?? ''] ?? ['LINK', 'info']
  return <SquareBadge tone={tone}>{label}</SquareBadge>
}

/** Opens a file or link in a new tab. Only web links, because someone else chose the address. */
export function openLink(url) {
  if (isWebLink(url) || /^https?:\/\/(localhost|127\.0\.0\.1)/.test(url))
    window.open(url, '_blank', 'noopener,noreferrer')
  else showMessage('This link can’t be opened.')
}

/** One uploaded file, added by a click or by dropping it here, or removed. */
export function FileField({ value, onChange, error, hint = 'PDF, document, image or video, up to 20 MB' }) {
  const input = useRef(null)
  const id = useId()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)

  const add = async (file) => {
    if (!file || busy) return
    setBusy(true)
    try {
      const url = await upload(file)
      setName(file.name)
      onChange(url)
    } catch (problem) {
      showMessage(errorText(problem))
    } finally {
      setBusy(false)
    }
  }

  if (value) {
    return (
      <div className="card flex items-center gap-3 px-4 py-2">
        <FileBadge url={value} />
        <span className="min-w-0 grow">
          <span className="block truncate text-body font-medium">{name || fileNameOf(value)}</span>
          <span className="block text-detail text-muted">Uploaded</span>
        </span>
        <IconButton label="Remove file" icon={MdClose} onClick={() => onChange(null)} />
      </div>
    )
  }
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          void add(e.dataTransfer.files[0])
        }}
        className={cx(
          'flex w-full flex-col items-center gap-1 rounded-card border border-dashed p-5 text-center transition-colors hover:bg-hover',
          over ? 'border-primary bg-primary-soft' : error ? 'border-danger' : 'border-field',
        )}
      >
        <span className="text-primary-text">
          {busy ? <Spinner className="size-6" /> : <MdOutlineUploadFile aria-hidden className="size-6" />}
        </span>
        <span className="text-detail font-semibold text-primary-text">
          {busy ? 'Uploading…' : 'Upload a file'}
          {!busy && <span className="hidden md:inline"> or drop it here</span>}
        </span>
        <span className="text-detail text-muted">{hint}</span>
      </button>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-detail text-danger">
          {error}
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept={TYPES}
        hidden
        onChange={(e) => {
          void add(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </div>
  )
}

/** The file and link that belong to an assignment or a piece of work. Nothing when it has neither. */
export function AttachedLinks({ source, fileKey = 'file_url' }) {
  const links = [
    [textOr(source[fileKey]), 'Attached file'],
    [textOr(source.google_doc_url), 'Google Doc'],
  ].filter(([url]) => url)
  if (links.length === 0) return null
  return (
    <ListCard>
      {links.map(([url, title]) => (
        <Row
          key={title}
          arrow={false}
          leading={<FileBadge url={url} />}
          title={title}
          subtitle={title === 'Google Doc' ? 'Opens in a new tab' : fileNameOf(url)}
          end={<MdOpenInNew aria-hidden className="size-5 text-primary-text" />}
          onClick={() => openLink(url)}
        />
      ))}
    </ListCard>
  )
}
export const hasLinks = (source, fileKey = 'file_url') =>
  textOr(source[fileKey]) !== '' || textOr(source.google_doc_url) !== ''

import { MdContentCopy } from 'react-icons/md'
import { IconButton } from './button'
import { showMessage } from './toast'

/** Text to write down or copy, such as backup codes. */
export function CopyBox({ text, copy = text }) {
  const save = () =>
    navigator.clipboard.writeText(copy).then(
      () => showMessage('Copied.'),
      () => showMessage('Couldn’t copy. Select the text and copy it yourself.'),
    )
  return (
    <div className="flex items-center gap-2 rounded-control bg-page py-2 pr-1 pl-3.5">
      <code className="min-w-0 grow font-mono text-body leading-relaxed whitespace-pre-line wrap-anywhere">{text}</code>
      <IconButton label="Copy" icon={MdContentCopy} onClick={() => void save()} />
    </div>
  )
}

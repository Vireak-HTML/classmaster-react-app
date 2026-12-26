import { useState } from 'react'
import { privacy, terms, termsUpdated } from '@/lib/legal'
import { ListCard, Note } from './basics'
import { FilterPills } from './fields'

/** The terms and the privacy policy, in the settings and before signing up. */
export function LegalText() {
  const [shown, setShown] = useState('terms')
  return (
    <div className="space-y-4">
      <FilterPills
        label="Show"
        options={[
          ['terms', 'Terms of Service'],
          ['privacy', 'Privacy Policy'],
        ]}
        value={shown}
        onChange={setShown}
      />
      <ListCard>
        {(shown === 'terms' ? terms : privacy).map(([title, text], i) => (
          <div key={title} className="p-4 md:p-5">
            <h2 className="text-heading">
              {i + 1}. {title}
            </h2>
            <Note>{text}</Note>
          </div>
        ))}
      </ListCard>
      <Note>{termsUpdated}</Note>
    </div>
  )
}

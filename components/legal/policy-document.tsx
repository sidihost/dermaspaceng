import LegalShell from './legal-shell'
import { formatLegalVersion } from '@/lib/legal'
import type { PolicyDocument, PolicyVersion } from '@/lib/policy-types'

/** Plain text only. React escapes all content, including HTML-looking input. */
export function PolicyBody({ body }: { body: string }) {
  return (
    <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
      {body}
    </div>
  )
}

export default function PublishedPolicyDocument({
  document,
  policy,
  subtitle,
  kicker = 'Legal',
}: {
  document: PolicyDocument
  policy: PolicyVersion
  subtitle: string
  kicker?: string
}) {
  return (
    <LegalShell
      kicker={kicker}
      title={document.title}
      subtitle={subtitle}
      lastUpdated={formatLegalVersion((policy.publishedAt ?? policy.createdAt).slice(0, 10))}
      effectiveDate={formatLegalVersion(policy.effectiveDate)}
      intro={null}
      sections={document.sections.map((section, index) => ({
        id: `policy-section-${index + 1}`,
        title: section.heading,
        content: <PolicyBody body={section.body} />,
      }))}
    />
  )
}

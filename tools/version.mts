/** What is wrong with these versions, by file, for the tag. Empty means nothing. */
export function versionProblems(versions: ReadonlyMap<string, string>, tag: string): string[] {
  return [...versions]
    .filter(([, version]) => `v${version}` !== tag)
    .map(([file, version]) => `${file} says ${version}, not ${tag}`)
}

/** Whether a section says anything besides its headings. */
const hasEntries = (section: string): boolean =>
  section.split('\n').some(line => line.trim() !== '' && !line.startsWith('#'))

/**
 * The changelog's text for one version, without its heading. Throws when there
 * is none, or unless an empty `[Unreleased]` section shows that nothing is left out.
 */
export function releaseNotes(changelog: string, version: string): string {
  const [, ...texts] = changelog.split(/^## /m)
  const sections = texts.map(text => {
    const [heading = '', ...lines] = text.split('\n')
    return { heading, body: lines.join('\n').trim() }
  })
  const notes = sections.find(({ heading }) => heading.startsWith(`[${version}] - `))?.body ?? ''
  if (!hasEntries(notes)) throw new Error(`CHANGELOG.md has no notes for ${version}`)

  const unreleased = sections.find(({ heading }) => heading === '[Unreleased]')
  if (unreleased === undefined || hasEntries(unreleased.body)) {
    throw new Error(`CHANGELOG.md needs an empty [Unreleased] section to release ${version}`)
  }

  return notes
}

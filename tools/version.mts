/** What is wrong with these versions, by file, for the tag. Empty means nothing. */
export function versionProblems(versions: ReadonlyMap<string, string>, tag: string): string[] {
  return [...versions]
    .filter(([, version]) => `v${version}` !== tag)
    .map(([file, version]) => `${file} says ${version}, not ${tag}`)
}

/**
 * The changelog's text for one version, without its heading. Throws when there
 * is none, or when changes on this commit are still listed as unreleased.
 */
export function releaseNotes(changelog: string, version: string): string {
  const [, ...sections] = changelog.split(/^## /m)
  const body = (heading: string): string => {
    const [, ...lines] = sections.find(text => text.startsWith(heading))?.split('\n') ?? []
    return lines.some(line => /^[^#\s]/.test(line)) ? lines.join('\n').trim() : ''
  }
  const notes = body(`[${version}] - `)
  if (notes === '') throw new Error(`CHANGELOG.md has no notes for ${version}`)
  if (body('[Unreleased]') !== '') {
    throw new Error(`CHANGELOG.md has Unreleased changes that ${version} would ship without notes`)
  }

  return notes
}

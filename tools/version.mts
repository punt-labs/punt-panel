/** What is wrong with these versions, by file, for the tag. Empty means nothing. */
export function versionProblems(versions: ReadonlyMap<string, string>, tag: string): string[] {
  return [...versions]
    .filter(([, version]) => `v${version}` !== tag)
    .map(([file, version]) => `${file} says ${version}, not ${tag}`)
}

/** The changelog's text for one version, without its heading. */
export function releaseNotes(changelog: string, version: string): string {
  const [, ...sections] = changelog.split(/^## /m)
  const section = sections.find(text => text.startsWith(`[${version}] - `))
  const notes = section?.slice(section.indexOf('\n')).trim() ?? ''
  if (notes === '') throw new Error(`CHANGELOG.md has no notes for ${version}`)

  return notes
}

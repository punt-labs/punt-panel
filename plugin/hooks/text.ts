const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** First and last code points of the blocks a terminal draws two columns wide. */
const WIDE: readonly (readonly [number, number])[] = [
  [0x1100, 0x115f],
  [0x2e80, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe30, 0xfe6f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x20000, 0x3fffd],
]

function widthOfOne(grapheme: string): number {
  if (/\p{Emoji_Presentation}|\u{FE0F}/u.test(grapheme)) return 2
  const code = Number(grapheme.codePointAt(0))

  return WIDE.some(([first, last]) => first <= code && code <= last) ? 2 : 1
}

/** Terminal columns, where emoji and East Asian characters take two. */
export function widthOf(text: string): number {
  let width = 0
  for (const { segment } of graphemes.segment(text)) width += widthOfOne(segment)

  return width
}

/** Cuts `text` to `width` columns, ending in an ellipsis when it was cut. */
export function fit(text: string, width: number): string {
  if (widthOf(text) <= width) return text
  if (width < 1) return ''
  let line = ''
  let used = 1
  for (const { segment } of graphemes.segment(text)) {
    used += widthOfOne(segment)
    if (used > width) break
    line += segment
  }

  return `${line}…`
}

/** Breaks `text` into lines of at most `width` columns, inside a word if need be. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const { segment } of graphemes.segment(text)) {
    if (line !== '' && widthOf(line + segment) > width) {
      lines.push(line)
      line = ''
    }
    line += segment
  }

  return [...lines, line]
}

/** Keeps the end of `folder:branch`, from the start of a folder's name if one fits. */
export function fitPlace(folder: string, branch: string, width: number): string {
  const suffix = branch && `:${branch}`
  const place = folder + suffix
  if (widthOf(place) <= width) return place
  const kept = [...graphemes.segment(place)].map(one => one.segment)
  while (kept.length > 0 && widthOf(kept.join('')) > width - 1) kept.shift()
  const end = kept.join('')
  const slash = end.indexOf('/')
  const isInFolder = slash < end.length - suffix.length

  return `…${isInFolder ? end.slice(Math.max(0, slash)) : end}`
}

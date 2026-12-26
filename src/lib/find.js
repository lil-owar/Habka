// Matching for the two in-page searches (manuscript and canvas). The folding is
// the same as the library search: case, Arabic vowel marks and letter variants
// are ignored.
const MARKS = /[\u0640\u064B-\u065F\u0670]/

// `map` leads every folded character back to its place in the original.
export function fold(text) {
  let out = ''
  const map = []
  for (let i = 0; i < text.length; i++) {
    let c = text[i]
    if (MARKS.test(c)) continue
    c = c.toLowerCase()[0].replace(/[أإآٱ]/, 'ا').replace('ى', 'ي').replace('ة', 'ه')
    out += c
    map.push(i)
  }
  return { out, map }
}

// Every place `query` occurs, as [start, end) in the original text.
export function ranges(text, query) {
  const needle = fold(query).out
  if (!needle) return []
  const { out, map } = fold(text)
  const found = []
  for (let i = out.indexOf(needle); i !== -1; i = out.indexOf(needle, i + needle.length)) {
    let end = map[i + needle.length - 1] + 1
    while (end < text.length && MARKS.test(text[end])) end++ // vowel marks stay with their letter
    found.push([map[i], end])
  }
  return found
}

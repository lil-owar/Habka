// Pure helpers that read the text out of saved documents.
function plainText(node, out = []) {
  if (!node) return out
  if (node.type === 'text') out.push(node.text)
  else if (node.type === 'hardBreak') out.push('\n')
  if (node.content) {
    for (const child of node.content) plainText(child, out)
    out.push('\n')
  }
  return out
}

function countText(content) {
  const text = plainText(content).join('')
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’\-]*/gu)
  return { words: words ? words.length : 0, chars: [...text.replace(/\n/g, '')].length }
}

// Search ignores case, Arabic vowel marks and the usual letter variants.
// `map` leads every folded character back to its place in the original.
function fold(text) {
  let out = ''
  const map = []
  for (let i = 0; i < text.length; i++) {
    let c = text[i]
    if (/[\u0640\u064B-\u065F\u0670]/.test(c)) continue
    c = c.toLowerCase()[0].replace(/[أإآٱ]/, 'ا').replace('ى', 'ي').replace('ة', 'ه')
    out += c
    map.push(i)
  }
  return { out, map }
}

function findIn(text, needle) {
  const { out, map } = fold(text)
  const at = out.indexOf(needle)
  if (at === -1) return []
  const found = []
  for (let i = at; i !== -1; i = out.indexOf(needle, i + needle.length)) {
    const start = map[i], end = map[i + needle.length - 1] + 1
    const from = Math.max(0, start - 40)
    found.push({ start, match: text.slice(start, end), snippet: (from ? '…' : '') + text.slice(from, end + 70) })
  }
  return found
}

function searchable(content) {
  const blocks = [], feet = [], notes = new Map()
  ;(function walk(node) {
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'codeBlock') {
      let text = ''
      for (const child of node.content || []) {
        if (child.type === 'text') {
          text += child.text
          const mark = (child.marks || []).find((m) => m.type === 'comment')
          if (mark?.attrs.note) notes.set(mark.attrs.id, mark.attrs.note)
        } else if (child.type === 'hardBreak') text += '\n'
        else if (child.type === 'footnote') feet.push(child.attrs?.text || '')
      }
      blocks.push(text)
    } else for (const child of node.content || []) walk(child)
  })(content)
  return { blocks, feet, notes }
}

const occurrences = (text, match, before) => {
  let n = 0
  for (let i = text.indexOf(match); i !== -1 && i < before; i = text.indexOf(match, i + match.length)) n++
  return n
}

module.exports = { plainText, countText, fold, findIn, searchable, occurrences }

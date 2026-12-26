// Everything the manuscript can contain is declared here. A new block type is
// a new extension in this list.
import { Extension } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import HorizontalRule from '@tiptap/extension-horizontal-rule'
import Image from '@tiptap/extension-image'
import { TextStyle, FontFamily, FontSize } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import { Placeholder } from '@tiptap/extensions'
import { ImageView } from './ImageView'
import Highlight from '@tiptap/extension-highlight'
import { Comment, Footnote } from './notes'
import { Find } from './find'
import { t } from '../lib/i18n'

const BLOCKS = ['paragraph', 'heading']

const attr = (name: string, css: string, toStyle = (v: string) => `${css}: ${v}`) => ({
  default: null,
  parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`),
  renderHTML: (attrs: Record<string, any>) => {
    const key = name.replace(/-(\w)/g, (_, c) => c.toUpperCase())
    return attrs[key] ? { [`data-${name}`]: attrs[key], style: toStyle(attrs[key]) } : {}
  },
})

const ParagraphFormat = Extension.create({
  name: 'paragraphFormat',
  addGlobalAttributes() {
    return [{
      types: BLOCKS,
      attributes: {
        indent: attr('indent', 'margin-inline-start', (v) => `margin-inline-start: ${Number(v) * 2}em`),
        lineHeight: attr('line-height', 'line-height'),
        spaceAfter: attr('space-after', 'margin-bottom', (v) => `margin-bottom: ${v}em`),
      },
    }]
  },
})

const Separator = HorizontalRule.extend({
  addAttributes() {
    return {
      variant: {
        default: 'asterism',
        parseHTML: (el) => el.getAttribute('data-variant') || 'asterism',
        renderHTML: (a) => ({ 'data-variant': a.variant }),
      },
    }
  },
})

const Figure = Image.extend({
  draggable: true,
  addAttributes() {
    return {
      src: { default: null },
      alt: { default: '' },
      width: {
        default: 100,
        parseHTML: (el) => Number(el.getAttribute('data-width')) || 100,
        renderHTML: (a) => ({ 'data-width': a.width, style: `width: ${a.width}%` }),
      },
      align: {
        default: 'center',
        parseHTML: (el) => el.getAttribute('data-align') || 'center',
        renderHTML: (a) => ({ 'data-align': a.align }),
      },
    }
  },
  // Only images that live in the local library are allowed in; pasted web
  // images would otherwise become links that break offline.
  parseHTML: () => [{ tag: 'img[src^="mihbar-asset://"]' }],
  addNodeView: () => ImageView,
})

export const extensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, horizontalRule: false, link: { openOnClick: false }, trailingNode: {} }),
  Separator,
  Figure,
  TextStyle, FontFamily, FontSize,
  TextAlign.configure({ types: BLOCKS }),
  ParagraphFormat,
  Highlight.extend({ inclusive: false }).configure({ multicolor: true }), Comment, Footnote, Find,
  Placeholder.configure({ placeholder: () => t('Begin here…') }),
]

import { tagHighlighter, tags as t } from '@lezer/highlight'

export const colours = tagHighlighter([
  { tag: [t.keyword, t.modifier, t.standard(t.typeName), t.controlKeyword, t.definitionKeyword, t.bool, t.null], class: 'code-k' },
  { tag: [t.function(t.variableName), t.function(t.definition(t.variableName)), t.function(t.propertyName)], class: 'code-f' },
  { tag: [t.number, t.string, t.character, t.special(t.string)], class: 'code-n' },
  { tag: [t.comment, t.processingInstruction, t.meta], class: 'code-m' },
])

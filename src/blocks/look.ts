// Blockly, set up once for Banao: the blocks, their colours, the list of categories, the menus and the words
import * as Blockly from 'blockly/core'
import * as English from 'blockly/msg/en'
import { project } from '../app/store'
import { boardType } from '../parts/boards'
import { type Arg, COLOURS, type Def, DEFS, DRAWERS, fresh, type Kind, tipFor } from './defs'
import { isPin, pinLabel, type PinJob, pinsFor } from './pins'

export const board = () => boardType(project.peek())

/** A menu with the pins of the board in the circuit. A pin of another board stays as it is, so nothing changes behind the student's back. */
class FieldPin extends Blockly.FieldDropdown {
  constructor(job: PinJob) { super(() => pinsFor(board(), job).map((p): [string, string] => [pinLabel(board(), p), p])) }
  override getOptions(useCache?: boolean): Blockly.MenuOption[] {
    const list = super.getOptions(useCache), now = this.getValue()
    return !now || list.some(o => o[1] === now) ? list : [...list, [`${now}  (not on this board)`, now]]
  }
  protected override doClassValidation_(v?: string): string | null { return isPin(v) ? v : null }
  /** Only the pin itself: what the menu adds would make the block very wide */
  protected override getText_(): string | null { return this.getValue() }
  static override fromJson(o: Blockly.FieldDropdownFromJsonConfig) { return new FieldPin((o as unknown as { job: PinJob }).job) }
}

/** A row of the category list: a chip in the colour of its blocks, and a name */
class Category extends Blockly.ToolboxCategory {
  protected override addColourBorder_(colour: string) { this.rowDiv_?.style.setProperty('--chip', colour) }
}

const arg = (a: Arg): object => a.type === 'input_value' ? { type: a.type, name: a.name, ...(a.check && { check: a.check }) } : a
const json = (d: Def) => ({
  type: d.type, message0: d.message, args0: d.args.map(arg), inputsInline: true, style: d.hat ? 'hat' : d.kind,
  // A place for true and false has points, any other is round
  ...(d.gives ? { output: d.gives, outputShape: d.gives[0] === 'Boolean' ? 1 : 2 } : { nextStatement: null, ...(!d.hat && { previousStatement: null }) }),
})

const darker = (hex: string) => `#${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * .72).toString(16).padStart(2, '0')).join('')}`
const style = ([, main, dark]: [string, string, string], hat = '') => ({ colourPrimary: main, colourSecondary: dark, colourTertiary: darker(dark), hat })
const theme = Blockly.Theme.defineTheme('banao', {
  name: 'banao', startHats: false,
  blockStyles: { ...Object.fromEntries(Object.entries(COLOURS).map(([k, c]) => [k, style(c)])), hat: style(COLOURS.basic, 'cap') },
  categoryStyles: Object.fromEntries(Object.entries(COLOURS).map(([k, c]) => [k, { colour: c[1] }])),
  componentStyles: { workspaceBackgroundColour: '#FBF5E9', toolboxBackgroundColour: '#FFFAF0', toolboxForegroundColour: '#141A2C', flyoutBackgroundColour: '#E9DCC3', flyoutForegroundColour: '#4A5063', flyoutOpacity: 1, scrollbarColour: '#847353', scrollbarOpacity: .45, insertionMarkerColour: '#141A2C', insertionMarkerOpacity: .25, selectedGlowColour: '#E57800' },
  fontStyle: { family: '"Atkinson Hyperlegible Next", "Segoe UI", sans-serif', weight: '600', size: 12 },
})

const WORDS: Record<string, string> = {
  NEW_VARIABLE: 'Make a variable', NEW_VARIABLE_TITLE: 'What is the name of the new variable? For example: score', RENAME_VARIABLE: 'Give %1 another name', RENAME_VARIABLE_TITLE: 'What is the new name of %1?', DELETE_VARIABLE: 'Delete %1',
  DELETE_VARIABLE_CONFIRMATION: 'The variable %2 is used %1 times. Delete it, and all blocks that use it?', VARIABLE_ALREADY_EXISTS: 'There is already a variable named %1.',
  DUPLICATE_BLOCK: 'Make a copy', DELETE_BLOCK: 'Delete', DELETE_X_BLOCKS: 'Delete %1 blocks', DELETE_ALL_BLOCKS: 'Delete all %1 blocks? Undo brings them back.', CLEAN_UP: 'Put the blocks in order', DIALOG_CANCEL: 'Cancel', DIALOG_OK: 'OK',
}

type Item = Blockly.utils.toolbox.FlyoutItemInfo
const block = (type: string, fields?: Record<string, unknown>): Item => ({ kind: 'block', ...fresh(type, board(), { fields }) }) as unknown as Item
function drawer(kind: Kind, types: string[], ws: Blockly.WorkspaceSvg): Item[] {
  if (kind !== 'variables') return types.map(t => t[0] === '#' ? { kind: 'label', text: t.slice(1) } as Item : block(t))
  const all = ws.getVariableMap().getVariablesOfType(''), last = all.at(-1), of = (v = last) => v && { VAR: { id: v.getId(), name: v.getName(), type: '' } }
  return [{ kind: 'button', text: WORDS.NEW_VARIABLE, callbackKey: 'variable' } as unknown as Item, block('var_set', of()), block('var_change', of()), ...(all.length ? all.map(v => block('var_get', of(v))) : [block('var_get')])]
}

let ready = false
function setUp() {
  if (ready) return; ready = true
  Blockly.setLocale({ ...English as unknown as Record<string, string>, ...WORDS })
  Blockly.fieldRegistry.register('field_pin', FieldPin)
  Blockly.registry.register(Blockly.registry.Type.TOOLBOX_ITEM, Blockly.ToolboxCategory.registrationName, Category, true)
  Blockly.FlyoutButton.TEXT_MARGIN_X = 14; Blockly.FlyoutButton.TEXT_MARGIN_Y = 8; Blockly.FlyoutButton.BORDER_RADIUS = 6
  Blockly.defineBlocksWithJsonArray(DEFS.map(json))
  for (const d of DEFS) { const def = Blockly.Blocks[d.type], init = def.init; def.init = function (this: Blockly.Block) { init.call(this); this.setTooltip(() => tipFor(d, board())) } }
  Blockly.Tooltip.setCustomTooltip((tip, on) => { tip.textContent = Blockly.Tooltip.getTooltipOfObject(on) })
  // Banao has its own undo, and pieces of Blockly that only confuse here go
  for (const s of ['undo', 'redo', 'toggle_screenreader']) if (s in Blockly.ShortcutRegistry.registry.getRegistry()) Blockly.ShortcutRegistry.registry.unregister(s)
  for (const m of ['undoWorkspace', 'redoWorkspace', 'collapseWorkspace', 'expandWorkspace', 'blockComment', 'blockInline', 'blockCollapseExpand', 'blockDisable', 'blockHelp', 'commentDelete', 'commentDuplicate', 'commentCreate']) if (Blockly.ContextMenuRegistry.registry.getItem(m)) Blockly.ContextMenuRegistry.registry.unregister(m)
}

export function inject(host: HTMLElement, readOnly: boolean): Blockly.WorkspaceSvg {
  setUp()
  const ws = Blockly.inject(host, {
    renderer: 'zelos', theme, sounds: false, trashcan: false, comments: false, collapse: false, disable: false, readOnly,
    // Blockly would look for its pictures on another server. Banao draws them itself, in blocks.css.
    media: 'data:,',
    toolbox: { kind: 'categoryToolbox', contents: DRAWERS.map(([kind]) => ({ kind: 'category', name: COLOURS[kind][0], categorystyle: kind, custom: kind })) } as unknown as Blockly.utils.toolbox.ToolboxDefinition,
    grid: { spacing: 24, length: 2, colour: '#D3C19F', snap: false }, move: { scrollbars: true, drag: true, wheel: true },
    zoom: { controls: false, wheel: true, pinch: true, startScale: .85, minScale: .4, maxScale: 1.6, scaleSpeed: 1.15 }, maxInstances: { start: 1, forever: 1 },
  })
  ws.MAX_UNDO = 0
  if (!readOnly) {
    for (const [kind, types] of DRAWERS) ws.registerToolboxCategoryCallback(kind, () => drawer(kind, types, ws))
    ws.registerButtonCallback('variable', () => Blockly.Variables.createVariableButtonHandler(ws, undefined, ''))
  }
  return ws
}

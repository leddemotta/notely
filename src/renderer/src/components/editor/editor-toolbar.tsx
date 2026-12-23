import { useState } from 'react'
import {
  BoldIcon,
  CodeIcon,
  EraserIcon,
  HighlighterIcon,
  ImageIcon,
  IndentDecreaseIcon,
  IndentIncreaseIcon,
  ItalicIcon,
  LinkIcon,
  ListChecksIcon,
  ListIcon,
  ListOrderedIcon,
  MinusIcon,
  PaintBucketIcon,
  PaletteIcon,
  RedoIcon,
  SquareCodeIcon,
  StrikethroughIcon,
  SubscriptIcon,
  SuperscriptIcon,
  TableIcon,
  TextQuoteIcon,
  UnderlineIcon,
  UndoIcon,
  VideoIcon
} from 'lucide-react'
import {
  createCodeBlockCommand,
  insertHrCommand,
  liftListItemCommand,
  sinkListItemCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleLinkCommand,
  toggleStrongCommand,
  turnIntoTextCommand,
  wrapInBlockquoteCommand,
  wrapInHeadingCommand
} from '@milkdown/kit/preset/commonmark'
import { insertTableCommand, toggleStrikethroughCommand } from '@milkdown/kit/preset/gfm'
import { redoCommand, undoCommand } from '@milkdown/kit/plugin/history'
import type { $Command } from '@milkdown/kit/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT, type Translate } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { cn } from '@/lib/utils'
import {
  clearFormattingCommand,
  setBgColorCommand,
  setTextColorCommand,
  toggleHighlightCommand,
  toggleSubscriptCommand,
  toggleSuperscriptCommand,
  toggleBulletListCommand,
  toggleOrderedListCommand,
  toggleTaskListCommand,
  toggleUnderlineCommand
} from './milkdown-extensions'

const TEXT_COLORS = [
  '#dc2626',
  '#ea580c',
  '#ca8a04',
  '#16a34a',
  '#0284c7',
  '#7c3aed',
  '#db2777',
  '#64748b'
]
const BG_COLORS = [
  '#fee2e2',
  '#ffedd5',
  '#fef9c3',
  '#dcfce7',
  '#e0f2fe',
  '#ede9fe',
  '#fce7f3',
  '#e2e8f0'
]

interface EditorToolbarProps {
  onCommand: <T>(command: $Command<T>, payload?: T) => void
  disabled?: boolean
  onInsertImage: () => void
  /** Opens the insert-video dialog (file or YouTube / Vimeo link). */
  onInsertVideo?: () => void
  className?: string
}

export function EditorToolbar({
  onCommand,
  disabled = false,
  onInsertImage,
  onInsertVideo,
  className
}: EditorToolbarProps) {
  const t = useT()
  const [linkUrl, setLinkUrl] = useState('')
  const [linkOpen, setLinkOpen] = useState(false)

  const run = <T,>(command: $Command<T>, payload?: T) => onCommand(command, payload)

  const button = (
    labelKey: MessageKey,
    icon: React.ReactNode,
    onClick: () => void,
    extra?: { shortcut?: string }
  ) => (
    <ToolbarButton
      key={labelKey}
      label={t(labelKey)}
      shortcut={extra?.shortcut}
      icon={icon}
      onClick={onClick}
      disabled={disabled}
    />
  )

  const headingItems = [
    { value: 'p', label: t('editor.paragraph') },
    ...[1, 2, 3, 4, 5, 6].map((level) => ({
      value: String(level),
      label: t(`editor.heading${level}` as MessageKey)
    }))
  ]

  return (
    <div
      className={cn(
        'bg-background flex flex-wrap items-center gap-0.5 border-b px-2 py-1',
        className
      )}
      role="toolbar"
      aria-label={t('editor.toolbar')}
    >
      {button('editor.undo', <UndoIcon />, () => run(undoCommand), { shortcut: 'Ctrl+Z' })}
      {button('editor.redo', <RedoIcon />, () => run(redoCommand), { shortcut: 'Ctrl+Shift+Z' })}
      <Divider />
      <Select
        items={headingItems}
        defaultValue="p"
        onValueChange={(value) => {
          if (value === 'p') run(turnIntoTextCommand)
          else run(wrapInHeadingCommand, Number(value))
        }}
      >
        <SelectTrigger
          size="sm"
          className="h-7 w-32"
          aria-label={t('editor.heading')}
          disabled={disabled}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {headingItems.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Divider />
      {button('editor.bold', <BoldIcon />, () => run(toggleStrongCommand), { shortcut: 'Ctrl+B' })}
      {button('editor.italic', <ItalicIcon />, () => run(toggleEmphasisCommand), {
        shortcut: 'Ctrl+I'
      })}
      {button('editor.underline', <UnderlineIcon />, () => run(toggleUnderlineCommand), {
        shortcut: 'Ctrl+U'
      })}
      {button('editor.strikethrough', <StrikethroughIcon />, () => run(toggleStrikethroughCommand))}
      {button('editor.highlight', <HighlighterIcon />, () => run(toggleHighlightCommand), {
        shortcut: 'Ctrl+Shift+H'
      })}
      {button('editor.superscript', <SuperscriptIcon />, () => run(toggleSuperscriptCommand))}
      {button('editor.subscript', <SubscriptIcon />, () => run(toggleSubscriptCommand))}
      <ColorPicker
        t={t}
        labelKey="editor.textColor"
        icon={<PaletteIcon />}
        colors={TEXT_COLORS}
        disabled={disabled}
        onPick={(color) => run(setTextColorCommand, color)}
      />
      <ColorPicker
        t={t}
        labelKey="editor.bgColor"
        icon={<PaintBucketIcon />}
        colors={BG_COLORS}
        disabled={disabled}
        onPick={(color) => run(setBgColorCommand, color)}
      />
      {button('editor.clearFormatting', <EraserIcon />, () => run(clearFormattingCommand), {
        shortcut: 'Ctrl+\\'
      })}
      <Divider />
      {button('editor.bulletList', <ListIcon />, () => run(toggleBulletListCommand))}
      {button('editor.orderedList', <ListOrderedIcon />, () => run(toggleOrderedListCommand))}
      {button('editor.checklist', <ListChecksIcon />, () => run(toggleTaskListCommand))}
      {button('editor.indent', <IndentIncreaseIcon />, () => run(sinkListItemCommand), {
        shortcut: 'Tab'
      })}
      {button('editor.outdent', <IndentDecreaseIcon />, () => run(liftListItemCommand), {
        shortcut: 'Shift+Tab'
      })}
      <Divider />
      {button('editor.blockquote', <TextQuoteIcon />, () => run(wrapInBlockquoteCommand))}
      {button('editor.inlineCode', <CodeIcon />, () => run(toggleInlineCodeCommand))}
      {button('editor.codeBlock', <SquareCodeIcon />, () => run(createCodeBlockCommand))}
      {button('editor.table', <TableIcon />, () => run(insertTableCommand, { row: 3, col: 3 }))}
      <ToolbarButton
        label={t('editor.image')}
        icon={<ImageIcon />}
        onClick={onInsertImage}
        disabled={disabled}
      />
      {onInsertVideo && (
        <ToolbarButton
          label={t('editor.video')}
          icon={<VideoIcon />}
          onClick={onInsertVideo}
          disabled={disabled}
        />
      )}
      <Popover open={linkOpen} onOpenChange={setLinkOpen}>
        <PopoverTrigger
          render={
            <ToolbarButton
              label={t('editor.link')}
              icon={<LinkIcon />}
              onClick={() => undefined}
              disabled={disabled}
            />
          }
        />
        <PopoverContent className="w-72 p-3" align="start">
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              const href = linkUrl.trim()
              if (href.length === 0) return
              run(toggleLinkCommand, { href })
              setLinkUrl('')
              setLinkOpen(false)
            }}
          >
            <Input
              autoFocus
              value={linkUrl}
              onChange={(event) => setLinkUrl(event.target.value)}
              placeholder="https://"
              aria-label={t('editor.linkPrompt')}
            />
            <Button type="submit" size="sm">
              {t('editor.insertLink')}
            </Button>
          </form>
        </PopoverContent>
      </Popover>
      {button('editor.divider', <MinusIcon />, () => run(insertHrCommand))}
    </div>
  )
}

function Divider() {
  return <Separator orientation="vertical" className="mx-1 h-5!" />
}

function ToolbarButton({
  label,
  shortcut,
  icon,
  onClick,
  disabled,
  ...rest
}: {
  label: string
  shortcut?: string
  icon: React.ReactNode
  onClick: () => void
  disabled?: boolean
} & Omit<React.ComponentProps<typeof Button>, 'onClick'>) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="size-7 [&_svg]:size-4"
            aria-label={label}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onClick}
            {...rest}
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut && <span className="text-muted-foreground ml-2 text-[10px]">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  )
}

function ColorPicker({
  t,
  labelKey,
  icon,
  colors,
  disabled,
  onPick
}: {
  t: Translate
  labelKey: MessageKey
  icon: React.ReactNode
  colors: string[]
  disabled: boolean
  onPick: (color: string | undefined) => void
}) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <ToolbarButton
            label={t(labelKey)}
            icon={icon}
            onClick={() => undefined}
            disabled={disabled}
          />
        }
      />
      <PopoverContent className="w-auto p-2" align="start">
        <div className="grid grid-cols-4 gap-1.5">
          {colors.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              className="focus-visible:ring-ring size-6 rounded-md border outline-none focus-visible:ring-2"
              style={{ backgroundColor: color }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onPick(color)}
            />
          ))}
        </div>
        <Button
          variant="ghost"
          size="xs"
          className="mt-2 w-full"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onPick(undefined)}
        >
          {t('editor.removeColor')}
        </Button>
      </PopoverContent>
    </Popover>
  )
}

import { useState } from 'react'
import {
  BoldIcon,
  ClipboardIcon,
  ClipboardPasteIcon,
  CodeIcon,
  CopyIcon,
  EraserIcon,
  HighlighterIcon,
  ItalicIcon,
  ListTodoIcon,
  RedoIcon,
  ScissorsIcon,
  StrikethroughIcon,
  TypeIcon,
  UnderlineIcon,
  UndoIcon
} from 'lucide-react'
import {
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleStrongCommand
} from '@milkdown/kit/preset/commonmark'
import { toggleStrikethroughCommand } from '@milkdown/kit/preset/gfm'
import { redoCommand, undoCommand } from '@milkdown/kit/plugin/history'
import type { $Command } from '@milkdown/kit/utils'
import type { WindowEditAction } from '@shared/ipc/contracts'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useT } from '@/i18n'
import {
  clearFormattingCommand,
  toggleHighlightCommand,
  toggleUnderlineCommand
} from './milkdown-extensions'

interface EditorContextMenuProps {
  children: React.ReactNode
  onCommand: <T>(command: $Command<T>, payload?: T) => void
  onEditAction: (action: WindowEditAction) => void
  onCreateTask?: () => void
  hasSelection: () => boolean
  disabled?: boolean
}

export function EditorContextMenu({
  children,
  onCommand,
  onEditAction,
  onCreateTask,
  hasSelection,
  disabled = false
}: EditorContextMenuProps) {
  const t = useT()
  const [selected, setSelected] = useState(false)

  return (
    <ContextMenu
      onOpenChange={(open) => {
        if (open) setSelected(hasSelection())
      }}
    >
      <ContextMenuTrigger className="h-full min-h-0 select-text">{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-64" finalFocus={false}>
        <ContextMenuItem disabled={disabled || !selected} onClick={() => onEditAction('cut')}>
          <ScissorsIcon />
          {t('editor.cut')}
          <ContextMenuShortcut>Ctrl+X</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem disabled={!selected} onClick={() => onEditAction('copy')}>
          <CopyIcon />
          {t('editor.copy')}
          <ContextMenuShortcut>Ctrl+C</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem disabled={disabled} onClick={() => onEditAction('paste')}>
          <ClipboardPasteIcon />
          {t('editor.paste')}
          <ContextMenuShortcut>Ctrl+V</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem disabled={disabled} onClick={() => onEditAction('pasteAndMatchStyle')}>
          <ClipboardIcon />
          {t('editor.pastePlainText')}
          <ContextMenuShortcut>Ctrl+Shift+V</ContextMenuShortcut>
        </ContextMenuItem>

        <ContextMenuSeparator />

        <ContextMenuSub>
          <ContextMenuSubTrigger
            disabled={disabled}
            className="[&_svg]:text-muted-foreground gap-2.5 [&_svg]:size-4"
          >
            <TypeIcon />
            {t('editor.format')}
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-56">
            <ContextMenuItem disabled={disabled} onClick={() => onCommand(toggleStrongCommand)}>
              <BoldIcon />
              {t('editor.bold')}
              <ContextMenuShortcut>Ctrl+B</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem disabled={disabled} onClick={() => onCommand(toggleEmphasisCommand)}>
              <ItalicIcon />
              {t('editor.italic')}
              <ContextMenuShortcut>Ctrl+I</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem disabled={disabled} onClick={() => onCommand(toggleUnderlineCommand)}>
              <UnderlineIcon />
              {t('editor.underline')}
              <ContextMenuShortcut>Ctrl+U</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem
              disabled={disabled}
              onClick={() => onCommand(toggleStrikethroughCommand)}
            >
              <StrikethroughIcon />
              {t('editor.strikethrough')}
            </ContextMenuItem>
            <ContextMenuItem disabled={disabled} onClick={() => onCommand(toggleHighlightCommand)}>
              <HighlighterIcon />
              {t('editor.highlight')}
              <ContextMenuShortcut>Ctrl+Shift+H</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem disabled={disabled} onClick={() => onCommand(toggleInlineCodeCommand)}>
              <CodeIcon />
              {t('editor.inlineCode')}
            </ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>

        <ContextMenuItem disabled={disabled} onClick={() => onCommand(clearFormattingCommand)}>
          <EraserIcon />
          {t('editor.clearFormatting')}
          <ContextMenuShortcut>Ctrl+\</ContextMenuShortcut>
        </ContextMenuItem>

        {onCreateTask && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem onClick={onCreateTask}>
              <ListTodoIcon />
              {t('editor.createTask')}
            </ContextMenuItem>
          </>
        )}

        <ContextMenuSeparator />

        <ContextMenuItem disabled={disabled} onClick={() => onCommand(undoCommand)}>
          <UndoIcon />
          {t('editor.undo')}
          <ContextMenuShortcut>Ctrl+Z</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem disabled={disabled} onClick={() => onCommand(redoCommand)}>
          <RedoIcon />
          {t('editor.redo')}
          <ContextMenuShortcut>Ctrl+Shift+Z</ContextMenuShortcut>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

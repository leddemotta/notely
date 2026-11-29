import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  FilePlusIcon,
  LayoutTemplateIcon,
  FileTextIcon,
  FolderIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  PencilIcon,
  PinIcon,
  SearchIcon,
  StarIcon,
  Trash2Icon,
  UploadIcon,
  XIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { Folder, Note } from '@shared/schemas/notes'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput
} from '@/components/ui/input-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT, type Translate } from '@/i18n'
import { cn } from '@/lib/utils'
import { useNotesStore } from '@/stores/notes-store'

interface NoteTreeProps {
  onImport: () => void
  onNewFromTemplate: () => void
  onOpenTrash: () => void
}

type Editing =
  { kind: 'folder' | 'note'; id: string } | { kind: 'new-folder'; parentId: string | null } | null

export function NoteTree({ onImport, onOpenTrash, onNewFromTemplate }: NoteTreeProps) {
  const t = useT()
  const {
    folders,
    notes,
    deletedNotes,
    selectedNoteId,
    expandedFolderIds,
    searchQuery,
    searchHits
  } = useNotesStore()
  const {
    select,
    toggleFolder,
    createNote,
    createFolder,
    renameFolder,
    deleteFolder,
    renameNote,
    moveNote,
    toggleNoteFlag,
    duplicateNote,
    deleteNote,
    search
  } = useNotesStore()
  const [editing, setEditing] = useState<Editing>(null)
  const [pendingFolderDelete, setPendingFolderDelete] = useState<Folder | null>(null)
  const [query, setQuery] = useState(searchQuery)

  useEffect(() => {
    const timer = setTimeout(() => void search(query), 200)
    return () => clearTimeout(timer)
  }, [query, search])

  const childrenOf = useMemo(() => {
    const map = new Map<string | null, { folders: Folder[]; notes: Note[] }>()
    const bucket = (key: string | null) => {
      if (!map.has(key)) map.set(key, { folders: [], notes: [] })
      return map.get(key)!
    }
    for (const folder of [...folders].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
    ))
      bucket(folder.parentId).folders.push(folder)
    for (const note of [...notes].sort(
      (a, b) =>
        Number(b.isPinned) - Number(a.isPinned) ||
        a.sortOrder - b.sortOrder ||
        a.title.localeCompare(b.title)
    ))
      bucket(note.folderId).notes.push(note)
    return map
  }, [folders, notes])

  const handleCreateNote = async (folderId: string | null) => {
    try {
      await createNote(folderId, t('notes.untitled'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('editor.saveFailed'))
    }
  }

  const commitFolderName = async (name: string) => {
    const current = editing
    setEditing(null)
    const trimmed = name.trim()
    if (!current || trimmed.length === 0) return
    try {
      if (current.kind === 'new-folder') await createFolder(current.parentId, trimmed)
      else if (current.kind === 'folder') await renameFolder(current.id, trimmed)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('notes.renameFailed'))
    }
  }

  const commitNoteTitle = async (id: string, title: string) => {
    setEditing(null)
    const trimmed = title.trim()
    if (trimmed.length === 0) return
    try {
      await renameNote(id, trimmed)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('notes.renameFailed'))
    }
  }

  const renderNote = (note: Note, depth: number) => {
    const isEditing = editing?.kind === 'note' && editing.id === note.id
    return (
      <ContextMenu key={note.id}>
        <ContextMenuTrigger
          render={<li />}
          className={cn(
            'group flex h-7 cursor-pointer items-center gap-1.5 rounded-md pr-1 text-sm select-none',
            selectedNoteId === note.id ? 'bg-accent font-medium' : 'hover:bg-accent/60'
          )}
          style={{ paddingLeft: 8 + depth * 14 }}
          onClick={() => select(note.id)}
          onDoubleClick={() => setEditing({ kind: 'note', id: note.id })}
        >
          <FileTextIcon className="text-muted-foreground size-3.5 shrink-0" />
          {isEditing ? (
            <InlineInput
              initial={note.title}
              onCommit={(value) => void commitNoteTitle(note.id, value)}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <span className="flex-1 truncate">{note.title}</span>
          )}
          {note.isPinned && <PinIcon className="text-muted-foreground size-3 shrink-0" />}
          {note.isFavorite && (
            <StarIcon className="size-3 shrink-0 fill-amber-400 text-amber-400" />
          )}
        </ContextMenuTrigger>
        <ContextMenuContent className="w-52">
          <ContextMenuItem onClick={() => setEditing({ kind: 'note', id: note.id })}>
            <PencilIcon />
            {t('notes.rename')}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => void duplicateNote(note.id)}>
            <CopyIcon />
            {t('common.duplicate')}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => void toggleNoteFlag(note.id, 'isPinned')}>
            <PinIcon />
            {note.isPinned ? t('notes.unpin') : t('notes.pin')}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => void toggleNoteFlag(note.id, 'isFavorite')}>
            <StarIcon />
            {note.isFavorite ? t('notes.unfavorite') : t('notes.favorite')}
          </ContextMenuItem>
          <ContextMenuSub>
            <ContextMenuSubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
              <FolderIcon />
              {t('notes.moveTo')}
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-52">
              <ContextMenuRadioGroup
                value={note.folderId ?? 'root'}
                onValueChange={(value) =>
                  void moveNote(note.id, value === 'root' ? null : String(value))
                }
              >
                <ContextMenuRadioItem value="root">{t('notes.root')}</ContextMenuRadioItem>
                {folders.map((folder) => (
                  <ContextMenuRadioItem key={folder.id} value={folder.id}>
                    <span className="truncate">{folder.path}</span>
                  </ContextMenuRadioItem>
                ))}
              </ContextMenuRadioGroup>
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuSeparator />
          <ContextMenuItem
            variant="destructive"
            onClick={() => {
              void deleteNote(note.id).then(() => toast.success(t('notes.movedToTrash')))
            }}
          >
            <Trash2Icon />
            {t('notes.delete')}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )
  }

  const renderFolder = (folder: Folder, depth: number) => {
    const expanded = expandedFolderIds.includes(folder.id)
    const isEditing = editing?.kind === 'folder' && editing.id === folder.id
    const children = childrenOf.get(folder.id) ?? { folders: [], notes: [] }
    return (
      <li key={folder.id}>
        <ContextMenu>
          <ContextMenuTrigger
            render={<div />}
            className="hover:bg-accent/60 flex h-7 cursor-pointer items-center gap-1 rounded-md pr-1 text-sm select-none"
            style={{ paddingLeft: 2 + depth * 14 }}
            onClick={() => toggleFolder(folder.id)}
            onDoubleClick={() => setEditing({ kind: 'folder', id: folder.id })}
          >
            {expanded ? (
              <ChevronDownIcon className="text-muted-foreground size-3.5 shrink-0" />
            ) : (
              <ChevronRightIcon className="text-muted-foreground size-3.5 shrink-0" />
            )}
            {expanded ? (
              <FolderOpenIcon className="text-muted-foreground size-3.5 shrink-0" />
            ) : (
              <FolderIcon className="text-muted-foreground size-3.5 shrink-0" />
            )}
            {isEditing ? (
              <InlineInput
                initial={folder.name}
                onCommit={(value) => void commitFolderName(value)}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <span className="flex-1 truncate font-medium">{folder.name}</span>
            )}
          </ContextMenuTrigger>
          <ContextMenuContent className="w-52">
            <ContextMenuItem onClick={() => void handleCreateNote(folder.id)}>
              <FilePlusIcon />
              {t('notes.newNote')}
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => setEditing({ kind: 'new-folder', parentId: folder.id })}
            >
              <FolderPlusIcon />
              {t('notes.newFolder')}
            </ContextMenuItem>
            <ContextMenuItem onClick={() => setEditing({ kind: 'folder', id: folder.id })}>
              <PencilIcon />
              {t('notes.rename')}
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive" onClick={() => setPendingFolderDelete(folder)}>
              <Trash2Icon />
              {t('notes.delete')}
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
        {(expanded || (editing?.kind === 'new-folder' && editing.parentId === folder.id)) && (
          <ul>
            {editing?.kind === 'new-folder' &&
              editing.parentId === folder.id &&
              renderNewFolderInput(depth + 1)}
            {children.folders.map((child) => renderFolder(child, depth + 1))}
            {children.notes.map((note) => renderNote(note, depth + 1))}
          </ul>
        )}
      </li>
    )
  }

  const renderNewFolderInput = (depth: number) => (
    <li
      key="new-folder"
      className="flex h-7 items-center gap-1 text-sm"
      style={{ paddingLeft: 20 + depth * 14 }}
    >
      <FolderIcon className="text-muted-foreground size-3.5 shrink-0" />
      <InlineInput
        initial=""
        placeholder={t('notes.folderNamePlaceholder')}
        onCommit={(value) => void commitFolderName(value)}
        onCancel={() => setEditing(null)}
      />
    </li>
  )

  const root = childrenOf.get(null) ?? { folders: [], notes: [] }
  const isSearching = query.trim().length > 0

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-0.5 px-2 py-1.5">
        <span className="text-muted-foreground flex-1 px-1 text-xs font-medium uppercase">
          {t('notes.title')}
        </span>
        <IconAction
          t={t}
          label={t('notes.newNote')}
          icon={<FilePlusIcon />}
          onClick={() => void handleCreateNote(null)}
        />
        <IconAction
          t={t}
          label={t('notes.newFolder')}
          icon={<FolderPlusIcon />}
          onClick={() => setEditing({ kind: 'new-folder', parentId: null })}
        />
        <IconAction
          t={t}
          label={t('templates.newFromTemplate')}
          icon={<LayoutTemplateIcon />}
          onClick={onNewFromTemplate}
        />
        <IconAction t={t} label={t('notes.import')} icon={<UploadIcon />} onClick={onImport} />
        <IconAction
          t={t}
          label={`${t('notes.trash')} (${deletedNotes.length})`}
          icon={<Trash2Icon />}
          onClick={onOpenTrash}
        />
      </div>
      <div className="px-2 pb-1.5">
        <InputGroup className="h-7">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            value={query}
            placeholder={t('notes.searchPlaceholder')}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                aria-label={t('common.close')}
                onClick={() => setQuery('')}
              >
                <XIcon />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {isSearching ? (
          searchHits.length === 0 ? (
            <p className="text-muted-foreground px-2 py-3 text-xs">
              {t('notes.searchEmpty', { query })}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {searchHits.map((hit) => (
                <li
                  key={hit.noteId}
                  className={cn(
                    'hover:bg-accent/60 cursor-pointer rounded-md px-2 py-1.5 text-sm',
                    selectedNoteId === hit.noteId && 'bg-accent'
                  )}
                  onClick={() => select(hit.noteId)}
                >
                  <div className="truncate font-medium">{hit.title}</div>
                  <div className="text-muted-foreground line-clamp-2 text-xs">
                    {hit.snippet.split(/(\[\[.*?\]\])/).map((part, index) =>
                      part.startsWith('[[') ? (
                        <mark
                          key={index}
                          className="rounded-sm bg-amber-200/60 px-0.5 text-inherit dark:bg-amber-500/30"
                        >
                          {part.slice(2, -2)}
                        </mark>
                      ) : (
                        <span key={index}>{part}</span>
                      )
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : (
          <ul className="flex flex-col gap-0.5">
            {editing?.kind === 'new-folder' && editing.parentId === null && renderNewFolderInput(0)}
            {root.folders.map((folder) => renderFolder(folder, 0))}
            {root.notes.map((note) => renderNote(note, 0))}
            {folders.length === 0 && notes.length === 0 && editing === null && (
              <li className="text-muted-foreground px-2 py-3 text-xs">
                {t('notes.emptyDescription')}
              </li>
            )}
          </ul>
        )}
      </div>

      <AlertDialog
        open={pendingFolderDelete !== null}
        onOpenChange={(open) => !open && setPendingFolderDelete(null)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('notes.deleteFolderTitle', { name: pendingFolderDelete?.name ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>{t('notes.deleteFolderDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (pendingFolderDelete) void deleteFolder(pendingFolderDelete.id)
              }}
            >
              {t('notes.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function IconAction({
  t,
  label,
  icon,
  onClick
}: {
  t: Translate
  label: string
  icon: React.ReactNode
  onClick: () => void
}) {
  void t
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="size-6 [&_svg]:size-3.5"
            aria-label={label}
            onClick={onClick}
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function InlineInput({
  initial,
  placeholder,
  onCommit,
  onCancel
}: {
  initial: string
  placeholder?: string
  onCommit: (value: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(initial)
  const committed = useRef(false)
  const commit = () => {
    if (committed.current) return
    committed.current = true
    onCommit(value)
  }
  return (
    <input
      autoFocus
      value={value}
      placeholder={placeholder}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setValue(event.target.value)}
      onBlur={commit}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          committed.current = true
          onCancel()
        }
      }}
      className="bg-background ring-ring/40 h-5 min-w-0 flex-1 rounded px-1 text-sm ring-1 outline-none select-text"
    />
  )
}

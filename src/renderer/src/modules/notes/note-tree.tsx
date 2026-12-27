import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  type SortingStrategy
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ClipboardCopyIcon,
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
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
import { NOTE_SORTS, type NoteSort } from '@shared/schemas/settings'
import { compareFolders, compareNotes, moveNoteId } from '@shared/utils/note-sort'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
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
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput
} from '@/components/ui/input-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT, type MessageKey, type Translate } from '@/i18n'
import { copyText } from '@/lib/copy-text'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'
import { useNotesStore } from '@/stores/notes-store'
import { useSettingsStore } from '@/stores/settings-store'

const NOTE_SORT_KEYS: Record<NoteSort, MessageKey> = {
  manual: 'notes.sortManual',
  'title-asc': 'notes.sortTitleAsc',
  'title-desc': 'notes.sortTitleDesc',
  updated: 'notes.sortUpdated',
  created: 'notes.sortCreated'
}

interface DragHandle {
  ref: (element: HTMLElement | null) => void
  style: React.CSSProperties
  listeners: ReturnType<typeof useSortable>['listeners']
  isDragging: boolean
}

/** One note row that can be dragged within its folder (pointer only; the menu has Move up/down). */
function SortableNote({
  id,
  disabled,
  children
}: {
  id: string
  disabled: boolean
  children: (handle: DragHandle) => React.ReactNode
}) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled
  })
  return children({
    ref: setNodeRef,
    style: { transform: CSS.Translate.toString(transform), transition },
    listeners: disabled ? undefined : listeners,
    isDragging
  })
}

/** Drag ids: notes use their own id; folders are dragged as `folder-drag:<id>`. */
const FOLDER_DRAG = 'folder-drag:'
/** Drop ids: a folder row is `folder:<id>`, the top-level strip is `folder:root`. */
const FOLDER_DROP = 'folder:'
const ROOT_DROP = `${FOLDER_DROP}root`

/** No shifting while sorted by title or date: notes can still be dropped into folders. */
const noSorting: SortingStrategy = () => null

/** A folder row that can be dragged onto another folder and receives notes and folders. */
function FolderDnd({
  id,
  disabled,
  children
}: {
  id: string
  disabled: boolean
  children: (handle: {
    ref: (element: HTMLElement | null) => void
    listeners: ReturnType<typeof useDraggable>['listeners']
    isDragging: boolean
    isOver: boolean
  }) => React.ReactNode
}) {
  const drag = useDraggable({ id: `${FOLDER_DRAG}${id}`, disabled })
  const drop = useDroppable({ id: `${FOLDER_DROP}${id}` })
  return children({
    ref: (element) => {
      drag.setNodeRef(element)
      drop.setNodeRef(element)
    },
    listeners: disabled ? undefined : drag.listeners,
    isDragging: drag.isDragging,
    isOver: drop.isOver
  })
}

/** Shown while dragging: drop here to move a note or folder to the top level. */
function RootDropZone({ label }: { label: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: ROOT_DROP })
  return (
    <li
      ref={setNodeRef}
      data-slot="note-root-drop"
      className={cn(
        'text-muted-foreground mt-1 flex h-8 items-center justify-center rounded-lg border border-dashed text-xs',
        isOver && 'border-primary bg-primary/10 text-foreground'
      )}
    >
      {label}
    </li>
  )
}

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
    setAllFoldersExpanded,
    createNote,
    createFolder,
    renameFolder,
    moveFolder,
    deleteFolder,
    renameNote,
    moveNote,
    toggleNoteFlag,
    duplicateNote,
    deleteNote,
    reorderNotes,
    search
  } = useNotesStore()
  const sort = useSettingsStore((state) => state.settings.general.noteSort)
  const updateSettings = useSettingsStore((state) => state.update)
  const manualOrder = sort === 'manual'
  const setSort = (next: NoteSort) =>
    void updateSettings({ general: { noteSort: next } }).catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))
    )
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const [editing, setEditing] = useState<Editing>(null)
  const [pendingFolderDelete, setPendingFolderDelete] = useState<Folder | null>(null)
  const [query, setQuery] = useState(searchQuery)
  /** What is being dragged (for the overlay and the top-level drop strip). */
  const [dragging, setDragging] = useState<{ kind: 'note' | 'folder'; label: string } | null>(null)
  /** The row clicked last: F2 renames it (the open note when no row was clicked yet). */
  const [lastItem, setLastItem] = useState<{ kind: 'note' | 'folder'; id: string } | null>(null)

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
    for (const folder of [...folders].sort(compareFolders(sort)))
      bucket(folder.parentId).folders.push(folder)
    for (const note of [...notes].sort(compareNotes(sort))) bucket(note.folderId).notes.push(note)
    return map
  }, [folders, notes, sort])

  const saveOrder = (orderedIds: string[] | null) => {
    if (!orderedIds) return
    void reorderNotes(orderedIds).catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))
    )
  }

  const siblingIds = (note: Note) =>
    (childrenOf.get(note.folderId)?.notes ?? []).map((sibling) => sibling.id)

  const showError = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : t('notes.moveFailed'))

  /** True when `folderId` is `ancestorId` or inside it. */
  const isWithin = (folderId: string | null, ancestorId: string): boolean => {
    let current = folderId
    let guard = 0
    while (current && guard < 256) {
      if (current === ancestorId) return true
      current = folders.find((folder) => folder.id === current)?.parentId ?? null
      guard += 1
    }
    return false
  }

  /** The folder a drop target stands for: a folder row, the top-level strip or a note's folder. */
  const targetFolder = (overId: string): string | null | undefined => {
    if (overId === ROOT_DROP) return null
    if (overId.startsWith(FOLDER_DROP)) return overId.slice(FOLDER_DROP.length)
    return notes.find((item) => item.id === overId)?.folderId
  }

  /** The pointer decides; away from every row, the nearest note of the same folder (reorder). */
  const collisions: CollisionDetection = (args) => {
    const within = pointerWithin(args)
    if (within.length > 0) return within
    const note = notes.find((item) => item.id === args.active.id)
    if (!note) return []
    const siblings = new Set(siblingIds(note))
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter((container) =>
        siblings.has(String(container.id))
      )
    })
  }

  const handleDragStart = ({ active }: DragStartEvent) => {
    const id = String(active.id)
    if (id.startsWith(FOLDER_DRAG)) {
      const folder = folders.find((item) => item.id === id.slice(FOLDER_DRAG.length))
      setDragging(folder ? { kind: 'folder', label: folder.name } : null)
    } else {
      const note = notes.find((item) => item.id === id)
      setDragging(note ? { kind: 'note', label: note.title } : null)
    }
  }

  /**
   * Notes dropped on a folder (or on a note of another folder) move into it; on a note of the same
   * folder they take its place (manual order). Folders dropped on a folder move inside it.
   */
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null)
    if (!over) return
    const activeId = String(active.id)
    const overId = String(over.id)
    const target = targetFolder(overId)
    if (target === undefined) return

    if (activeId.startsWith(FOLDER_DRAG)) {
      const folder = folders.find((item) => item.id === activeId.slice(FOLDER_DRAG.length))
      if (!folder || target === folder.parentId || isWithin(target, folder.id)) return
      void moveFolder(folder.id, target).catch(showError)
      return
    }

    const note = notes.find((item) => item.id === activeId)
    if (!note || overId === note.id) return
    if (target !== note.folderId) {
      void moveNote(note.id, target).catch(showError)
      return
    }
    if (manualOrder && !overId.startsWith(FOLDER_DROP)) {
      saveOrder(moveNoteId(siblingIds(note), note.id, overId))
    }
  }

  // F2 renames the row clicked last (or the open note), like Windows Explorer.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'F2' || event.ctrlKey || event.altKey || event.metaKey) return
      // While searching the tree is replaced by the results, so there is no row to rename.
      if (editing || query.trim().length > 0) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [role="dialog"]')) return
      const item =
        lastItem &&
        (lastItem.kind === 'note'
          ? notes.some((note) => note.id === lastItem.id)
          : folders.some((folder) => folder.id === lastItem.id))
          ? lastItem
          : selectedNoteId
            ? { kind: 'note' as const, id: selectedNoteId }
            : null
      if (!item) return
      event.preventDefault()
      // Its parents must be open for the inline field to be visible.
      let parent =
        item.kind === 'folder'
          ? (folders.find((entry) => entry.id === item.id)?.parentId ?? null)
          : (notes.find((entry) => entry.id === item.id)?.folderId ?? null)
      let guard = 0
      while (parent && guard < 256) {
        if (!expandedFolderIds.includes(parent)) toggleFolder(parent)
        parent = folders.find((entry) => entry.id === parent)?.parentId ?? null
        guard += 1
      }
      setEditing(item)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, query, lastItem, notes, folders, selectedNoteId, expandedFolderIds, toggleFolder])

  const moveBy = (note: Note, step: -1 | 1) => {
    const ids = siblingIds(note)
    const target = ids[ids.indexOf(note.id) + step]
    if (target) saveOrder(moveNoteId(ids, note.id, target))
  }

  const copyMarkdown = (note: Note) =>
    void notely.notes
      .read({ id: note.id })
      .then((content) => copyText(t, content.content, 'notes.markdownCopied'))
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : t('common.clipboardUnavailable'))
      )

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

  const renderNote = (note: Note, depth: number, siblings: Note[]) => {
    const isEditing = editing?.kind === 'note' && editing.id === note.id
    const selected = selectedNoteId === note.id
    const position = siblings.indexOf(note)
    return (
      <SortableNote key={note.id} id={note.id} disabled={isEditing}>
        {(drag) => (
          <ContextMenu>
            <ContextMenuTrigger
              // Pointer drag only, like the task cards: keyboard users have Move up/down in the menu.
              render={<li ref={drag.ref} style={{ ...drag.style, paddingLeft: 10 + depth * 14 }} />}
              {...drag.listeners}
              data-slot="note-row"
              className={cn(
                'group flex h-8 cursor-pointer items-center gap-2 rounded-lg pr-2 text-sm transition-colors select-none',
                selected
                  ? 'bg-accent text-accent-foreground font-medium shadow-2xs'
                  : 'hover:bg-accent/60',
                drag.isDragging && 'relative z-10 opacity-60'
              )}
              onClick={() => {
                setLastItem({ kind: 'note', id: note.id })
                select(note.id)
              }}
              onDoubleClick={() => setEditing({ kind: 'note', id: note.id })}
            >
              <FileTextIcon
                className={cn(
                  'size-3.5 shrink-0',
                  selected ? 'text-primary dark:text-sidebar-primary' : 'text-muted-foreground'
                )}
              />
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
                <ContextMenuShortcut>F2</ContextMenuShortcut>
              </ContextMenuItem>
              <ContextMenuItem onClick={() => void duplicateNote(note.id)}>
                <CopyIcon />
                {t('common.duplicate')}
              </ContextMenuItem>
              <ContextMenuItem onClick={() => copyMarkdown(note)}>
                <ClipboardCopyIcon />
                {t('notes.copyMarkdown')}
              </ContextMenuItem>
              {manualOrder && siblings.length > 1 && (
                <>
                  <ContextMenuItem disabled={position <= 0} onClick={() => moveBy(note, -1)}>
                    <ArrowUpIcon />
                    {t('notes.moveUp')}
                  </ContextMenuItem>
                  <ContextMenuItem
                    disabled={position === siblings.length - 1}
                    onClick={() => moveBy(note, 1)}
                  >
                    <ArrowDownIcon />
                    {t('notes.moveDown')}
                  </ContextMenuItem>
                </>
              )}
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
        )}
      </SortableNote>
    )
  }

  const renderNotes = (list: Note[], depth: number) => (
    <SortableContext
      items={list.map((note) => note.id)}
      strategy={manualOrder ? verticalListSortingStrategy : noSorting}
    >
      {list.map((note) => renderNote(note, depth, list))}
    </SortableContext>
  )

  const renderFolder = (folder: Folder, depth: number) => {
    const expanded = expandedFolderIds.includes(folder.id)
    const isEditing = editing?.kind === 'folder' && editing.id === folder.id
    const children = childrenOf.get(folder.id) ?? { folders: [], notes: [] }
    const itemCount = children.folders.length + children.notes.length
    return (
      <li key={folder.id}>
        <FolderDnd id={folder.id} disabled={isEditing}>
          {(dnd) => (
            <ContextMenu>
              <ContextMenuTrigger
                render={<div ref={dnd.ref} />}
                {...dnd.listeners}
                data-slot="folder-row"
                className={cn(
                  'group hover:bg-accent/60 flex h-8 cursor-pointer items-center gap-1.5 rounded-lg pr-1.5 text-sm transition-colors select-none',
                  dnd.isDragging && 'opacity-60',
                  dnd.isOver && !dnd.isDragging && 'bg-primary/10 ring-primary/40 ring-1 ring-inset'
                )}
                style={{ paddingLeft: 6 + depth * 14 }}
                onClick={() => {
                  setLastItem({ kind: 'folder', id: folder.id })
                  toggleFolder(folder.id)
                }}
                onDoubleClick={() => setEditing({ kind: 'folder', id: folder.id })}
              >
                {expanded ? (
                  <ChevronDownIcon className="text-muted-foreground size-3.5 shrink-0" />
                ) : (
                  <ChevronRightIcon className="text-muted-foreground size-3.5 shrink-0" />
                )}
                {expanded ? (
                  <FolderOpenIcon className="text-primary/80 dark:text-sidebar-primary size-3.5 shrink-0" />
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
                  <>
                    <span className="flex-1 truncate font-medium">{folder.name}</span>
                    {itemCount > 0 && (
                      <span className="text-muted-foreground px-1 text-[11px] tabular-nums group-hover:hidden">
                        {itemCount}
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={t('notes.newNote')}
                      onClick={(event) => {
                        event.stopPropagation()
                        void handleCreateNote(folder.id)
                      }}
                      className="text-muted-foreground hover:bg-background hover:text-foreground hidden size-5 items-center justify-center rounded-md group-hover:flex"
                    >
                      <FilePlusIcon className="size-3" />
                    </button>
                  </>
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
                  <ContextMenuShortcut>F2</ContextMenuShortcut>
                </ContextMenuItem>
                <ContextMenuSub>
                  <ContextMenuSubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
                    <FolderIcon />
                    {t('notes.moveTo')}
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="w-52">
                    <ContextMenuRadioGroup
                      value={folder.parentId ?? 'root'}
                      onValueChange={(value) =>
                        void moveFolder(folder.id, value === 'root' ? null : String(value)).catch(
                          showError
                        )
                      }
                    >
                      <ContextMenuRadioItem value="root">{t('notes.root')}</ContextMenuRadioItem>
                      {folders
                        .filter((other) => !isWithin(other.id, folder.id))
                        .map((other) => (
                          <ContextMenuRadioItem key={other.id} value={other.id}>
                            <span className="truncate">{other.path}</span>
                          </ContextMenuRadioItem>
                        ))}
                    </ContextMenuRadioGroup>
                  </ContextMenuSubContent>
                </ContextMenuSub>
                <ContextMenuSeparator />
                <ContextMenuItem
                  variant="destructive"
                  onClick={() => setPendingFolderDelete(folder)}
                >
                  <Trash2Icon />
                  {t('notes.delete')}
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          )}
        </FolderDnd>
        {(expanded || (editing?.kind === 'new-folder' && editing.parentId === folder.id)) && (
          <ul>
            {editing?.kind === 'new-folder' &&
              editing.parentId === folder.id &&
              renderNewFolderInput(depth + 1)}
            {children.folders.map((child) => renderFolder(child, depth + 1))}
            {renderNotes(children.notes, depth + 1)}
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
  /** One button: closes every folder while any is open, otherwise opens them all. */
  const anyExpanded = folders.some((folder) => expandedFolderIds.includes(folder.id))

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1.5 px-3 pt-3 pb-2">
        <Button
          size="sm"
          className="flex-1 justify-start gap-1.5"
          onClick={() => void handleCreateNote(null)}
        >
          <FilePlusIcon className="size-3.5" />
          {t('notes.newNote')}
        </Button>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="outline"
                size="icon-sm"
                className="bg-background shrink-0"
                aria-label={t('notes.newFolder')}
                onClick={() => setEditing({ kind: 'new-folder', parentId: null })}
              />
            }
          >
            <FolderPlusIcon className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent>{t('notes.newFolder')}</TooltipContent>
        </Tooltip>
        {folders.length > 0 && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="bg-background shrink-0"
                  data-slot="note-tree-expand-toggle"
                  aria-label={anyExpanded ? t('notes.collapseAll') : t('notes.expandAll')}
                  onClick={() => setAllFoldersExpanded(!anyExpanded)}
                />
              }
            >
              {anyExpanded ? (
                <ChevronsDownUpIcon className="size-3.5" />
              ) : (
                <ChevronsUpDownIcon className="size-3.5" />
              )}
            </TooltipTrigger>
            <TooltipContent>
              {anyExpanded ? t('notes.collapseAll') : t('notes.expandAll')}
            </TooltipContent>
          </Tooltip>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant={manualOrder ? 'outline' : 'secondary'}
                size="icon-sm"
                className={cn('shrink-0', manualOrder && 'bg-background')}
                aria-label={t('notes.sort')}
                title={`${t('notes.sort')}: ${t(NOTE_SORT_KEYS[sort])}`}
              />
            }
          >
            <ArrowUpDownIcon className="size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t('notes.sort')}</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={sort}
                onValueChange={(value) => setSort(value as NoteSort)}
              >
                {NOTE_SORTS.map((option) => (
                  <DropdownMenuRadioItem key={option} value={option} closeOnClick>
                    {t(NOTE_SORT_KEYS[option])}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            {manualOrder && (
              <>
                <DropdownMenuSeparator />
                <p className="text-muted-foreground px-2 py-1.5 text-xs">{t('notes.sortHint')}</p>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="px-3 pb-2.5">
        <InputGroup className="bg-background h-8">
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
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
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
                    'hover:bg-accent/60 cursor-pointer rounded-lg px-2.5 py-2 text-sm transition-colors',
                    selectedNoteId === hit.noteId && 'bg-accent shadow-2xs'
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
          <DndContext
            sensors={sensors}
            collisionDetection={collisions}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setDragging(null)}
          >
            <ul className="flex flex-col gap-0.5">
              {editing?.kind === 'new-folder' &&
                editing.parentId === null &&
                renderNewFolderInput(0)}
              {root.folders.map((folder) => renderFolder(folder, 0))}
              {renderNotes(root.notes, 0)}
              {folders.length === 0 && notes.length === 0 && editing === null && (
                <li className="text-muted-foreground px-2.5 py-4 text-center text-xs">
                  {t('notes.emptyDescription')}
                </li>
              )}
              {dragging && folders.length > 0 && <RootDropZone label={t('notes.dropToRoot')} />}
            </ul>
            <DragOverlay dropAnimation={null}>
              {dragging && (
                <div className="bg-background flex h-8 items-center gap-2 rounded-lg border px-2.5 text-sm shadow-md">
                  {dragging.kind === 'folder' ? (
                    <FolderIcon className="text-muted-foreground size-3.5 shrink-0" />
                  ) : (
                    <FileTextIcon className="text-muted-foreground size-3.5 shrink-0" />
                  )}
                  <span className="truncate">{dragging.label}</span>
                </div>
              )}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      <div className="bg-background/60 flex items-center justify-between gap-1 border-t px-2.5 py-2">
        <div className="flex items-center gap-0.5">
          <IconAction
            t={t}
            label={t('templates.newFromTemplate')}
            icon={<LayoutTemplateIcon />}
            onClick={onNewFromTemplate}
          />
          <IconAction t={t} label={t('notes.import')} icon={<UploadIcon />} onClick={onImport} />
        </div>
        <Button
          variant="ghost"
          size="xs"
          className="text-muted-foreground hover:text-foreground gap-1.5"
          aria-label={`${t('notes.trash')} (${deletedNotes.length})`}
          onClick={onOpenTrash}
        >
          <Trash2Icon className="size-3.5" />
          <span>{t('notes.trash')}</span>
          {deletedNotes.length > 0 && (
            <span className="bg-muted text-foreground rounded-full px-1.5 text-[10px] font-medium tabular-nums">
              {deletedNotes.length}
            </span>
          )}
        </Button>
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
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>{t('notes.deleteFolderDescription')}</AlertDialogDescription>
          </AlertDialogBody>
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

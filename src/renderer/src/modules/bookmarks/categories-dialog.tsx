import { useState } from 'react'
import { CheckIcon, PencilIcon, PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { Category } from '@shared/schemas/bookmarks'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput
} from '@/components/ui/input-group'
import { useT } from '@/i18n'
import { useBookmarksStore } from '@/stores/bookmarks-store'

interface CategoriesDialogProps {
  open: boolean
  onClose: () => void
}

export function CategoriesDialog({ open, onClose }: CategoriesDialogProps): React.JSX.Element {
  const t = useT()
  const categories = useBookmarksStore((state) => state.categories)
  const createCategory = useBookmarksStore((state) => state.createCategory)
  const renameCategory = useBookmarksStore((state) => state.renameCategory)
  const deleteCategory = useBookmarksStore((state) => state.deleteCategory)
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)

  const fail = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))

  const add = async (event: React.FormEvent) => {
    event.preventDefault()
    if (name.trim().length === 0) return
    try {
      await createCategory(name.trim())
      setName('')
    } catch (error) {
      fail(error)
    }
  }

  const commitRename = async () => {
    if (!editing) return
    const value = editing.name.trim()
    const current = categories.find((category) => category.id === editing.id)
    setEditing(null)
    if (!current || value.length === 0 || value === current.name) return
    await renameCategory(editing.id, value).catch(fail)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('bookmarks.manageCategories')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>{t('bookmarks.manageCategoriesDescription')}</DialogDescription>
          <form onSubmit={(event) => void add(event)}>
            <InputGroup>
              <InputGroupAddon>
                <PlusIcon />
              </InputGroupAddon>
              <InputGroupInput
                placeholder={t('bookmarks.newCategory')}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  type="submit"
                  variant="secondary"
                  disabled={name.trim().length === 0}
                >
                  {t('common.add')}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </form>
          <ul className="flex flex-col divide-y rounded-lg border">
            {categories.map((category) => (
              <CategoryRow
                key={category.id}
                category={category}
                editing={editing?.id === category.id ? editing.name : null}
                onChange={(value) => setEditing({ id: category.id, name: value })}
                onStart={() => setEditing({ id: category.id, name: category.name })}
                onCommit={() => void commitRename()}
                onCancel={() => setEditing(null)}
                onDelete={() =>
                  void deleteCategory(category.id)
                    .then(() => toast.success(t('bookmarks.categoryDeleted')))
                    .catch(fail)
                }
                labels={{
                  rename: t('common.rename'),
                  remove: t('common.delete'),
                  count: t('bookmarks.categoryCount', { count: category.bookmarkCount })
                }}
              />
            ))}
          </ul>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

function CategoryRow({
  category,
  editing,
  onChange,
  onStart,
  onCommit,
  onCancel,
  onDelete,
  labels
}: {
  category: Category
  editing: string | null
  onChange: (value: string) => void
  onStart: () => void
  onCommit: () => void
  onCancel: () => void
  onDelete: () => void
  labels: { rename: string; remove: string; count: string }
}) {
  return (
    <li className="flex items-center gap-2 px-3 py-1.5">
      {editing !== null ? (
        <>
          <Input
            autoFocus
            value={editing}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onCommit()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                onCancel()
              }
            }}
            className="h-7 flex-1 text-sm"
          />
          <Button variant="ghost" size="icon" className="size-7" onClick={onCommit} aria-label="OK">
            <CheckIcon className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onCancel}
            aria-label="Cancel"
          >
            <XIcon className="size-3.5" />
          </Button>
        </>
      ) : (
        <>
          <span className="flex-1 truncate text-sm">{category.name}</span>
          <span className="text-muted-foreground text-xs">{labels.count}</span>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onStart}
            aria-label={labels.rename}
          >
            <PencilIcon className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-destructive hover:text-destructive size-7"
            onClick={onDelete}
            aria-label={labels.remove}
          >
            <Trash2Icon className="size-3.5" />
          </Button>
        </>
      )}
    </li>
  )
}

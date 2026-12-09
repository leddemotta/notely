import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { KeyRoundIcon, KeySquareIcon, LockKeyholeIcon, PencilIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { Project } from '@shared/schemas/projects'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Kbd } from '@/components/ui/kbd'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { VoiceRecorder, type VoiceRecorderHandle } from '@/components/shared/voice-recorder'
import type { Translate } from '@/i18n'
import { appendTranscript } from '@/lib/audio'
import { extractCredential, redactSecret, type CredentialKind } from '@/lib/credential-extract'
import {
  ApiKeyDialog,
  PasswordDialog,
  type CredentialDraft
} from '@/modules/vault/credential-dialog'
import { useVaultStore } from '@/stores/vault-store'

/* ------------------------------------------------------------------ */
/* Edit                                                                */
/* ------------------------------------------------------------------ */

interface QuickNoteEditButtonProps {
  t: Translate
  content: string
  onSave: (content: string) => Promise<void>
}

/** Pencil button that edits a quick note in a larger dialog (Ctrl+Enter saves). */
export function QuickNoteEditButton({
  t,
  content,
  onSave
}: QuickNoteEditButtonProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-muted-foreground hover:text-foreground size-7"
              aria-label={t('quickNotes.edit')}
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            />
          }
        >
          <PencilIcon className="size-3.5" />
        </TooltipTrigger>
        <TooltipContent>{t('quickNotes.edit')}</TooltipContent>
      </Tooltip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          {open && (
            <QuickNoteEditForm
              t={t}
              content={content}
              onCancel={() => setOpen(false)}
              onSave={async (next) => {
                await onSave(next)
                setOpen(false)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

function QuickNoteEditForm({
  t,
  content,
  onCancel,
  onSave
}: {
  t: Translate
  content: string
  onCancel: () => void
  onSave: (content: string) => Promise<void>
}): React.JSX.Element {
  const [value, setValue] = useState(content)
  const [saving, setSaving] = useState(false)
  const valueRef = useRef(value)
  const voiceRef = useRef<VoiceRecorderHandle | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const element = textareaRef.current
    if (!element) return
    element.focus()
    element.setSelectionRange(element.value.length, element.value.length)
  }, [])

  const change = (next: string) => {
    valueRef.current = next
    setValue(next)
  }

  const submit = async () => {
    if (saving) return
    setSaving(true)
    try {
      if (voiceRef.current?.isActive()) await voiceRef.current.stop()
      await onSave(valueRef.current)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <DialogHeader>
        <DialogTitle>{t('quickNotes.editTitle')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('quickNotes.editDescription')}</DialogDescription>
        <div className="flex flex-col gap-2">
          <Textarea
            ref={textareaRef}
            aria-label={t('quickNotes.editTitle')}
            value={value}
            onChange={(event) => change(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault()
                void submit()
              }
            }}
            placeholder={t('quickNotes.itemPlaceholder')}
            className="max-h-[55vh] min-h-40 overflow-y-auto leading-relaxed"
          />
          <div className="text-muted-foreground flex items-center gap-2 text-xs">
            <VoiceRecorder
              compact
              recorderRef={voiceRef}
              onAppendTranscript={(text) => change(appendTranscript(valueRef.current, text))}
            />
            <span className="flex-1" />
            <Kbd>Ctrl</Kbd>
            <span>+</span>
            <Kbd>Enter</Kbd>
            <span>{t('quickNotes.editSaveHint')}</span>
          </div>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={saving}>
          {t('common.save')}
        </Button>
      </DialogFooter>
    </form>
  )
}

/* ------------------------------------------------------------------ */
/* Save to vault                                                       */
/* ------------------------------------------------------------------ */

interface VaultRequest {
  kind: CredentialKind
  draft: CredentialDraft
  /** The secret as it appears in the quick note (removed from it after saving). */
  noteSecret: string
}

interface SaveToVaultMenuProps {
  t: Translate
  content: string
  disabled: boolean
  projects: Project[]
  projectId: string | null
  /** Text selected in the quick note, used as the secret when there is one. */
  getSelection: () => string
  /** Writes new content to the quick note and saves it. */
  onReplaceContent: (content: string) => Promise<void>
}

/**
 * Sends an API key or password written in a quick note to the vault: the vault form opens with the
 * secret, login, website and name it finds in the note (or the selected text as the secret), and
 * after saving the secret is replaced in the note by a marker, with Undo in the toast.
 */
export function SaveToVaultMenu({
  t,
  content,
  disabled,
  projects,
  projectId,
  getSelection,
  onReplaceContent
}: SaveToVaultMenuProps): React.JSX.Element {
  const navigate = useNavigate()
  const initialized = useVaultStore((state) => state.status.initialized)
  const locked = useVaultStore((state) => state.locked)
  const requestUnlock = useVaultStore((state) => state.requestUnlock)
  const [request, setRequest] = useState<VaultRequest | null>(null)

  const unsubscribeRef = useRef<(() => void) | null>(null)
  useEffect(() => () => unsubscribeRef.current?.(), [])

  /** Continues once the vault is unlocked; gives up when the unlock dialog is cancelled. */
  const whenUnlocked = (next: VaultRequest) => {
    unsubscribeRef.current?.()
    const unsubscribe = useVaultStore.subscribe((state) => {
      if (!state.locked) setRequest(next)
      else if (state.unlockDialogOpen) return
      unsubscribe()
      unsubscribeRef.current = null
    })
    unsubscribeRef.current = unsubscribe
  }

  const choose = (kind: CredentialKind) => {
    const found = extractCredential(content, getSelection())
    const next: VaultRequest = {
      kind,
      noteSecret: found.secret,
      draft: {
        name: found.name,
        secret: found.secret,
        websiteUrl: found.websiteUrl,
        loginIdentifier: kind === 'password' ? found.loginIdentifier : undefined
      }
    }
    if (!initialized) {
      toast.info(t('quickNotes.vaultNotSetUp'), {
        action: { label: t('quickNotes.openVault'), onClick: () => navigate('/passwords') }
      })
      return
    }
    if (locked) {
      requestUnlock(t('nav.passwords'))
      whenUnlocked(next)
      return
    }
    setRequest(next)
  }

  const saved = (name: string) => {
    const current = request
    setRequest(null)
    if (!current) return
    const original = content
    const redacted = redactSecret(
      original,
      current.noteSecret,
      t('quickNotes.vaultMarker', { name: name || current.draft.name || '' })
    )
    if (redacted === original) {
      toast.success(t('quickNotes.savedToVault'))
      return
    }
    void onReplaceContent(redacted).then(() =>
      toast.success(t('quickNotes.savedToVault'), {
        description: t('quickNotes.secretRemoved'),
        duration: 10_000,
        action: {
          label: t('common.undo'),
          onClick: () => void onReplaceContent(original)
        }
      })
    )
  }

  const dialogProps = {
    open: true,
    entry: null,
    projects,
    defaultProjectId: projectId ?? undefined,
    onClose: () => setRequest(null),
    onSaved: saved
  }

  return (
    <>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger
            render={
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={disabled}
                    className="text-muted-foreground hover:text-foreground size-7"
                    aria-label={t('quickNotes.saveToVault')}
                  />
                }
              >
                <LockKeyholeIcon className="size-3.5" />
              </DropdownMenuTrigger>
            }
          />
          <TooltipContent>{t('quickNotes.saveToVaultHint')}</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t('quickNotes.saveToVault')}</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => choose('api_key')}>
              <KeySquareIcon />
              {t('quickNotes.saveAsApiKey')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => choose('password')}>
              <KeyRoundIcon />
              {t('quickNotes.saveAsPassword')}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {request?.kind === 'api_key' && <ApiKeyDialog {...dialogProps} initial={request.draft} />}
      {request?.kind === 'password' && <PasswordDialog {...dialogProps} initial={request.draft} />}
    </>
  )
}

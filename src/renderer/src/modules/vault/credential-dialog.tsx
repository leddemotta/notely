import { useState } from 'react'
import { TagPicker } from '@/components/shared/tags'
import { toast } from 'sonner'
import {
  CREDENTIAL_TYPES,
  ENVIRONMENTS,
  IDENTIFIER_TYPES,
  type ApiKeySummary,
  type CredentialType,
  type Environment,
  type IdentifierType,
  type PasswordSummary
} from '@shared/schemas/vault'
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
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { DatePicker } from '@/components/shared/date-picker'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { CREDENTIAL_TYPE_KEYS, ENVIRONMENT_KEYS, IDENTIFIER_TYPE_KEYS } from '@/lib/vault-labels'
import { SecretInput, SelectField } from './credential-form-fields'
import { PasswordGeneratorDialog } from './password-generator-dialog'

const NONE = 'none'

type Props<E> = {
  open: boolean
  entry: E | null
  projects: Project[]
  /** Project preselected for a new entry (e.g. when adding from a project's page). */
  defaultProjectId?: string
  /** Values prefilled in a new entry (e.g. taken from a quick note). */
  initial?: CredentialDraft
  onClose: () => void
  /** Called after a successful save with the name the entry was saved under. */
  onSaved: (name: string) => void
}

/** Prefill for a new vault entry. */
export interface CredentialDraft {
  name?: string
  secret?: string
  loginIdentifier?: string
  websiteUrl?: string
}

const fail = (fallback: string) => (error: unknown) =>
  toast.error(error instanceof Error ? error.message : fallback)

export function ApiKeyDialog(props: Props<ApiKeySummary>): React.JSX.Element {
  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="sm:max-w-lg">
        {props.open && <ApiKeyForm key={props.entry?.id ?? 'new'} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function ApiKeyForm({
  entry,
  projects,
  defaultProjectId,
  initial,
  onClose,
  onSaved
}: Props<ApiKeySummary>) {
  const t = useT()
  const [name, setName] = useState(entry?.name ?? initial?.name ?? '')
  const [secret, setSecret] = useState(entry ? '' : (initial?.secret ?? ''))
  const [credentialType, setCredentialType] = useState<CredentialType>(
    entry?.credentialType ?? 'api_key'
  )
  const [environment, setEnvironment] = useState<Environment>(entry?.environment ?? 'development')
  const [websiteUrl, setWebsiteUrl] = useState(entry?.websiteUrl ?? initial?.websiteUrl ?? '')
  const [category, setCategory] = useState(entry?.category ?? '')
  const [projectId, setProjectId] = useState(
    entry ? (entry.projectId ?? NONE) : (defaultProjectId ?? NONE)
  )
  const [expirationDate, setExpirationDate] = useState(entry?.expirationDate ?? '')
  const [description, setDescription] = useState(entry?.description ?? '')
  const [tagIds, setTagIds] = useState<string[]>(entry?.tagIds ?? [])
  const [saving, setSaving] = useState(false)
  const editing = entry !== null
  const multiline = ['private_key', 'ssh_key', 'certificate'].includes(credentialType)
  const canSave = name.trim().length > 0 && (editing || secret.length > 0) && !saving

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSave) return
    setSaving(true)
    const record = {
      kind: 'api_key' as const,
      name,
      credentialType,
      environment,
      websiteUrl: websiteUrl || null,
      category,
      projectId: projectId === NONE ? null : projectId,
      expirationDate: expirationDate || null,
      description: description || null,
      tagIds
    }
    try {
      if (entry) {
        await notely.vault.update({
          id: entry.id,
          record: { ...record, ...(secret ? { secret } : {}) }
        })
      } else {
        await notely.vault.create({ ...record, secret })
      }
      setSecret('')
      toast.success(editing ? t('vault.entryUpdated') : t('vault.entryCreated'))
      onSaved(name.trim())
      onClose()
    } catch (error) {
      fail(t('settings.saveFailed'))(error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{editing ? t('apiKeys.editTitle') : t('apiKeys.add')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('vault.formDescription')}</DialogDescription>
        <div className="grid max-h-[60vh] gap-4 overflow-y-auto pr-1">
          <Field>
            <FieldLabel htmlFor="api-name">{t('vault.name')}</FieldLabel>
            <Input id="api-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <SecretInput
            id="api-secret"
            label={t('apiKeys.colSecret')}
            value={secret}
            onChange={setSecret}
            editing={editing}
            multiline={multiline}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              id="api-type"
              label={t('apiKeys.colType')}
              value={credentialType}
              onChange={(value) => setCredentialType(value as CredentialType)}
              items={CREDENTIAL_TYPES.map((value) => ({
                value,
                label: t(CREDENTIAL_TYPE_KEYS[value])
              }))}
            />
            <SelectField
              id="api-environment"
              label={t('apiKeys.colEnvironment')}
              value={environment}
              onChange={(value) => setEnvironment(value as Environment)}
              items={ENVIRONMENTS.map((value) => ({ value, label: t(ENVIRONMENT_KEYS[value]) }))}
            />
          </div>
          <Field>
            <FieldLabel htmlFor="api-url">{t('vault.website')}</FieldLabel>
            <Input
              id="api-url"
              placeholder="https://"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="api-category">{t('vault.category')}</FieldLabel>
              <Input
                id="api-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="api-expiration">{t('apiKeys.colExpires')}</FieldLabel>
              <DatePicker
                id="api-expiration"
                value={expirationDate}
                onChange={setExpirationDate}
                clearable
                placeholder={t('datePicker.noDate')}
              />
            </Field>
          </div>
          <SelectField
            id="api-project"
            label={t('apiKeys.colProject')}
            value={projectId}
            onChange={setProjectId}
            items={[
              { value: NONE, label: t('bookmarks.noProject') },
              ...projects.map((project) => ({ value: project.id, label: project.name }))
            ]}
          />
          <Field>
            <FieldLabel>{t('tags.title')}</FieldLabel>
            <TagPicker value={tagIds} onChange={setTagIds} />
          </Field>
          <Field>
            <FieldLabel htmlFor="api-description">{t('vault.description')}</FieldLabel>
            <Textarea
              id="api-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={!canSave}>
          {saving && <Spinner />}
          {editing ? t('common.save') : t('common.add')}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function PasswordDialog(props: Props<PasswordSummary>): React.JSX.Element {
  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="sm:max-w-lg">
        {props.open && <PasswordForm key={props.entry?.id ?? 'new'} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function PasswordForm({
  entry,
  projects,
  defaultProjectId,
  initial,
  onClose,
  onSaved
}: Props<PasswordSummary>) {
  const t = useT()
  const [name, setName] = useState(entry?.name ?? initial?.name ?? '')
  const [loginIdentifier, setLoginIdentifier] = useState(
    entry?.loginIdentifier ?? initial?.loginIdentifier ?? ''
  )
  const [identifierType, setIdentifierType] = useState<IdentifierType>(
    entry?.identifierType ??
      (initial?.loginIdentifier && !initial.loginIdentifier.includes('@') ? 'username' : 'email')
  )
  const [secret, setSecret] = useState(entry ? '' : (initial?.secret ?? ''))
  const [websiteUrl, setWebsiteUrl] = useState(entry?.websiteUrl ?? initial?.websiteUrl ?? '')
  const [category, setCategory] = useState(entry?.category ?? '')
  const [projectId, setProjectId] = useState(
    entry ? (entry.projectId ?? NONE) : (defaultProjectId ?? NONE)
  )
  const [notes, setNotes] = useState(entry?.notes ?? '')
  const [tagIds, setTagIds] = useState<string[]>(entry?.tagIds ?? [])
  const [generatorOpen, setGeneratorOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const editing = entry !== null
  const canSave = name.trim().length > 0 && (editing || secret.length > 0) && !saving

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSave) return
    setSaving(true)
    const record = {
      kind: 'password' as const,
      name,
      loginIdentifier,
      identifierType,
      websiteUrl: websiteUrl || null,
      category,
      projectId: projectId === NONE ? null : projectId,
      notes: notes || null,
      tagIds
    }
    try {
      if (entry) {
        await notely.vault.update({
          id: entry.id,
          record: { ...record, ...(secret ? { secret } : {}) }
        })
      } else {
        await notely.vault.create({ ...record, secret })
      }
      setSecret('')
      toast.success(editing ? t('vault.entryUpdated') : t('vault.entryCreated'))
      onSaved(name.trim())
      onClose()
    } catch (error) {
      fail(t('settings.saveFailed'))(error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{editing ? t('passwords.editTitle') : t('passwords.add')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('vault.formDescription')}</DialogDescription>
        <div className="grid max-h-[60vh] gap-4 overflow-y-auto pr-1">
          <Field>
            <FieldLabel htmlFor="pw-name">{t('vault.name')}</FieldLabel>
            <Input id="pw-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
            <Field>
              <FieldLabel htmlFor="pw-login">{t('passwords.colLogin')}</FieldLabel>
              <Input
                id="pw-login"
                autoComplete="off"
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
              />
            </Field>
            <SelectField
              id="pw-identifier-type"
              label={t('passwords.identifierType')}
              value={identifierType}
              onChange={(value) => setIdentifierType(value as IdentifierType)}
              items={IDENTIFIER_TYPES.map((value) => ({
                value,
                label: t(IDENTIFIER_TYPE_KEYS[value])
              }))}
            />
          </div>
          <SecretInput
            id="pw-secret"
            label={t('passwords.colPassword')}
            value={secret}
            onChange={setSecret}
            editing={editing}
            onGenerate={() => setGeneratorOpen(true)}
          />
          <Field>
            <FieldLabel htmlFor="pw-url">{t('vault.website')}</FieldLabel>
            <Input
              id="pw-url"
              placeholder="https://"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="pw-category">{t('vault.category')}</FieldLabel>
              <Input
                id="pw-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </Field>
            <SelectField
              id="pw-project"
              label={t('passwords.colProject')}
              value={projectId}
              onChange={setProjectId}
              items={[
                { value: NONE, label: t('bookmarks.noProject') },
                ...projects.map((project) => ({ value: project.id, label: project.name }))
              ]}
            />
          </div>
          <Field>
            <FieldLabel>{t('tags.title')}</FieldLabel>
            <TagPicker value={tagIds} onChange={setTagIds} />
          </Field>
          <Field>
            <FieldLabel htmlFor="pw-notes">{t('vault.notes')}</FieldLabel>
            <Textarea
              id="pw-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={!canSave}>
          {saving && <Spinner />}
          {editing ? t('common.save') : t('common.add')}
        </Button>
      </DialogFooter>
      <PasswordGeneratorDialog
        open={generatorOpen}
        onOpenChange={setGeneratorOpen}
        onUse={setSecret}
      />
    </form>
  )
}

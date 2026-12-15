import { useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ImageIcon, PipetteIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import type { Project, ProjectStatus } from '@shared/schemas/projects'
import { normalizeWebUrl } from '@shared/utils/url'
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useT, type Translate } from '@/i18n'
import {
  buildProjectSchema,
  isHexColor,
  PROJECT_COLORS,
  type ProjectFormValues
} from '@/lib/project-form'
import { readableTextColor } from '@/lib/color'
import { STATUS_KEYS } from '@/lib/project-status'
import { cn } from '@/lib/utils'
import { useProjectsStore } from '@/stores/projects-store'
import { TagPicker } from '@/components/shared/tags'

export function ProjectFormFields({
  form,
  t,
  idPrefix,
  showStatus,
  locked = false
}: {
  form: ReturnType<typeof useForm<ProjectFormValues>>
  t: Translate
  idPrefix: string
  showStatus: boolean
  /** Built-in General project: name and status are read-only. */
  locked?: boolean
}) {
  const color = useWatch({ control: form.control, name: 'color' })
  const status = useWatch({ control: form.control, name: 'status' })
  const { errors } = form.formState
  const isCustom = isHexColor(color) && !PROJECT_COLORS.includes(color.toLowerCase())
  const statusItems = (Object.keys(STATUS_KEYS) as ProjectStatus[]).map((value) => ({
    value,
    label: t(STATUS_KEYS[value])
  }))
  return (
    <FieldGroup className="py-4">
      <Field>
        <FieldLabel htmlFor={`${idPrefix}-name`}>{t('project.name')}</FieldLabel>
        <Input
          id={`${idPrefix}-name`}
          autoFocus={!locked}
          readOnly={locked}
          {...form.register('name')}
          aria-invalid={!!errors.name}
        />
        {locked ? (
          <FieldDescription>{t('projects.builtInHint')}</FieldDescription>
        ) : (
          <FieldError errors={[errors.name]} />
        )}
      </Field>
      <Field>
        <FieldLabel htmlFor={`${idPrefix}-description`}>{t('project.description')}</FieldLabel>
        <Textarea id={`${idPrefix}-description`} rows={2} {...form.register('description')} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-website`}>{t('project.website')}</FieldLabel>
          <Input
            id={`${idPrefix}-website`}
            placeholder="example.com"
            {...form.register('websiteUrl')}
            aria-invalid={!!errors.websiteUrl}
          />
          <FieldError errors={[errors.websiteUrl]} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-repository`}>{t('project.repository')}</FieldLabel>
          <Input
            id={`${idPrefix}-repository`}
            placeholder="github.com/org/repo"
            {...form.register('repositoryUrl')}
            aria-invalid={!!errors.repositoryUrl}
          />
          <FieldError errors={[errors.repositoryUrl]} />
        </Field>
      </div>
      <div className={cn('grid gap-4', showStatus && 'grid-cols-2')}>
        <Field>
          <FieldLabel>{t('project.color')}</FieldLabel>
          <div className="flex flex-wrap items-center gap-2">
            {PROJECT_COLORS.map((option) => (
              <button
                key={option}
                type="button"
                aria-label={option}
                aria-pressed={color.toLowerCase() === option}
                onClick={() =>
                  form.setValue('color', option, { shouldDirty: true, shouldValidate: true })
                }
                className={cn(
                  'focus-visible:ring-ring size-6 rounded-full border-2 border-transparent transition-shadow outline-none focus-visible:ring-2',
                  color.toLowerCase() === option && 'border-foreground'
                )}
                style={{ backgroundColor: option }}
              />
            ))}
            {/* Custom colour: the native picker sits invisibly over the swatch. */}
            <span
              title={t('project.customColor')}
              className={cn(
                'has-[:focus-visible]:ring-ring relative flex size-6 items-center justify-center rounded-full border-2 border-transparent has-[:focus-visible]:ring-2',
                isCustom ? 'border-foreground' : 'border-muted-foreground/60 border-dashed'
              )}
              style={
                isCustom ? { backgroundColor: color, color: readableTextColor(color) } : undefined
              }
            >
              <PipetteIcon className="size-3" aria-hidden />
              <input
                type="color"
                aria-label={t('project.customColor')}
                value={isHexColor(color) ? color.toLowerCase() : '#000000'}
                onChange={(event) =>
                  form.setValue('color', event.target.value, {
                    shouldDirty: true,
                    shouldValidate: true
                  })
                }
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </span>
            <Input
              aria-label={t('project.colorHex')}
              value={color}
              maxLength={7}
              spellCheck={false}
              onChange={(event) =>
                form.setValue('color', event.target.value.trim(), {
                  shouldDirty: true,
                  shouldValidate: true
                })
              }
              aria-invalid={!!errors.color}
              className="h-7 w-24 font-mono text-xs"
            />
          </div>
          <FieldError errors={[errors.color]} />
          <FieldDescription>{t('project.colorHint')}</FieldDescription>
        </Field>
        {showStatus && (
          <Field>
            <FieldLabel>{t('project.status')}</FieldLabel>
            <Select
              items={statusItems}
              value={status}
              disabled={locked}
              onValueChange={(value) =>
                form.setValue('status', value as ProjectStatus, { shouldDirty: true })
              }
            >
              <SelectTrigger className="w-full" aria-label={t('project.status')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statusItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
      </div>
    </FieldGroup>
  )
}

interface ProjectEditDialogProps {
  project: Project | null
  onClose: () => void
}

export function ProjectEditDialog({ project, onClose }: ProjectEditDialogProps) {
  const t = useT()
  return (
    <Dialog open={project !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {project && <ProjectEditForm key={project.id} project={project} onClose={onClose} t={t} />}
      </DialogContent>
    </Dialog>
  )
}

function ProjectEditForm({
  project,
  onClose,
  t
}: {
  project: Project
  onClose: () => void
  t: Translate
}) {
  const { update, pickLogo, removeLogo, setTags } = useProjectsStore()
  const schema = useMemo(() => buildProjectSchema(t), [t])
  const [logoUrl, setLogoUrl] = useState<string | null>(project.logoUrl)
  const [tagIds, setTagIds] = useState<string[]>(project.tagIds)
  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: project.name,
      description: project.description ?? '',
      color: project.color ?? PROJECT_COLORS[0],
      websiteUrl: project.websiteUrl ?? '',
      repositoryUrl: project.repositoryUrl ?? '',
      status: project.status
    }
  })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await update({
        id: project.id,
        patch: {
          // The built-in General project keeps its name and status.
          ...(project.isSystem ? {} : { name: values.name, status: values.status }),
          description: values.description || null,
          color: values.color,
          websiteUrl: normalizeWebUrl(values.websiteUrl),
          repositoryUrl: normalizeWebUrl(values.repositoryUrl)
        }
      })
      if (tagIds.join() !== project.tagIds.join()) await setTags(project.id, tagIds)
      toast.success(t('project.saved'))
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))
    }
  })

  return (
    <form onSubmit={onSubmit}>
      <DialogHeader>
        <DialogTitle>{t('project.edit')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('project.newDescription')}</DialogDescription>
        <div className="mt-4 flex items-center gap-3">
          <div className="bg-muted flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border">
            {logoUrl ? (
              <img src={logoUrl} alt="" className="size-full object-cover" />
            ) : (
              <ImageIcon className="text-muted-foreground size-5" />
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{t('project.logo')}</span>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  void pickLogo(project.id).then(
                    (updated) => updated && setLogoUrl(updated.logoUrl)
                  )
                }
              >
                {t('project.pickLogo')}
              </Button>
              {logoUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void removeLogo(project.id).then(() => setLogoUrl(null))}
                >
                  <Trash2Icon />
                  {t('project.removeLogo')}
                </Button>
              )}
            </div>
          </div>
        </div>
        <ProjectFormFields
          form={form}
          t={t}
          idPrefix="edit-project"
          showStatus
          locked={project.isSystem}
        />
        <Field className="pb-4">
          <FieldLabel>{t('tags.title')}</FieldLabel>
          <TagPicker value={tagIds} onChange={setTagIds} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit">{t('project.save')}</Button>
      </DialogFooter>
    </form>
  )
}

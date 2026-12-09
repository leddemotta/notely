import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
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
import { useT } from '@/i18n'
import { ProjectFormFields } from '@/modules/projects/project-edit-dialog'
import { buildProjectSchema, PROJECT_COLORS, type ProjectFormValues } from '@/lib/project-form'
import { useProjectsStore } from '@/stores/projects-store'
import { useUiStore } from '@/stores/ui-store'

export function NewProjectDialog(): React.JSX.Element {
  const t = useT()
  const open = useUiStore((state) => state.newProjectOpen)
  const setOpen = useUiStore((state) => state.setNewProjectOpen)
  const createProject = useProjectsStore((state) => state.create)
  const navigate = useNavigate()
  const schema = useMemo(() => buildProjectSchema(t), [t])

  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      description: '',
      color: PROJECT_COLORS[0],
      websiteUrl: '',
      repositoryUrl: '',
      status: 'active'
    }
  })

  useEffect(() => {
    if (!open) form.reset()
  }, [open, form])

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const project = await createProject({
        name: values.name,
        description: values.description || null,
        color: values.color,
        websiteUrl: normalizeWebUrl(values.websiteUrl),
        repositoryUrl: normalizeWebUrl(values.repositoryUrl),
        status: 'active'
      })
      setOpen(false)
      toast.success(t('project.created', { name: project.name }))
      navigate(`/projects/${project.id}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))
    }
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>{t('project.newTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <DialogDescription>{t('project.newDescription')}</DialogDescription>
            <ProjectFormFields form={form} t={t} idPrefix="new-project" showStatus={false} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('project.create')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

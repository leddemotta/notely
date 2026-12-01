import { z } from 'zod'
import { normalizeWebUrl } from '@shared/utils/url'
import type { Translate } from '@/i18n'

export const PROJECT_COLORS = [
  '#0ea5e9',
  '#8b5cf6',
  '#f59e0b',
  '#10b981',
  '#ef4444',
  '#ec4899',
  '#64748b'
]

export function isHexColor(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value)
}

export function buildProjectSchema(t: Translate) {
  const optionalUrl = z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value.length === 0 || normalizeWebUrl(value) !== null, {
      message: t('project.invalidUrl')
    })
  return z.object({
    name: z.string().trim().min(1, t('project.nameRequired')).max(120, t('project.nameTooLong')),
    description: z.string().trim().max(2000),
    color: z
      .string()
      .trim()
      .refine(isHexColor, { message: t('project.invalidColor') })
      .transform((value) => value.toLowerCase()),
    websiteUrl: optionalUrl,
    repositoryUrl: optionalUrl,
    status: z.enum(['active', 'paused', 'completed', 'archived'])
  })
}

export type ProjectFormValues = z.infer<ReturnType<typeof buildProjectSchema>>

/**
 * The built-in "General" project: a home for notes that do not belong to a project. The
 * application creates it on startup when it is missing; it cannot be deleted, renamed or archived.
 * The id is a fixed, valid UUID so the project directory and every reference stay stable.
 */
export const GENERAL_PROJECT_ID = '00000000-0000-4000-8000-000000000001'

/** Localised names of the General project, used when it is first created. */
export const GENERAL_PROJECT_NAMES = {
  en: 'General',
  'pt-BR': 'Geral'
} as const

export function isGeneralProject(id: string): boolean {
  return id === GENERAL_PROJECT_ID
}

import { z } from 'zod'
import { idSchema } from './projects'

export const CREDENTIAL_TYPES = [
  'api_key',
  'access_token',
  'secret_key',
  'private_key',
  'ssh_key',
  'webhook_secret',
  'database_connection_string',
  'certificate',
  'other'
] as const
export type CredentialType = (typeof CREDENTIAL_TYPES)[number]

export const ENVIRONMENTS = ['production', 'staging', 'development', 'testing', 'other'] as const
export type Environment = (typeof ENVIRONMENTS)[number]

export const IDENTIFIER_TYPES = ['email', 'username', 'cpf', 'cnpj', 'phone', 'other'] as const
export type IdentifierType = (typeof IDENTIFIER_TYPES)[number]

export const MASTER_PASSWORD_MIN_LENGTH = 8

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const text = (max: number) => z.string().trim().max(max)
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null))

export const masterPasswordSchema = z.string().min(MASTER_PASSWORD_MIN_LENGTH).max(1024)
export const pinSchema = z.string().regex(/^\d{4,12}$/)

// ---- Records (what is encrypted) ----

/** Non-secret part of an API key record (still encrypted at rest, decrypted to list). */
export const apiKeyMetaSchema = z.object({
  name: text(200).min(1),
  websiteUrl: optionalText(2048),
  credentialType: z.enum(CREDENTIAL_TYPES),
  environment: z.enum(ENVIRONMENTS),
  category: text(80).default(''),
  description: optionalText(2000),
  expirationDate: isoDay.nullable().default(null),
  /** Shared tags (ids of `tags:list`), kept inside the encrypted record. */
  tagIds: z.array(idSchema).max(20).default([])
})

export const passwordMetaSchema = z.object({
  name: text(200).min(1),
  websiteUrl: optionalText(2048),
  loginIdentifier: text(500).default(''),
  identifierType: z.enum(IDENTIFIER_TYPES),
  category: text(80).default(''),
  notes: optionalText(5000),
  /** Shared tags (ids of `tags:list`), kept inside the encrypted record. */
  tagIds: z.array(idSchema).max(20).default([])
})

const secretValue = z.string().min(1).max(20_000)

export const createVaultEntryInputSchema = z.discriminatedUnion('kind', [
  apiKeyMetaSchema.extend({
    kind: z.literal('api_key'),
    projectId: idSchema.nullable().default(null),
    secret: secretValue
  }),
  passwordMetaSchema.extend({
    kind: z.literal('password'),
    projectId: idSchema.nullable().default(null),
    secret: secretValue
  })
])
export type CreateVaultEntryInput = z.input<typeof createVaultEntryInputSchema>

/** Same as create, but the secret is optional: omitted keeps the stored value. */
export const updateVaultEntryInputSchema = z.object({
  id: idSchema,
  record: z.discriminatedUnion('kind', [
    apiKeyMetaSchema.extend({
      kind: z.literal('api_key'),
      projectId: idSchema.nullable().default(null),
      secret: secretValue.optional()
    }),
    passwordMetaSchema.extend({
      kind: z.literal('password'),
      projectId: idSchema.nullable().default(null),
      secret: secretValue.optional()
    })
  ])
})
export type UpdateVaultEntryInput = z.input<typeof updateVaultEntryInputSchema>

// ---- Summaries (what the renderer receives when listing; never the secret) ----

const summaryBase = {
  id: idSchema,
  projectId: idSchema.nullable(),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
}

export const apiKeySummarySchema = apiKeyMetaSchema.extend({
  ...summaryBase,
  kind: z.literal('api_key')
})
export type ApiKeySummary = z.infer<typeof apiKeySummarySchema>

export const passwordSummarySchema = passwordMetaSchema.extend({
  ...summaryBase,
  kind: z.literal('password')
})
export type PasswordSummary = z.infer<typeof passwordSummarySchema>

export const vaultEntrySummarySchema = z.discriminatedUnion('kind', [
  apiKeySummarySchema,
  passwordSummarySchema
])
export type VaultEntrySummary = z.infer<typeof vaultEntrySummarySchema>

// ---- Index (what can be listed while the vault is locked) ----

/**
 * The non-sensitive part of each entry, kept in `vault/index.enc` under device-bound encryption
 * (Windows DPAPI) so the lists can be shown before the master password is typed. Login
 * identifiers, notes, descriptions and secrets are never part of it.
 */
export const apiKeyIndexEntrySchema = z.object({
  ...summaryBase,
  kind: z.literal('api_key'),
  name: z.string(),
  websiteUrl: z.string().nullable(),
  category: z.string(),
  credentialType: z.enum(CREDENTIAL_TYPES),
  environment: z.enum(ENVIRONMENTS),
  expirationDate: isoDay.nullable(),
  tagIds: z.array(z.string()).default([])
})
export type ApiKeyIndexEntry = z.infer<typeof apiKeyIndexEntrySchema>

export const passwordIndexEntrySchema = z.object({
  ...summaryBase,
  kind: z.literal('password'),
  name: z.string(),
  websiteUrl: z.string().nullable(),
  category: z.string(),
  tagIds: z.array(z.string()).default([])
})
export type PasswordIndexEntry = z.infer<typeof passwordIndexEntrySchema>

export const vaultIndexEntrySchema = z.discriminatedUnion('kind', [
  apiKeyIndexEntrySchema,
  passwordIndexEntrySchema
])
export type VaultIndexEntry = z.infer<typeof vaultIndexEntrySchema>

export const vaultIndexSchema = z.object({
  /** False when device-bound encryption is unavailable or the index was never written. */
  available: z.boolean(),
  entries: z.array(vaultIndexEntrySchema)
})
export type VaultIndex = z.infer<typeof vaultIndexSchema>

/** Builds the index entry of a summary (drops everything that could hint at the secret). */
export function toIndexEntry(summary: VaultEntrySummary): VaultIndexEntry {
  const base = {
    id: summary.id,
    projectId: summary.projectId,
    createdAt: summary.createdAt,
    updatedAt: summary.updatedAt,
    name: summary.name,
    websiteUrl: summary.websiteUrl,
    category: summary.category,
    tagIds: summary.tagIds
  }
  if (summary.kind === 'api_key') {
    return {
      ...base,
      kind: 'api_key',
      credentialType: summary.credentialType,
      environment: summary.environment,
      expirationDate: summary.expirationDate
    }
  }
  return { ...base, kind: 'password' }
}

/**
 * Turns an index entry back into the summary shape with the hidden fields blank, so the vault
 * pages can render the same rows while locked (they mask the blank fields).
 */
export function indexEntryToSummary(entry: VaultIndexEntry): VaultEntrySummary {
  if (entry.kind === 'api_key') return { ...entry, description: null }
  return { ...entry, loginIdentifier: '', identifierType: 'other', notes: null }
}

// ---- Status ----

export const VAULT_LOCK_REASONS = [
  'manual',
  'timeout',
  'system-lock',
  'suspend',
  'minimize',
  'startup',
  'unlock',
  'setup',
  'import',
  'recovery',
  'reset'
] as const

export const vaultStatusSchema = z.object({
  initialized: z.boolean(),
  locked: z.boolean(),
  /** A PIN is configured on this device. */
  pinEnabled: z.boolean(),
  /** Device-bound protection (Windows DPAPI via safeStorage) is available, so a PIN can be set. */
  pinAvailable: z.boolean(),
  /** Milliseconds to wait before the next unlock attempt is accepted (0 when allowed). */
  retryAfterMs: z.number().int().nonnegative(),
  /** A recovery key can unlock the vault and set a new master password. */
  recoveryKeyEnabled: z.boolean()
})
export type VaultStatus = z.infer<typeof vaultStatusSchema>

export const vaultStateEventSchema = vaultStatusSchema.extend({
  reason: z.enum(VAULT_LOCK_REASONS)
})
export type VaultStateEvent = z.infer<typeof vaultStateEventSchema>

export const VAULT_ATTEMPT_ERRORS = [
  'INVALID_PASSWORD',
  'INVALID_PIN',
  'PIN_DISABLED',
  'PIN_UNAVAILABLE',
  'THROTTLED',
  'INVALID_RECOVERY_KEY'
] as const
export type VaultAttemptError = (typeof VAULT_ATTEMPT_ERRORS)[number]

/** Unlock-style calls report expected failures as data so the UI can translate them. */
export const vaultAttemptResultSchema = z.object({
  status: vaultStatusSchema,
  error: z.enum(VAULT_ATTEMPT_ERRORS).nullable()
})
export type VaultAttemptResult = z.infer<typeof vaultAttemptResultSchema>

export const clipboardResultSchema = z.object({ clearsInSeconds: z.number().int().positive() })

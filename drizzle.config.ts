import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/main/database/schemas/index.ts',
  out: './src/main/database/migrations',
  strict: true,
  verbose: true
})

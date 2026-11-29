import { appendFileSync, mkdirSync, statSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { LOG_FILE_NAME } from '@shared/constants/storage'

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

const MAX_LOG_SIZE_BYTES = 2 * 1024 * 1024

/**
 * Minimal file logger for the main process.
 * Never log secrets, credential metadata or file contents through this logger (see docs/SECURITY.md).
 */
export class Logger {
  private filePath: string | null = null

  attachToDirectory(directory: string): void {
    mkdirSync(directory, { recursive: true })
    this.filePath = join(directory, LOG_FILE_NAME)
    this.rotateIfNeeded()
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    this.write('debug', message, meta)
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.write('info', message, meta)
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.write('warn', message, meta)
  }

  error(message: string, error?: unknown, meta?: Record<string, unknown>): void {
    const details =
      error instanceof Error
        ? { name: error.name, message: error.message, stack: error.stack }
        : error !== undefined
          ? { error: String(error) }
          : undefined
    this.write('error', message, { ...meta, ...details })
  }

  private write(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
    const line = `${new Date().toISOString()} [${level.toUpperCase()}] ${message}${
      meta && Object.keys(meta).length > 0 ? ` ${safeStringify(meta)}` : ''
    }`
    if (level === 'error') console.error(line)
    else if (level === 'warn') console.warn(line)
    else console.log(line)
    if (this.filePath) {
      try {
        appendFileSync(this.filePath, `${line}\n`, 'utf8')
      } catch {
        // Logging must never crash the application.
      }
    }
  }

  private rotateIfNeeded(): void {
    if (!this.filePath) return
    try {
      const { size } = statSync(this.filePath)
      if (size > MAX_LOG_SIZE_BYTES) renameSync(this.filePath, `${this.filePath}.1`)
    } catch {
      // File does not exist yet.
    }
  }
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value)
  } catch {
    return '[unserializable]'
  }
}

export const logger = new Logger()

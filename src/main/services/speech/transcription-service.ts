import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import {
  SPEECH_MODEL_ID,
  SPEECH_SAMPLE_RATE,
  type SpeechModelProgress,
  type SpeechModelStatus,
  type TranscriptionErrorCode,
  type TranscriptionLanguage,
  type TranscriptionResult
} from '@shared/schemas/speech'
import { readJsonFile, writeJsonFileAtomic } from '@main/utils/atomic-file'
import { logger } from '@main/utils/logger'

export class TranscriptionError extends Error {
  constructor(
    readonly code: TranscriptionErrorCode,
    message: string
  ) {
    super(message)
    this.name = 'TranscriptionError'
  }
}

/** Progress events as transformers.js emits them (only the fields the service reads). */
export interface PipelineProgressInfo {
  status: string
  file?: string
  progress?: number
  loaded?: number
  total?: number
}

/** A type alias (not an interface) so it is assignable to the library's indexed config type. */
export type TranscriberOptions = {
  /** Whisper language name ("portuguese"); undefined lets the model detect it. */
  language: string | undefined
  task: 'transcribe'
  chunk_length_s: number
  stride_length_s: number
  return_timestamps: false
}

export type Transcriber = (
  audio: Float32Array,
  options: TranscriberOptions
) => Promise<{ text: string }>

export interface PipelineLoaderOptions {
  modelId: string
  cacheDir: string
  onProgress: (info: PipelineProgressInfo) => void
}

/** Loads the speech-recognition pipeline; injectable so tests never touch the real model. */
export type PipelineLoader = (options: PipelineLoaderOptions) => Promise<Transcriber>

export interface TranscriptionServiceOptions {
  /** Where the model files are cached (inside the user-data folder, outside backups). */
  cacheDir: string
  modelId?: string
  loadPipeline?: PipelineLoader
  onProgress?: (progress: SpeechModelProgress) => void
}

/** Written next to the cached files once the model loaded successfully. */
export const SPEECH_READY_FILE = 'ready.json'

/** Below this level the recording is treated as silence instead of being sent to the model. */
const SILENCE_RMS = 0.003
const SILENCE_PEAK = 0.02

/** Whisper is trained on 30 s windows; longer recordings are chunked with an overlap. */
const CHUNK_SECONDS = 30
const STRIDE_SECONDS = 5

/**
 * Loads `@huggingface/transformers` on first use (it is heavy and most sessions never record) and
 * builds a Whisper pipeline on the CPU. The quantized decoder is tried first; a model without that
 * variant falls back to full precision.
 */
const defaultLoader: PipelineLoader = async ({ modelId, cacheDir, onProgress }) => {
  const { env, pipeline } = await import('@huggingface/transformers')
  env.cacheDir = cacheDir
  env.useFSCache = true
  // No "local models" folder: files come from the cache, then (first time only) from the Hub.
  env.allowLocalModels = false
  env.allowRemoteModels = true
  const load = (dtype: 'fp32' | { encoder_model: 'fp32'; decoder_model_merged: 'q8' }) =>
    pipeline('automatic-speech-recognition', modelId, {
      dtype,
      device: 'cpu',
      progress_callback: onProgress
    })
  let asr: Awaited<ReturnType<typeof load>>
  try {
    asr = await load({ encoder_model: 'fp32', decoder_model_merged: 'q8' })
  } catch (error) {
    logger.warn('Quantized speech model unavailable, loading full precision', {
      error: error instanceof Error ? error.message : String(error)
    })
    asr = await load('fp32')
  }
  return async (audio, options) => {
    const output = await asr(audio, options)
    if (Array.isArray(output)) return { text: output.map((item) => item.text).join(' ') }
    return { text: output.text }
  }
}

/**
 * Offline speech-to-text in the main process. The pipeline is a singleton kept in memory after
 * the first transcription; transcriptions run one at a time. Audio is never written to disk.
 */
export class TranscriptionService {
  private readonly modelId: string
  private readonly loadPipeline: PipelineLoader
  private pipeline: Promise<Transcriber> | null = null
  private loaded = false
  private downloaded: boolean | null = null
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly options: TranscriptionServiceOptions) {
    this.modelId = options.modelId ?? SPEECH_MODEL_ID
    this.loadPipeline = options.loadPipeline ?? defaultLoader
  }

  async status(): Promise<SpeechModelStatus> {
    return { modelId: this.modelId, downloaded: await this.isDownloaded(), loaded: this.loaded }
  }

  async transcribe(
    audio: Float32Array,
    language: TranscriptionLanguage
  ): Promise<Omit<TranscriptionResult, 'error'>> {
    const durationSeconds = audio.length / SPEECH_SAMPLE_RATE
    if (!hasSpeechEnergy(audio)) {
      throw new TranscriptionError('NO_SPEECH', 'No speech detected in the recording')
    }
    const transcriber = await this.ensureLoaded()
    const run = async () => {
      try {
        return await transcriber(audio, {
          language: language === 'auto' ? undefined : language,
          task: 'transcribe',
          chunk_length_s: CHUNK_SECONDS,
          stride_length_s: STRIDE_SECONDS,
          return_timestamps: false
        })
      } catch (error) {
        logger.error('Transcription failed', error)
        throw new TranscriptionError('FAILED', 'The recording could not be transcribed')
      }
    }
    const result = this.queue.then(run, run)
    this.queue = result.catch(() => undefined)
    const text = cleanTranscript((await result).text)
    if (text.length === 0) {
      throw new TranscriptionError('NO_SPEECH', 'No speech detected in the recording')
    }
    logger.info('Audio transcribed', {
      seconds: Math.round(durationSeconds),
      characters: text.length
    })
    return { text, durationSeconds }
  }

  private ensureLoaded(): Promise<Transcriber> {
    if (this.pipeline) return this.pipeline
    const loading = (async () => {
      const downloaded = await this.isDownloaded()
      const phase: SpeechModelProgress['status'] = downloaded ? 'loading' : 'downloading'
      this.emit({ status: phase, progress: 0, file: null, message: null })
      logger.info('Loading speech model', { modelId: this.modelId, downloaded })
      let lastPercent = -1
      const tracker = new ProgressTracker()
      const transcriber = await this.loadPipeline({
        modelId: this.modelId,
        cacheDir: this.options.cacheDir,
        onProgress: (info) => {
          const percent = tracker.update(info)
          if (percent === null || percent === lastPercent) return
          lastPercent = percent
          this.emit({ status: phase, progress: percent, file: info.file ?? null, message: null })
        }
      })
      await this.markDownloaded()
      this.loaded = true
      this.emit({ status: 'ready', progress: 100, file: null, message: null })
      logger.info('Speech model ready', { modelId: this.modelId })
      return transcriber
    })()
    this.pipeline = loading.catch((error: unknown) => {
      // Let the next attempt retry (for instance once the computer is back online).
      this.pipeline = null
      const message = error instanceof Error ? error.message : String(error)
      logger.error('Speech model failed to load', error)
      this.emit({ status: 'error', progress: 0, file: null, message })
      throw new TranscriptionError('MODEL_UNAVAILABLE', 'The speech model could not be loaded')
    })
    return this.pipeline
  }

  private async isDownloaded(): Promise<boolean> {
    if (this.downloaded !== null) return this.downloaded
    const marker = await readJsonFile<{ modelId?: string }>(this.readyFile()).catch(() => undefined)
    this.downloaded = marker?.modelId === this.modelId
    return this.downloaded
  }

  private async markDownloaded(): Promise<void> {
    this.downloaded = true
    await fs.mkdir(this.options.cacheDir, { recursive: true })
    await writeJsonFileAtomic(this.readyFile(), { modelId: this.modelId, readyAt: Date.now() })
  }

  private readyFile(): string {
    return join(this.options.cacheDir, SPEECH_READY_FILE)
  }

  private emit(progress: SpeechModelProgress): void {
    this.options.onProgress?.(progress)
  }
}

/**
 * Turns the per-file events of transformers.js into one percentage. The aggregate
 * `progress_total` event is used when present; otherwise the per-file `progress` events are
 * summed by bytes.
 */
export class ProgressTracker {
  private readonly files = new Map<string, { loaded: number; total: number }>()
  private sawTotal = false

  /** Returns the overall percentage (0–100) or null when the event carries no progress. */
  update(info: PipelineProgressInfo): number | null {
    if (info.status === 'progress_total' && typeof info.progress === 'number') {
      this.sawTotal = true
      return clampPercent(info.progress)
    }
    if (info.status === 'ready') return 100
    if (this.sawTotal) return null
    if (
      info.status === 'progress' &&
      info.file &&
      typeof info.total === 'number' &&
      info.total > 0
    ) {
      this.files.set(info.file, { loaded: info.loaded ?? 0, total: info.total })
    } else if (info.status === 'done' && info.file) {
      const entry = this.files.get(info.file)
      if (entry) entry.loaded = entry.total
    } else {
      return null
    }
    let loaded = 0
    let total = 0
    for (const entry of this.files.values()) {
      loaded += entry.loaded
      total += entry.total
    }
    return total > 0 ? clampPercent((loaded / total) * 100) : null
  }
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)))
}

/** True when the samples carry more than microphone noise. */
export function hasSpeechEnergy(audio: Float32Array): boolean {
  if (audio.length === 0) return false
  let sum = 0
  let peak = 0
  for (let index = 0; index < audio.length; index += 1) {
    const sample = audio[index]
    sum += sample * sample
    const magnitude = Math.abs(sample)
    if (magnitude > peak) peak = magnitude
  }
  const rms = Math.sqrt(sum / audio.length)
  return rms >= SILENCE_RMS && peak >= SILENCE_PEAK
}

/** Removes Whisper's non-speech markers and squeezes whitespace; empty when nothing was said. */
export function cleanTranscript(raw: string): string {
  const text = raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/♪/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return /[\p{L}\p{N}]/u.test(text) ? text : ''
}

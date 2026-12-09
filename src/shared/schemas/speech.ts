import { z } from 'zod'

/**
 * Offline speech-to-text. The renderer records with `MediaRecorder`, decodes and resamples the
 * audio to 16 kHz mono PCM and sends the samples to the main process, where a local Whisper model
 * (ONNX, transformers.js) turns them into text. Nothing is written to disk and no network is used
 * apart from the one-time model download, cached under the user-data folder.
 */

/** Whisper repository on the Hugging Face Hub; downloaded once, then used offline. */
export const SPEECH_MODEL_ID = 'onnx-community/whisper-base'

/** Whisper works on 16 kHz mono audio. */
export const SPEECH_SAMPLE_RATE = 16_000

/** Longest recording accepted in one go (samples at 16 kHz). */
export const SPEECH_MAX_SECONDS = 15 * 60

export const TRANSCRIPTION_LANGUAGES = ['auto', 'portuguese', 'english'] as const
export const transcriptionLanguageSchema = z.enum(TRANSCRIPTION_LANGUAGES)
export type TranscriptionLanguage = z.infer<typeof transcriptionLanguageSchema>

/**
 * The language sent to the model for a voice-language setting: `app` follows the interface
 * language (pt-BR → Portuguese, otherwise English); the other values pass through.
 */
export function resolveTranscriptionLanguage(
  setting: 'app' | TranscriptionLanguage,
  locale: string
): TranscriptionLanguage {
  if (setting !== 'app') return setting
  return locale === 'pt-BR' ? 'portuguese' : 'english'
}

export const transcribeAudioInputSchema = z.object({
  /** PCM samples in [-1, 1], 16 kHz, one channel. */
  audio: z
    .instanceof(Float32Array)
    .refine((samples) => samples.length > 0, 'Empty audio')
    .refine(
      (samples) => samples.length <= SPEECH_MAX_SECONDS * SPEECH_SAMPLE_RATE,
      'Recording too long'
    ),
  sampleRate: z.literal(SPEECH_SAMPLE_RATE),
  language: transcriptionLanguageSchema.default('auto')
})
export type TranscribeAudioInput = z.input<typeof transcribeAudioInputSchema>

export const TRANSCRIPTION_ERRORS = ['NO_SPEECH', 'MODEL_UNAVAILABLE', 'FAILED'] as const
export type TranscriptionErrorCode = (typeof TRANSCRIPTION_ERRORS)[number]

/** Typed result rather than a thrown error: custom error fields do not cross the context bridge. */
export const transcriptionResultSchema = z.object({
  text: z.string(),
  /** Seconds of audio that were transcribed. */
  durationSeconds: z.number().nonnegative(),
  error: z.enum(TRANSCRIPTION_ERRORS).nullable()
})
export type TranscriptionResult = z.infer<typeof transcriptionResultSchema>

export const speechModelStatusSchema = z.object({
  modelId: z.string(),
  /** True once the model files were downloaded and loaded successfully at least once. */
  downloaded: z.boolean(),
  /** True while the pipeline is loaded in memory. */
  loaded: z.boolean()
})
export type SpeechModelStatus = z.infer<typeof speechModelStatusSchema>

export const SPEECH_PROGRESS_STATUSES = ['downloading', 'loading', 'ready', 'error'] as const

/** Pushed from the main process while the model is fetched or loaded. */
export const speechModelProgressSchema = z.object({
  status: z.enum(SPEECH_PROGRESS_STATUSES),
  /** 0–100. */
  progress: z.number().min(0).max(100),
  file: z.string().nullable(),
  message: z.string().nullable()
})
export type SpeechModelProgress = z.infer<typeof speechModelProgressSchema>

import {
  TranscriptionError,
  type TranscriptionService
} from '@main/services/speech/transcription-service'
import type { RegisterFn } from '@main/ipc/types'

export function registerSpeechHandlers(
  register: RegisterFn,
  services: { speech: TranscriptionService }
): void {
  register('speech:model-status', () => services.speech.status())
  register('speech:transcribe', async ({ audio, language }) => {
    try {
      const result = await services.speech.transcribe(audio, language)
      return { ...result, error: null }
    } catch (error) {
      // Expected outcomes travel as a typed result so the renderer can pick a precise message.
      if (error instanceof TranscriptionError) {
        return { text: '', durationSeconds: 0, error: error.code }
      }
      throw error
    }
  })
}

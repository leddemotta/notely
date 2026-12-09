import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ProgressTracker,
  SPEECH_READY_FILE,
  TranscriptionService,
  cleanTranscript,
  hasSpeechEnergy,
  type PipelineLoader,
  type PipelineLoaderOptions
} from '@main/services/speech/transcription-service'
import {
  resolveTranscriptionLanguage,
  SPEECH_SAMPLE_RATE,
  type SpeechModelProgress
} from '@shared/schemas/speech'
import { DEFAULT_SETTINGS, settingsPatchSchema } from '@shared/schemas/settings'

/** One second of a 440 Hz tone at the given amplitude. */
const tone = (amplitude: number, seconds = 1) => {
  const audio = new Float32Array(SPEECH_SAMPLE_RATE * seconds)
  for (let i = 0; i < audio.length; i += 1) {
    audio[i] = amplitude * Math.sin((2 * Math.PI * 440 * i) / SPEECH_SAMPLE_RATE)
  }
  return audio
}

describe('speech helpers', () => {
  it('picks the transcription language from the voice setting, not only the interface', () => {
    expect(DEFAULT_SETTINGS.general.voiceLanguage).toBe('app')
    expect(resolveTranscriptionLanguage('app', 'pt-BR')).toBe('portuguese')
    expect(resolveTranscriptionLanguage('app', 'en')).toBe('english')
    // Portuguese speech with an English interface stays Portuguese.
    expect(resolveTranscriptionLanguage('portuguese', 'en')).toBe('portuguese')
    expect(resolveTranscriptionLanguage('english', 'pt-BR')).toBe('english')
    expect(resolveTranscriptionLanguage('auto', 'en')).toBe('auto')
    expect(settingsPatchSchema.safeParse({ general: { voiceLanguage: 'klingon' } }).success).toBe(
      false
    )
  })

  it('tells silence from speech-like energy', () => {
    expect(hasSpeechEnergy(new Float32Array(0))).toBe(false)
    expect(hasSpeechEnergy(new Float32Array(SPEECH_SAMPLE_RATE))).toBe(false)
    expect(hasSpeechEnergy(tone(0.001))).toBe(false)
    expect(hasSpeechEnergy(tone(0.2))).toBe(true)
  })

  it('cleans model artefacts out of the transcript', () => {
    expect(cleanTranscript('  Olá,  mundo. [música] (risos) ♪ ')).toBe('Olá, mundo.')
    expect(cleanTranscript('[BLANK_AUDIO]')).toBe('')
    expect(cleanTranscript('...')).toBe('')
    expect(cleanTranscript('Reunião às 10h')).toBe('Reunião às 10h')
  })

  it('aggregates download progress per file, preferring the library total', () => {
    const tracker = new ProgressTracker()
    expect(tracker.update({ status: 'initiate', file: 'a.onnx' })).toBeNull()
    expect(tracker.update({ status: 'progress', file: 'a.onnx', loaded: 50, total: 100 })).toBe(50)
    expect(tracker.update({ status: 'progress', file: 'b.onnx', loaded: 0, total: 100 })).toBe(25)
    expect(tracker.update({ status: 'done', file: 'a.onnx' })).toBe(50)
    expect(tracker.update({ status: 'progress_total', progress: 90 })).toBe(90)
    // Once the library reports a total, per-file updates no longer move the figure backwards.
    expect(
      tracker.update({ status: 'progress', file: 'b.onnx', loaded: 10, total: 100 })
    ).toBeNull()
    expect(tracker.update({ status: 'ready' })).toBe(100)
  })
})

describe('TranscriptionService', () => {
  let cacheDir: string
  let events: SpeechModelProgress[]
  let loads: PipelineLoaderOptions[]

  const loader =
    (text = 'olá mundo', fail = false): PipelineLoader =>
    async (options) => {
      loads.push(options)
      if (fail) throw new Error('offline')
      options.onProgress({ status: 'initiate', file: 'model.onnx' })
      options.onProgress({ status: 'progress', file: 'model.onnx', loaded: 50, total: 100 })
      options.onProgress({ status: 'done', file: 'model.onnx' })
      options.onProgress({ status: 'ready' })
      return async (_audio, callOptions) => ({
        text: callOptions.language === 'portuguese' ? text : `${text} detected`
      })
    }

  const build = (load: PipelineLoader) =>
    new TranscriptionService({
      cacheDir,
      modelId: 'test/whisper',
      loadPipeline: load,
      onProgress: (event) => events.push(event)
    })

  beforeEach(async () => {
    cacheDir = await fs.mkdtemp(join(tmpdir(), 'notely-speech-'))
    events = []
    loads = []
  })

  afterEach(async () => {
    await fs.rm(cacheDir, { recursive: true, force: true })
  })

  it('loads the model once, reports a first download and marks the cache ready', async () => {
    const service = build(loader())
    expect(await service.status()).toEqual({
      modelId: 'test/whisper',
      downloaded: false,
      loaded: false
    })
    const first = await service.transcribe(tone(0.2, 2), 'portuguese')
    expect(first).toEqual({ text: 'olá mundo', durationSeconds: 2 })
    expect(events.map((event) => event.status)).toEqual([
      'downloading',
      'downloading',
      'downloading',
      'ready'
    ])
    expect(events[1].progress).toBe(50)
    expect(loads).toHaveLength(1)
    expect(loads[0]).toMatchObject({ modelId: 'test/whisper', cacheDir })

    const second = await service.transcribe(tone(0.2), 'auto')
    expect(second.text).toBe('olá mundo detected')
    expect(loads).toHaveLength(1)
    expect(await service.status()).toMatchObject({ downloaded: true, loaded: true })
    const marker = JSON.parse(await fs.readFile(join(cacheDir, SPEECH_READY_FILE), 'utf8'))
    expect(marker).toMatchObject({ modelId: 'test/whisper' })

    // A later instance knows the files are cached and reports "loading", not "downloading".
    events = []
    const later = build(loader())
    expect(await later.status()).toMatchObject({ downloaded: true, loaded: false })
    await later.transcribe(tone(0.2), 'portuguese')
    expect(events.map((event) => event.status)).toEqual(['loading', 'loading', 'loading', 'ready'])
  })

  it('rejects silence without loading the model, and recovers from a failed load', async () => {
    const service = build(loader('x', true))
    await expect(
      service.transcribe(new Float32Array(SPEECH_SAMPLE_RATE), 'auto')
    ).rejects.toMatchObject({ code: 'NO_SPEECH' })
    expect(loads).toHaveLength(0)

    await expect(service.transcribe(tone(0.2), 'auto')).rejects.toMatchObject({
      code: 'MODEL_UNAVAILABLE'
    })
    expect(events.at(-1)).toMatchObject({ status: 'error' })

    // The singleton is reset so the next call tries again.
    await expect(service.transcribe(tone(0.2), 'auto')).rejects.toMatchObject({
      code: 'MODEL_UNAVAILABLE'
    })
    expect(loads).toHaveLength(2)
  })

  it('treats a transcript with nothing but artefacts as no speech', async () => {
    const service = build(loader('[BLANK_AUDIO]'))
    await expect(service.transcribe(tone(0.2), 'portuguese')).rejects.toMatchObject({
      code: 'NO_SPEECH'
    })
  })
})

import { SPEECH_SAMPLE_RATE } from '@shared/schemas/speech'

export interface CaptureOptions {
  /** A finished segment of 16 kHz mono PCM that holds speech, in recording order. */
  onSegment: (audio: Float32Array<ArrayBuffer>) => void
  /** Pause (in seconds) that ends a segment once it already holds speech. */
  silenceSeconds?: number
  /** Shortest segment that a pause may close. */
  minSegmentSeconds?: number
  /** Longest segment; a cut is forced at the quietest recent point when it is reached. */
  maxSegmentSeconds?: number
}

/** Frames of this many samples are the unit of the energy analysis (256 ms at 16 kHz). */
const FRAME_SIZE = 4096
/** Minimum RMS a frame needs to count as speech, whatever the background noise. */
const SPEECH_FLOOR = 0.008
/** How far above the estimated noise floor a frame must be to count as speech. */
const SPEECH_RATIO = 3
/** Frames of the quietest recent audio kept for the noise estimate. */
const NOISE_WINDOW = 20

/**
 * Pulls raw PCM from the microphone and cuts it into speech segments at natural pauses, so each
 * one can be transcribed while the next is still being spoken. Everything stays in memory.
 *
 * The audio graph runs at 16 kHz, the rate the speech model wants, so Chromium resamples the
 * microphone for us and no decoding step is needed. `ScriptProcessorNode` is deprecated but it
 * is the only in-page tap that needs no separately served worklet module, which keeps the
 * renderer's `default-src 'self'` policy untouched.
 */
export class SpeechCapture {
  private context: AudioContext | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private processor: ScriptProcessorNode | null = null
  private sink: GainNode | null = null
  private stream: MediaStream | null = null
  private frames: Float32Array[] = []
  private speechFrames = 0
  private silenceRun = 0
  private quietest: { index: number; rms: number } | null = null
  private readonly noise: number[] = []
  private paused = false
  private readonly silenceFrames: number
  private readonly minFrames: number
  private readonly maxFrames: number

  constructor(private readonly options: CaptureOptions) {
    const perSecond = SPEECH_SAMPLE_RATE / FRAME_SIZE
    this.silenceFrames = Math.max(1, Math.round((options.silenceSeconds ?? 0.7) * perSecond))
    this.minFrames = Math.max(1, Math.round((options.minSegmentSeconds ?? 1.5) * perSecond))
    this.maxFrames = Math.max(
      this.minFrames + 1,
      Math.round((options.maxSegmentSeconds ?? 20) * perSecond)
    )
  }

  async start(stream: MediaStream): Promise<void> {
    this.stream = stream
    const context = new AudioContext({ sampleRate: SPEECH_SAMPLE_RATE })
    if (context.sampleRate !== SPEECH_SAMPLE_RATE) {
      await context.close()
      throw new Error(`Unsupported capture rate ${context.sampleRate}`)
    }
    this.context = context
    this.source = context.createMediaStreamSource(stream)
    this.processor = context.createScriptProcessor(FRAME_SIZE, 1, 1)
    // A muted sink keeps the processor alive without playing the microphone back.
    this.sink = context.createGain()
    this.sink.gain.value = 0
    this.processor.onaudioprocess = (event) => {
      if (this.paused) return
      this.push(event.inputBuffer.getChannelData(0))
    }
    this.source.connect(this.processor)
    this.processor.connect(this.sink)
    this.sink.connect(context.destination)
    if (context.state !== 'running') await context.resume()
  }

  pause(): void {
    this.paused = true
  }

  resume(): void {
    this.paused = false
  }

  /** Tears the graph down, stops the microphone and hands out whatever speech is still buffered. */
  async stop(): Promise<void> {
    this.paused = true
    this.processor?.disconnect()
    this.source?.disconnect()
    this.sink?.disconnect()
    if (this.processor) this.processor.onaudioprocess = null
    this.stream?.getTracks().forEach((track) => track.stop())
    await this.context?.close().catch(() => undefined)
    this.context = null
    this.source = null
    this.processor = null
    this.sink = null
    this.stream = null
    this.flush(this.frames.length)
  }

  private push(samples: Float32Array): void {
    const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length)
    this.trackNoise(rms)
    const floor = Math.max(SPEECH_FLOOR, this.noiseFloor() * SPEECH_RATIO)
    const speaking = rms >= floor
    this.frames.push(samples.slice())
    const index = this.frames.length - 1
    if (speaking) {
      this.speechFrames += 1
      this.silenceRun = 0
    } else {
      this.silenceRun += 1
    }
    if (this.speechFrames > 0 && (!this.quietest || rms < this.quietest.rms)) {
      this.quietest = { index, rms }
    }
    if (this.speechFrames === 0) {
      // Nothing said yet: keep only a little lead-in so the first word is not clipped.
      if (this.frames.length > 2) {
        this.frames.shift()
        this.quietest = null
      }
      return
    }
    if (this.silenceRun >= this.silenceFrames && this.frames.length >= this.minFrames) {
      this.flush(this.frames.length)
    } else if (this.frames.length >= this.maxFrames) {
      // Still talking: cut at the quietest point of the segment's second half, if there is one.
      const half = Math.floor(this.frames.length / 2)
      const cut =
        this.quietest && this.quietest.index > half ? this.quietest.index : this.frames.length
      this.flush(cut)
    }
  }

  /** Emits the first `count` frames as one segment (when they hold speech) and keeps the rest. */
  private flush(count: number): void {
    const segment = this.frames.slice(0, count)
    this.frames = this.frames.slice(count)
    this.silenceRun = 0
    this.quietest = null
    const hadSpeech = this.speechFrames > 0
    this.speechFrames = 0
    if (!hadSpeech || segment.length === 0) return
    const audio = new Float32Array(segment.length * FRAME_SIZE)
    segment.forEach((frame, index) => audio.set(frame, index * FRAME_SIZE))
    this.options.onSegment(audio)
  }

  private trackNoise(rms: number): void {
    this.noise.push(rms)
    if (this.noise.length > NOISE_WINDOW * 4)
      this.noise.splice(0, this.noise.length - NOISE_WINDOW * 4)
  }

  private noiseFloor(): number {
    if (this.noise.length === 0) return 0
    const sorted = [...this.noise].sort((a, b) => a - b)
    const quiet = sorted.slice(
      0,
      Math.max(1, Math.min(NOISE_WINDOW, Math.floor(sorted.length / 2)))
    )
    return quiet.reduce((sum, value) => sum + value, 0) / quiet.length
  }
}

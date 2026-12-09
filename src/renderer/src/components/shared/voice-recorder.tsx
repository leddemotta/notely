import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type RefObject
} from 'react'
import { MicIcon, PauseIcon, PlayIcon, SquareIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import {
  resolveTranscriptionLanguage,
  SPEECH_MAX_SECONDS,
  SPEECH_SAMPLE_RATE
} from '@shared/schemas/speech'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useLocale, useT } from '@/i18n'
import { canRecordAudio, formatElapsed } from '@/lib/audio'
import { SpeechCapture } from '@/lib/audio-capture'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settings-store'

export type VoiceStatus = 'idle' | 'recording' | 'paused' | 'downloading-model' | 'transcribing'

export interface VoiceRecorderHandle {
  /**
   * Ends an active recording, waits for the last segments to be transcribed (they are delivered
   * through `onAppendTranscript` like the others) and resolves with everything dictated in this
   * recording. Lets a form finish a recording before it saves.
   */
  stop: () => Promise<string>
  /** True while recording, paused or still transcribing the tail of a recording. */
  isActive: () => boolean
}

interface VoiceRecorderProps {
  /**
   * Called for every transcribed segment while the user is still speaking, in order, so the text
   * appears live. The caller appends it to its field or inserts it at the cursor.
   */
  onAppendTranscript: (text: string) => void
  onStatusChange?: (status: VoiceStatus) => void
  /** Icon-only idle button for toolbars and input add-ons. */
  compact?: boolean
  recorderRef?: RefObject<VoiceRecorderHandle | null>
  className?: string
  disabled?: boolean
}

type TranscribeOutcome = { text: string } | { error: 'NO_SPEECH' | 'MODEL_UNAVAILABLE' | 'FAILED' }

/**
 * Records from the microphone and turns the speech into text with the local model in the main
 * process, segment by segment: the audio is cut at natural pauses and each piece is transcribed
 * while the next one is being spoken, so the words show up as the user talks. The audio exists
 * only in memory (16 kHz PCM, sent over IPC and dropped). The microphone is always released,
 * also when the component unmounts mid-recording.
 */
export function VoiceRecorder({
  onAppendTranscript,
  onStatusChange,
  compact = false,
  recorderRef,
  className,
  disabled = false
}: VoiceRecorderProps): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const voiceLanguage = useSettingsStore((state) => state.settings.general.voiceLanguage)
  const [status, setStatusState] = useState<VoiceStatus>('idle')
  const [elapsedMs, setElapsedMs] = useState(0)
  const [progress, setProgress] = useState<number | null>(null)
  const [pending, setPending] = useState(0)

  const captureRef = useRef<SpeechCapture | null>(null)
  const segmentStartRef = useRef<number | null>(null)
  const accumulatedRef = useRef(0)
  const tickerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const statusRef = useRef<VoiceStatus>('idle')
  /** Transcriptions are delivered strictly in recording order through this chain. */
  const chainRef = useRef<Promise<void>>(Promise.resolve())
  const sessionRef = useRef<{ texts: string[]; errors: Set<string> } | null>(null)
  const stoppingRef = useRef<Promise<string> | null>(null)
  const latest = useRef({ onAppendTranscript, onStatusChange })
  useEffect(() => {
    latest.current = { onAppendTranscript, onStatusChange }
  })

  const setStatus = useCallback((next: VoiceStatus) => {
    statusRef.current = next
    setStatusState(next)
    latest.current.onStatusChange?.(next)
  }, [])

  // Settings › General › Voice notes language; "app" follows the interface language.
  const language = resolveTranscriptionLanguage(voiceLanguage, locale)

  const currentElapsed = () =>
    accumulatedRef.current +
    (segmentStartRef.current === null ? 0 : performance.now() - segmentStartRef.current)

  const stopTicker = () => {
    if (tickerRef.current) clearInterval(tickerRef.current)
    tickerRef.current = null
  }

  // The model may still be downloading on the first use: mirror its progress while we wait.
  useEffect(
    () =>
      notely.speech.onModelProgress((event) => {
        if (statusRef.current === 'idle') return
        if (event.status === 'downloading') setProgress(event.progress)
        else if (event.status === 'loading') setProgress(100)
        else setProgress(null)
      }),
    []
  )

  // Never leave the microphone open if the component goes away mid-recording.
  useEffect(
    () => () => {
      stopTicker()
      void captureRef.current?.stop()
      captureRef.current = null
    },
    []
  )

  const transcribeSegment = useCallback(
    async (audio: Float32Array<ArrayBuffer>): Promise<TranscribeOutcome> => {
      try {
        const result = await notely.speech.transcribe({
          audio,
          sampleRate: SPEECH_SAMPLE_RATE,
          language
        })
        return result.error ? { error: result.error } : { text: result.text }
      } catch {
        return { error: 'FAILED' }
      }
    },
    [language]
  )

  /** Queues a segment: transcribed after the previous ones, delivered as soon as it is ready. */
  const enqueue = useCallback(
    (audio: Float32Array<ArrayBuffer>) => {
      const session = sessionRef.current
      if (!session) return
      setPending((count) => count + 1)
      chainRef.current = chainRef.current
        .then(async () => {
          const outcome = await transcribeSegment(audio)
          if (sessionRef.current !== session) return
          if ('text' in outcome) {
            session.texts.push(outcome.text)
            latest.current.onAppendTranscript(outcome.text)
          } else if (outcome.error !== 'NO_SPEECH') {
            session.errors.add(outcome.error)
          }
        })
        .finally(() => setPending((count) => Math.max(0, count - 1)))
    },
    [transcribeSegment]
  )

  /** Stops the capture, releases the microphone and waits for the queued segments. */
  const finish = useCallback(
    (discard: boolean): Promise<string> => {
      if (stoppingRef.current) return stoppingRef.current
      const capture = captureRef.current
      const session = sessionRef.current
      if (!capture || !session) return Promise.resolve('')
      stopTicker()
      segmentStartRef.current = null
      const run = (async () => {
        if (discard) sessionRef.current = null
        await capture.stop()
        captureRef.current = null
        accumulatedRef.current = 0
        setElapsedMs(0)
        if (discard) {
          setStatus('idle')
          return ''
        }
        setStatus('transcribing')
        await chainRef.current
        sessionRef.current = null
        const text = session.texts.join(' ').trim()
        if (session.errors.has('MODEL_UNAVAILABLE')) toast.error(t('voice.modelUnavailable'))
        else if (session.errors.has('FAILED')) toast.error(t('voice.failed'))
        else if (text.length === 0) toast.error(t('voice.noSpeech'))
        setProgress(null)
        setStatus('idle')
        return text
      })()
      stoppingRef.current = run
      void run.finally(() => {
        stoppingRef.current = null
      })
      return run
    },
    [setStatus, t]
  )

  const start = async () => {
    if (statusRef.current !== 'idle' || disabled) return
    if (!canRecordAudio()) {
      toast.error(t('voice.unsupported'))
      return
    }
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error) {
      const name = error instanceof DOMException ? error.name : ''
      toast.error(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? t('voice.permissionDenied')
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? t('voice.noMicrophone')
            : t('voice.failed')
      )
      return
    }
    const capture = new SpeechCapture({ onSegment: enqueue })
    try {
      await capture.start(stream)
    } catch {
      stream.getTracks().forEach((track) => track.stop())
      toast.error(t('voice.unsupported'))
      return
    }
    sessionRef.current = { texts: [], errors: new Set() }
    captureRef.current = capture
    accumulatedRef.current = 0
    segmentStartRef.current = performance.now()
    setElapsedMs(0)
    setStatus('recording')
    // Warm the model up straight away so the first segment does not wait for it.
    void notely.speech.modelStatus().catch(() => undefined)
    tickerRef.current = setInterval(() => {
      const elapsed = currentElapsed()
      setElapsedMs(elapsed)
      if (elapsed >= SPEECH_MAX_SECONDS * 1000) {
        toast.info(t('voice.tooLong', { minutes: SPEECH_MAX_SECONDS / 60 }))
        void finish(false)
      }
    }, 250)
  }

  const pause = () => {
    const capture = captureRef.current
    if (!capture || statusRef.current !== 'recording') return
    capture.pause()
    accumulatedRef.current = currentElapsed()
    segmentStartRef.current = null
    setElapsedMs(accumulatedRef.current)
    setStatus('paused')
  }

  const resume = () => {
    const capture = captureRef.current
    if (!capture || statusRef.current !== 'paused') return
    capture.resume()
    segmentStartRef.current = performance.now()
    setStatus('recording')
  }

  useImperativeHandle(
    recorderRef,
    () => ({
      stop: () => {
        const current = statusRef.current
        if (current === 'recording' || current === 'paused') return finish(false)
        return stoppingRef.current ?? Promise.resolve('')
      },
      isActive: () => statusRef.current !== 'idle'
    }),
    [finish]
  )

  if (status === 'idle') {
    const idle = (
      <Button
        type="button"
        variant="ghost"
        size={compact ? 'icon-xs' : 'sm'}
        disabled={disabled}
        onClick={() => void start()}
        aria-label={t('voice.record')}
        className={cn('text-muted-foreground hover:text-foreground', className)}
      >
        <MicIcon className="size-4" />
        {!compact && t('voice.recordShort')}
      </Button>
    )
    if (!compact) return idle
    return (
      <Tooltip>
        <TooltipTrigger render={idle} />
        <TooltipContent>{t('voice.record')}</TooltipContent>
      </Tooltip>
    )
  }

  const downloading = progress !== null && progress < 100
  const busyLabel = downloading
    ? t('voice.downloadingModel', { percent: progress })
    : status === 'transcribing' || pending > 0
      ? t('voice.transcribing')
      : null

  return (
    <div
      role="group"
      aria-label={t('voice.record')}
      aria-live="polite"
      className={cn(
        'bg-muted/60 flex h-7 items-center gap-1 rounded-md pr-0.5 pl-2 text-xs',
        className
      )}
    >
      {status === 'transcribing' ? (
        <>
          <Spinner className="size-3.5" />
          <span className="text-muted-foreground tabular-nums">
            {busyLabel ?? t('voice.transcribing')}
          </span>
        </>
      ) : (
        <>
          <span
            aria-hidden
            className={cn(
              'size-2 shrink-0 rounded-full',
              status === 'recording' ? 'animate-pulse bg-red-500' : 'bg-amber-500'
            )}
          />
          <span className="sr-only">
            {status === 'recording' ? t('voice.recording') : t('voice.paused')}
          </span>
          <span className="w-10 font-medium tabular-nums">{formatElapsed(elapsedMs)}</span>
          {busyLabel && (
            <span className="text-muted-foreground flex items-center gap-1 tabular-nums">
              <Spinner className="size-3" />
              {downloading ? busyLabel : <span className="sr-only">{busyLabel}</span>}
            </span>
          )}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={status === 'recording' ? pause : resume}
                  aria-label={status === 'recording' ? t('voice.pause') : t('voice.resume')}
                />
              }
            >
              {status === 'recording' ? (
                <PauseIcon className="size-3.5" />
              ) : (
                <PlayIcon className="size-3.5" />
              )}
            </TooltipTrigger>
            <TooltipContent>
              {status === 'recording' ? t('voice.pause') : t('voice.resume')}
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="text-red-600 hover:text-red-700 dark:text-red-400"
                  onClick={() => void finish(false)}
                  aria-label={t('voice.stop')}
                />
              }
            >
              <SquareIcon className="size-3.5 fill-current" />
            </TooltipTrigger>
            <TooltipContent>{t('voice.stop')}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="text-muted-foreground"
                  onClick={() => void finish(true)}
                  aria-label={t('voice.cancel')}
                />
              }
            >
              <XIcon className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent>{t('voice.cancel')}</TooltipContent>
          </Tooltip>
        </>
      )}
    </div>
  )
}

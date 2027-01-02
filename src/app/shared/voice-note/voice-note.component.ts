import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  booleanAttribute,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  viewChild
} from '@angular/core'
import { LucideAngularModule, Mic, RotateCcw, Square, Trash2 } from 'lucide-angular'
import { AiCapabilitiesService } from '@services/ai-capabilities.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { TextareaAutoGrowDirective } from 'src/app/core/directives/textarea-auto-grow.directive'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { GeminiService, type VoicePurpose } from '@services/gemini.service'
import { LoggingService } from '@services/logging.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { aiCapErrorKey } from '@utils/ai-error.util'
import { refusalShownToUser } from '@utils/server-refusal.util'
import { VOICE_MAX_SECONDS, VOICE_MIME_TYPES, VOICE_TRANSCRIPT_MAX } from '@schemas/ai-voice.schema'

/** What the host gets when the person presses the send button. */
export interface VoiceNoteSend {
  text: string
  source: 'voice' | 'text'
  fileId: string | null
}

type VoiceState = 'idle' | 'recording' | 'recorded' | 'transcribing'

const PREFERRED_MIME = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']

/**
 * Plan 623: record a spoken note (up to 3 minutes) or type / paste it; the recording is transcribed into the text box.
 * The host decides what to do with the text through `send`. Falls back to the text box when the browser cannot record.
 * Plan 1059: `compact` is one button for a host with a text box of its own: press, then the time and stop; stopping
 * writes down at once and appends to `text`.
 */
@Component({
  selector: 'app-voice-note',
  standalone: true,
  imports: [
    LucideAngularModule,
    TranslatePipe,
    TextareaAutoGrowDirective,
    LoaderComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  host: { '[class.voice-note-compact]': 'compact()' },
  templateUrl: './voice-note.component.html',
  styleUrl: './voice-note.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class VoiceNoteComponent {
  // 1. INJECTED
  private readonly gemini = inject(GeminiService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)
  private readonly logging = inject(LoggingService)
  private readonly capabilities = inject(AiCapabilitiesService)
  private readonly injector = inject(Injector)

  /** The one button of the compact form that is shown now. */
  private readonly compactButton_ = viewChild<ElementRef<HTMLButtonElement>>('compactButton')

  // 2. INPUTS / OUTPUTS
  readonly purpose = input.required<VoicePurpose>()
  readonly placeholderKey = input('')
  readonly sendLabelKey = input('')
  /** Only the microphone, for a host that has its own text box and send button. */
  readonly compact = input(false, { transform: booleanAttribute })
  readonly busyLabelKey = input('')
  readonly busy = input(false)
  readonly disabled = input(false)
  /** Why the note cannot be used (translated). With a reason its controls are blocked and say why (plan 747). */
  readonly disabledWhy = input<string | null>(null)
  readonly text = model('')
  readonly send = output<VoiceNoteSend>()

  // 4. SIGNALS & CONSTANTS
  protected readonly maxChars = VOICE_TRANSCRIPT_MAX
  /** The compact button's icons as their own data: its host needs no icon provider. */
  protected readonly micIcon = Mic
  protected readonly stopIcon = Square
  protected readonly againIcon = RotateCcw
  protected readonly discardIcon = Trash2
  protected readonly canRecord_ =
    typeof MediaRecorder !== 'undefined' && !!(typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia)
  protected readonly state_ = signal<VoiceState>('idle')
  /** Plan 1020: the AI provider takes no audio, so recording and transcribing are blocked and say why. */
  protected readonly noAudio_ = computed(() => this.capabilities.lacks('audio'))
  protected readonly seconds_ = signal(0)
  protected readonly objectUrl_ = signal<string | null>(null)
  private fromVoice = false
  private fileId: string | null = null
  private stream: MediaStream | null = null
  private recorder: MediaRecorder | null = null
  private chunks: Blob[] = []
  private blob: Blob | null = null
  private mime = ''
  private duration = 0
  private timer: ReturnType<typeof setInterval> | null = null

  constructor() {
    inject(DestroyRef).onDestroy(() => this.release())
  }

  // 6. METHODS
  protected clock(): string {
    const s = this.seconds_()
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  }

  /** Cannot be used: disabled by the caller, with or without a reason. */
  private off_(): boolean {
    return this.disabled() || !!this.disabledWhy()
  }

  protected onType(value: string): void {
    this.text.set(value)
    if (!value.trim()) this.resetSource()
  }

  protected canSend(): boolean {
    return (
      !!this.text().trim() && !this.busy() && !this.off_() && (this.state_() === 'idle' || this.state_() === 'recorded')
    )
  }

  /** Nothing recorded or written yet and nothing else in the way: the send button says so (plan 747). */
  protected emptyIdle_(): boolean {
    return !this.text().trim() && !this.busy() && !this.off_() && this.state_() === 'idle'
  }

  protected emit(): void {
    const text = this.text().trim()
    if (!text || !this.canSend()) return
    if (this.fromVoice) this.send.emit({ text, source: 'voice', fileId: this.fileId })
    else this.send.emit({ text, source: 'text', fileId: null })
  }

  protected async start(): Promise<void> {
    if (this.state_() !== 'idle' || this.off_() || this.noAudio_()) return
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = PREFERRED_MIME.find((m) => MediaRecorder.isTypeSupported(m))
      this.recorder = new MediaRecorder(this.stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 32000 })
    } catch {
      this.stopTracks()
      this.userMsg.onSetErrorMsg(this.translation.translate('voice_note_mic_denied'))
      return
    }
    const recorder = this.recorder
    this.chunks = []
    recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data?.size) this.chunks.push(e.data)
    }
    recorder.onstop = () => this.onStopped(recorder)
    this.seconds_.set(0)
    this.state_.set('recording')
    recorder.start()
    this.keepFocus_()
    this.timer = setInterval(() => {
      this.seconds_.update((s) => s + 1)
      if (this.seconds_() >= VOICE_MAX_SECONDS) this.stop()
    }, 1000)
  }

  protected stop(): void {
    this.clearTimer()
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop()
  }

  private onStopped(recorder: MediaRecorder): void {
    this.clearTimer()
    this.stopTracks()
    this.mime = recorder.mimeType || this.chunks[0]?.type || ''
    this.blob = new Blob(this.chunks, { type: this.mime })
    this.duration = this.seconds_()
    this.revokeUrl()
    this.objectUrl_.set(URL.createObjectURL(this.blob))
    this.state_.set('recorded')
    if (this.compact()) void this.transcribe()
  }

  protected discard(): void {
    this.dropRecording()
    this.state_.set('idle')
    this.keepFocus_()
  }

  /** The compact button that was pressed goes with its state: the next one takes the focus, so the keys stay here. */
  private keepFocus_(): void {
    if (!this.compact()) return
    afterNextRender(
      () => {
        if (document.activeElement === document.body) this.compactButton_()?.nativeElement.focus()
      },
      { injector: this.injector }
    )
  }

  protected async transcribe(): Promise<void> {
    if (this.state_() !== 'recorded' || !this.blob || this.off_() || this.noAudio_()) return
    this.state_.set('transcribing')
    try {
      const base = this.mime.split(';')[0].trim().toLowerCase()
      const mimeType = (VOICE_MIME_TYPES as readonly string[]).includes(base) ? base : 'audio/webm'
      const res = await this.gemini.transcribeVoice(
        { blob: this.blob, mimeType, durationSec: this.duration },
        this.purpose()
      )
      if (!res.transcript.trim()) {
        this.userMsg.onSetWarningMsg(this.translation.translate('voice_note_empty'))
        this.state_.set('recorded')
        return
      }
      const current = this.text()
      // The compact form fills a chat line, so the words follow on the same line.
      const joined = this.compact() ? `${current.trimEnd()} ${res.transcript}` : `${current}\n${res.transcript}`
      this.text.set(current ? joined : res.transcript)
      this.fromVoice = true
      this.fileId = res.fileId
      this.dropRecording()
      this.state_.set('idle')
      this.keepFocus_()
    } catch (err) {
      // Plan 736: the interceptor already toasted the AI-allowance refusal with the contact email; no second toast.
      if (refusalShownToUser(err)) {
        this.state_.set('recorded')
        return
      }
      const e = err as { status?: number; message?: string; error?: { error?: string } }
      const code = e.error?.error
      const capKey = aiCapErrorKey(err)
      let key = 'voice_note_failed'
      if (e.message === 'AUDIO_TOO_LARGE' || code === 'AUDIO_TOO_LARGE') key = 'voice_note_too_large'
      else if (code === 'AI_FEATURE_UNSUPPORTED') key = 'ai_unavailable_provider'
      else if (capKey) key = capKey
      else if (e.status === 429) key = 'ai_daily_limit_reached_all'
      this.userMsg.onSetErrorMsg(this.translation.translate(key))
      this.logging.error({
        event: 'voice_note.transcribe_failed',
        message: 'Voice transcription failed',
        context: { status: String(e.status ?? '') }
      })
      this.state_.set('recorded')
    }
  }

  private resetSource(): void {
    this.fromVoice = false
    this.fileId = null
  }

  private dropRecording(): void {
    this.blob = null
    this.chunks = []
    this.revokeUrl()
    this.objectUrl_.set(null)
  }

  private revokeUrl(): void {
    const url = this.objectUrl_()
    if (url) URL.revokeObjectURL(url)
  }

  private clearTimer(): void {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
  }

  private stopTracks(): void {
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
  }

  private release(): void {
    this.clearTimer()
    if (this.recorder) {
      this.recorder.ondataavailable = null
      this.recorder.onstop = null
      if (this.recorder.state !== 'inactive') this.recorder.stop()
    }
    this.stopTracks()
    this.revokeUrl()
  }
}

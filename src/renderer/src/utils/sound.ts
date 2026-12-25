import pencilCheckUrl from '@resources/pencil-check.mp3?inline'

let audioCtx: AudioContext | null = null
let gainNode: GainNode | null = null
let decodedBuffer: AudioBuffer | null = null
let decodePromise: Promise<AudioBuffer | null> | null = null
let warmedUp = false
let initialized = false

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const commaIdx = dataUrl.indexOf(',')
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return null
    audioCtx = new Ctx({ latencyHint: 'interactive' })
    gainNode = audioCtx.createGain()
    gainNode.gain.value = 0.65
    gainNode.connect(audioCtx.destination)
  }
  return audioCtx
}

function loadDecodedBuffer(): Promise<AudioBuffer | null> {
  if (decodedBuffer) return Promise.resolve(decodedBuffer)
  if (decodePromise) return decodePromise

  const ctx = ensureAudioContext()
  if (!ctx) return Promise.resolve(null)

  decodePromise = (async () => {
    try {
      const arrayBuf = pencilCheckUrl.startsWith('data:')
        ? dataUrlToArrayBuffer(pencilCheckUrl)
        : await fetch(pencilCheckUrl).then((res) => res.arrayBuffer())
      // Slice creates an independent copy for decodeAudioData
      const buffer = await ctx.decodeAudioData(arrayBuf.slice(0))
      decodedBuffer = buffer
      return buffer
    } catch {
      return null
    }
  })()

  return decodePromise
}

function warmUpAudioDevice(): void {
  if (warmedUp) return
  const ctx = ensureAudioContext()
  if (!ctx) return
  warmedUp = true

  const triggerSilentPulse = (): void => {
    try {
      const silent = ctx.createBuffer(1, 1, 22050)
      const src = ctx.createBufferSource()
      src.buffer = silent
      src.connect(ctx.destination)
      src.start(0)
    } catch {
      // Ignore audio warmup errors
    }
  }

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(triggerSilentPulse)
      .catch(() => {})
  } else {
    triggerSilentPulse()
  }
}

export function initSoundEngine(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  void loadDecodedBuffer()

  const onFirstInteraction = (): void => {
    warmUpAudioDevice()
    window.removeEventListener('pointerdown', onFirstInteraction, true)
    window.removeEventListener('keydown', onFirstInteraction, true)
  }

  window.addEventListener('pointerdown', onFirstInteraction, { capture: true, passive: true })
  window.addEventListener('keydown', onFirstInteraction, { capture: true, passive: true })
}

export function playPencilCheck(): void {
  try {
    const ctx = ensureAudioContext()
    if (ctx && gainNode && decodedBuffer) {
      const playNow = (): void => {
        if (!ctx || !gainNode || !decodedBuffer) return
        const source = ctx.createBufferSource()
        source.buffer = decodedBuffer
        source.connect(gainNode)
        source.start(0)
      }

      if (ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(playNow)
          .catch(() => {})
      } else {
        playNow()
      }
      return
    }

    // Fallback if buffer is still decoding on a super-early tick
    void loadDecodedBuffer().then((buf) => {
      if (buf && audioCtx && gainNode) {
        const source = audioCtx.createBufferSource()
        source.buffer = buf
        source.connect(gainNode)
        source.start(0)
      }
    })
  } catch {
    // Ignore audio errors
  }
}

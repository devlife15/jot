import pencilCheckUrl from '@resources/pencil-check.mp3'

let audioPool: HTMLAudioElement[] = []
let poolIndex = 0
const POOL_SIZE = 3

function getAudioPool(): HTMLAudioElement[] {
  if (audioPool.length === 0 && typeof Audio !== 'undefined') {
    audioPool = Array.from({ length: POOL_SIZE }, () => {
      const audio = new Audio(pencilCheckUrl)
      audio.preload = 'auto'
      audio.volume = 0.65
      return audio
    })
  }
  return audioPool
}

export function playPencilCheck(): void {
  try {
    const pool = getAudioPool()
    if (pool.length === 0) return
    const audio = pool[poolIndex % pool.length]
    poolIndex += 1
    audio.currentTime = 0
    void audio.play().catch(() => {
      // Ignore autoplay/device audio rejections gracefully
    })
  } catch {
    // Ignore audio errors
  }
}

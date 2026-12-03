type SocialSoundKey =
  | 'panelOpen'
  | 'friendConnected'
  | 'friendRequestReceived'
  | 'friendRequestSent'
  | 'friendRequestAccepted'
  | 'friendActionError'
  | 'friendRemoved'
  | 'confirmAction'
  | 'denyAction'

const soundFiles: Record<SocialSoundKey, string> = {
  panelOpen: 'opensocialpanelgeneralbutton.mp3',
  friendConnected: 'friendconnected.mp3',
  friendRequestReceived: 'friendrequestreceived.mp3',
  friendRequestSent: 'friendrequestsent.mp3',
  friendRequestAccepted: 'friendrequestaccepted.mp3',
  friendActionError: 'friendrequesterrororactionfailed.mp3',
  friendRemoved: 'friendremoved.mp3',
  confirmAction: 'acceptconfirmmodal.mp3',
  denyAction: 'deniedcancel.mp3'
}

const soundVolumes: Record<SocialSoundKey, number> = {
  panelOpen: 0.28,
  friendConnected: 0.32,
  friendRequestReceived: 0.34,
  friendRequestSent: 0.3,
  friendRequestAccepted: 0.3,
  friendActionError: 0.26,
  friendRemoved: 0.28,
  confirmAction: 0.24,
  denyAction: 0.22
}

const audioUrlCache = new Map<SocialSoundKey, Promise<string | null>>()
const audioBufferCache = new Map<SocialSoundKey, Promise<AudioBuffer | null>>()
const activePlayers = new Set<HTMLAudioElement>()
let audioContext: AudioContext | null = null
let unlockListenersInstalled = false

async function getAudioUrl(key: SocialSoundKey): Promise<string | null> {
  let urlPromise = audioUrlCache.get(key)
  if (!urlPromise) {
    urlPromise = window.api.getSfxUrl(soundFiles[key])
    audioUrlCache.set(key, urlPromise)
  }

  return await urlPromise
}

function getAudioContext(): AudioContext | null {
  if (audioContext) {
    return audioContext
  }

  const AudioContextCtor =
    window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext

  if (!AudioContextCtor) return null

  audioContext = new AudioContextCtor()
  return audioContext
}

async function resumeAudioContext(): Promise<boolean> {
  const context = getAudioContext()
  if (!context) return false

  if (context.state === 'suspended') {
    await context.resume()
  }

  return context.state === 'running'
}

async function getAudioBuffer(key: SocialSoundKey): Promise<AudioBuffer | null> {
  let bufferPromise = audioBufferCache.get(key)
  if (!bufferPromise) {
    bufferPromise = (async () => {
      const [url, context] = await Promise.all([getAudioUrl(key), Promise.resolve(getAudioContext())])
      if (!url || !context) return null

      const response = await fetch(url)
      if (!response.ok) return null

      const data = await response.arrayBuffer()
      return await context.decodeAudioData(data.slice(0))
    })()

    audioBufferCache.set(key, bufferPromise)
  }

  return await bufferPromise
}

function cleanupPlayer(player: HTMLAudioElement): void {
  activePlayers.delete(player)
  player.src = ''
}

function installSoundUnlockListeners(): void {
  if (unlockListenersInstalled) return
  unlockListenersInstalled = true

  const unlock = () => {
    void resumeAudioContext()
  }

  window.addEventListener('pointerdown', unlock, { passive: true })
  window.addEventListener('keydown', unlock)
  window.addEventListener('focus', unlock)
}

export function primeSocialSounds(): void {
  installSoundUnlockListeners()

  void Promise.all(
    (Object.keys(soundFiles) as SocialSoundKey[]).map(async (key) => {
      await getAudioBuffer(key)
    })
  )
}

let socialSoundEnabled = true
let socialSoundVolume = 1

export function setSocialSoundConfig(config: { enabled?: boolean; volume?: number }): void {
  if (typeof config.enabled === 'boolean') {
    socialSoundEnabled = config.enabled
  }
  if (typeof config.volume === 'number' && Number.isFinite(config.volume)) {
    const normalized = config.volume > 1 ? config.volume / 100 : config.volume
    socialSoundVolume = Math.max(0, Math.min(1, normalized))
  }
}

export function getSocialSoundConfig(): { enabled: boolean; volume: number } {
  return {
    enabled: socialSoundEnabled,
    volume: Math.round(socialSoundVolume * 100)
  }
}

async function playFallbackAudio(key: SocialSoundKey): Promise<void> {
  if (!socialSoundEnabled || socialSoundVolume <= 0) return
  const url = await getAudioUrl(key)
  if (!url) return

  const player = new Audio(url)
  player.preload = 'auto'
  player.volume = Math.max(0, Math.min(1, soundVolumes[key] * socialSoundVolume))
  player.currentTime = 0
  activePlayers.add(player)
  player.addEventListener('ended', () => cleanupPlayer(player), { once: true })
  player.addEventListener('error', () => cleanupPlayer(player), { once: true })
  await player.play()
}

export async function playSocialSound(key: SocialSoundKey): Promise<void> {
  if (!socialSoundEnabled || socialSoundVolume <= 0) return
  try {
    installSoundUnlockListeners()

    const [contextReady, buffer] = await Promise.all([resumeAudioContext(), getAudioBuffer(key)])
    const context = getAudioContext()

    if (!contextReady || !buffer || !context) {
      await playFallbackAudio(key)
      return
    }

    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = buffer
    gain.gain.value = Math.max(0, Math.min(1, soundVolumes[key] * socialSoundVolume))
    source.connect(gain)
    gain.connect(context.destination)
    source.start(0)
  } catch {
    // Silent on purpose: UI sounds should never break the launcher.
  }
}

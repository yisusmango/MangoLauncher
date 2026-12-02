export type P2pSignalType = 'offer' | 'answer' | 'ice' | 'close' | 'error'

export interface P2pSignalPayload {
  fromUserId: number
  fromUsername: string
  tunnelId: string
  signalType: P2pSignalType
  data: unknown
}

export interface GuestTunnelState {
  tunnelId: string
  hostUserId: number
  hostUsername: string
  localPort: number
  status: 'connecting' | 'connected' | 'error'
  errorMessage?: string
  mcVersion?: string | null
  loader?: string | null
}

type SendSignalFn = (payload: {
  targetUserId: number
  tunnelId: string
  signalType: P2pSignalType
  data?: unknown
}) => void

const FRAME_OPEN = 0
const FRAME_DATA = 1
const FRAME_CLOSE = 2
const MAX_CHUNK_SIZE = 16 * 1024

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' }
]

interface ManagedPeer {
  tunnelId: string
  role: 'guest' | 'host'
  peerUserId: number
  peerUsername: string
  pc: RTCPeerConnection
  dc: RTCDataChannel | null
  pendingIce: RTCIceCandidateInit[]
  remoteDescriptionSet: boolean
  remoteIceCount: number
  lanPort?: number
  localPort?: number
  connectTimeout?: number
  sendSignal: SendSignalFn
  onGuestState?: (state: GuestTunnelState | null) => void
}

function encodeFrame(type: number, connId: number, payload?: Uint8Array): ArrayBuffer {
  const payloadLength = payload ? payload.byteLength : 0
  const raw = new ArrayBuffer(5 + payloadLength)
  const buffer = new Uint8Array(raw)
  buffer[0] = type
  buffer[1] = (connId >>> 24) & 0xff
  buffer[2] = (connId >>> 16) & 0xff
  buffer[3] = (connId >>> 8) & 0xff
  buffer[4] = connId & 0xff
  if (payload && payloadLength > 0) {
    buffer.set(payload, 5)
  }
  return raw
}

function decodeFrame(raw: ArrayBuffer): { type: number; connId: number; payload: Uint8Array } | null {
  if (raw.byteLength < 5) return null
  const bytes = new Uint8Array(raw)
  const type = bytes[0]
  const connId = ((bytes[1] << 24) | (bytes[2] << 16) | (bytes[3] << 8) | bytes[4]) >>> 0
  const payload = bytes.subarray(5)
  return { type, connId, payload }
}

export class MangoP2pManager {
  private peers = new Map<string, ManagedPeer>()
  private earlyIceByTunnel = new Map<string, RTCIceCandidateInit[]>()
  private tcpListenerInstalled = false
  private onHostCountChange?: (count: number) => void

  constructor(onHostCountChange?: (count: number) => void) {
    this.onHostCountChange = onHostCountChange
    this.installTcpListener()
  }

  private installTcpListener(): void {
    if (this.tcpListenerInstalled || typeof window === 'undefined' || !window.api?.onP2pTcpEvent) {
      return
    }
    this.tcpListenerInstalled = true

    window.api.onP2pTcpEvent((event) => {
      const peer = this.peers.get(event.tunnelId)
      if (!peer || !peer.dc || peer.dc.readyState !== 'open') return

      if (event.event === 'open') {
        peer.dc.send(encodeFrame(FRAME_OPEN, event.connId))
        return
      }

      if (event.event === 'close') {
        peer.dc.send(encodeFrame(FRAME_CLOSE, event.connId))
        return
      }

      if (event.event === 'data' && event.data) {
        const bytes = event.data instanceof Uint8Array ? event.data : new Uint8Array(event.data)
        for (let offset = 0; offset < bytes.byteLength; offset += MAX_CHUNK_SIZE) {
          const slice = bytes.subarray(offset, Math.min(offset + MAX_CHUNK_SIZE, bytes.byteLength))
          peer.dc.send(encodeFrame(FRAME_DATA, event.connId, slice))
        }
      }
    })
  }

  private notifyHostCount(): void {
    let count = 0
    for (const peer of this.peers.values()) {
      if (peer.role === 'host') count += 1
    }
    this.onHostCountChange?.(count)
  }

  private attachDataChannel(peer: ManagedPeer, dc: RTCDataChannel): void {
    peer.dc = dc
    dc.binaryType = 'arraybuffer'

    dc.onopen = () => {
      if (peer.connectTimeout !== undefined) {
        window.clearTimeout(peer.connectTimeout)
        peer.connectTimeout = undefined
      }
      if (peer.role === 'guest' && peer.localPort) {
        peer.onGuestState?.({
          tunnelId: peer.tunnelId,
          hostUserId: peer.peerUserId,
          hostUsername: peer.peerUsername,
          localPort: peer.localPort,
          status: 'connected'
        })
      }
    }

    dc.onmessage = (messageEvent) => {
      if (!(messageEvent.data instanceof ArrayBuffer)) return
      const frame = decodeFrame(messageEvent.data)
      if (!frame) return

      if (frame.type === FRAME_OPEN) {
        if (peer.role === 'host' && peer.lanPort) {
          window.api.p2pHostOpen({
            tunnelId: peer.tunnelId,
            connId: frame.connId,
            lanPort: peer.lanPort
          })
        }
        return
      }

      if (frame.type === FRAME_DATA) {
        window.api.p2pTcpWrite({
          tunnelId: peer.tunnelId,
          connId: frame.connId,
          data: frame.payload
        })
        return
      }

      if (frame.type === FRAME_CLOSE) {
        window.api.p2pTcpCloseConn({
          tunnelId: peer.tunnelId,
          connId: frame.connId
        })
      }
    }

    dc.onclose = () => {
      this.closeTunnel(peer.tunnelId, false)
    }
  }

  async connectAsGuest(options: {
    tunnelId: string
    hostUserId: number
    hostUsername: string
    mcVersion?: string | null
    loader?: string | null
    sendSignal: SendSignalFn
    onStateChange: (state: GuestTunnelState | null) => void
  }): Promise<number> {
    this.installTcpListener()

    for (const existing of Array.from(this.peers.values())) {
      if (existing.role === 'guest') {
        this.closeTunnel(existing.tunnelId, true)
      }
    }

    const { port } = await window.api.p2pStartGuestProxy(options.tunnelId)
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })

    const peer: ManagedPeer = {
      tunnelId: options.tunnelId,
      role: 'guest',
      peerUserId: options.hostUserId,
      peerUsername: options.hostUsername,
      pc,
      dc: null,
      pendingIce: [],
      remoteDescriptionSet: false,
      remoteIceCount: 0,
      localPort: port,
      sendSignal: options.sendSignal,
      onGuestState: (next) => {
        if (!next) {
          options.onStateChange(null)
          return
        }
        options.onStateChange({
          ...next,
          mcVersion: options.mcVersion ?? null,
          loader: options.loader ?? null
        })
      }
    }

    this.peers.set(options.tunnelId, peer)

    peer.onGuestState?.({
      tunnelId: options.tunnelId,
      hostUserId: options.hostUserId,
      hostUsername: options.hostUsername,
      localPort: port,
      status: 'connecting'
    })

    let offerSent = false
    const localIceQueue: RTCIceCandidateInit[] = []

    pc.onicecandidate = (event) => {
      if (!event.candidate) return
      const candidateJson = event.candidate.toJSON()
      if (!offerSent) {
        localIceQueue.push(candidateJson)
        return
      }
      options.sendSignal({
        targetUserId: options.hostUserId,
        tunnelId: options.tunnelId,
        signalType: 'ice',
        data: candidateJson
      })
    }

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        peer.onGuestState?.({
          tunnelId: options.tunnelId,
          hostUserId: options.hostUserId,
          hostUsername: options.hostUsername,
          localPort: port,
          status: 'error',
          errorMessage: 'No se pudo establecer conexion P2P directa (NAT estricto). Prueba usar e4mc.'
        })
        this.closeTunnel(options.tunnelId, true, true)
      }
    }

    peer.connectTimeout = window.setTimeout(() => {
      if (peer.dc?.readyState === 'open') return
      const reason = !peer.remoteDescriptionSet
        ? 'El anfitrion no respondio a la senal P2P (sin answer). Verifica que el servidor social este actualizado y ambos sigan conectados.'
        : `El anfitrion respondio, pero la red/firewall bloqueo la conexion P2P (ICE: ${pc.iceConnectionState}, candidatos remotos: ${peer.remoteIceCount}). Prueba instalar e4mc.`
      peer.onGuestState?.({
        tunnelId: options.tunnelId,
        hostUserId: options.hostUserId,
        hostUsername: options.hostUsername,
        localPort: port,
        status: 'error',
        errorMessage: reason
      })
      this.closeTunnel(options.tunnelId, true, true)
    }, 15_000)

    const dc = pc.createDataChannel('minecraft', { ordered: true })
    this.attachDataChannel(peer, dc)

    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)

    options.sendSignal({
      targetUserId: options.hostUserId,
      tunnelId: options.tunnelId,
      signalType: 'offer',
      data: { type: offer.type, sdp: offer.sdp }
    })
    offerSent = true

    for (const candidate of localIceQueue) {
      options.sendSignal({
        targetUserId: options.hostUserId,
        tunnelId: options.tunnelId,
        signalType: 'ice',
        data: candidate
      })
    }
    localIceQueue.length = 0

    return port
  }

  async handleIncomingSignal(options: {
    signal: P2pSignalPayload
    getLanPort: () => number | null
    sendSignal: SendSignalFn
  }): Promise<void> {
    this.installTcpListener()
    const { signal, getLanPort, sendSignal } = options

    if (signal.signalType === 'close') {
      this.closeTunnel(signal.tunnelId, false)
      return
    }

    if (signal.signalType === 'error') {
      const peer = this.peers.get(signal.tunnelId)
      if (peer?.role === 'guest' && peer.localPort) {
        const message = typeof signal.data === 'string' ? signal.data : 'El anfitrion cerro el mundo LAN.'
        peer.onGuestState?.({
          tunnelId: peer.tunnelId,
          hostUserId: peer.peerUserId,
          hostUsername: peer.peerUsername,
          localPort: peer.localPort,
          status: 'error',
          errorMessage: message
        })
      }
      this.closeTunnel(signal.tunnelId, false, true)
      return
    }

    if (signal.signalType === 'offer') {
      const lanPort = getLanPort()
      if (!lanPort) {
        this.earlyIceByTunnel.delete(signal.tunnelId)
        sendSignal({
          targetUserId: signal.fromUserId,
          tunnelId: signal.tunnelId,
          signalType: 'error',
          data: 'El anfitrion ya no tiene un mundo LAN abierto.'
        })
        return
      }

      const queuedEarlyIce = this.earlyIceByTunnel.get(signal.tunnelId) ?? []
      this.earlyIceByTunnel.delete(signal.tunnelId)

      this.closeTunnel(signal.tunnelId, false)

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
      const peer: ManagedPeer = {
        tunnelId: signal.tunnelId,
        role: 'host',
        peerUserId: signal.fromUserId,
        peerUsername: signal.fromUsername,
        pc,
        dc: null,
        pendingIce: [...queuedEarlyIce],
        remoteDescriptionSet: false,
        remoteIceCount: queuedEarlyIce.length,
        lanPort,
        sendSignal
      }

      this.peers.set(signal.tunnelId, peer)
      this.notifyHostCount()

      let answerSent = false
      const localIceQueue: RTCIceCandidateInit[] = []

      pc.onicecandidate = (event) => {
        if (!event.candidate) return
        const candidateJson = event.candidate.toJSON()
        if (!answerSent) {
          localIceQueue.push(candidateJson)
          return
        }
        sendSignal({
          targetUserId: signal.fromUserId,
          tunnelId: signal.tunnelId,
          signalType: 'ice',
          data: candidateJson
        })
      }

      pc.ondatachannel = (event) => {
        this.attachDataChannel(peer, event.channel)
      }

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          this.closeTunnel(signal.tunnelId, false)
        }
      }

      await pc.setRemoteDescription(new RTCSessionDescription(signal.data as RTCSessionDescriptionInit))
      peer.remoteDescriptionSet = true

      for (const candidate of peer.pendingIce) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
      }
      peer.pendingIce = []

      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)

      sendSignal({
        targetUserId: signal.fromUserId,
        tunnelId: signal.tunnelId,
        signalType: 'answer',
        data: { type: answer.type, sdp: answer.sdp }
      })
      answerSent = true

      for (const candidate of localIceQueue) {
        sendSignal({
          targetUserId: signal.fromUserId,
          tunnelId: signal.tunnelId,
          signalType: 'ice',
          data: candidate
        })
      }
      localIceQueue.length = 0
      return
    }

    const peer = this.peers.get(signal.tunnelId)
    if (!peer) {
      if (signal.signalType === 'ice' && signal.data) {
        const list = this.earlyIceByTunnel.get(signal.tunnelId) ?? []
        if (list.length < 64) {
          list.push(signal.data as RTCIceCandidateInit)
          this.earlyIceByTunnel.set(signal.tunnelId, list)
        }
      }
      return
    }

    if (signal.signalType === 'answer') {
      await peer.pc.setRemoteDescription(new RTCSessionDescription(signal.data as RTCSessionDescriptionInit))
      peer.remoteDescriptionSet = true
      for (const candidate of peer.pendingIce) {
        await peer.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
      }
      peer.pendingIce = []
      return
    }

    if (signal.signalType === 'ice' && signal.data) {
      peer.remoteIceCount += 1
      const candidate = signal.data as RTCIceCandidateInit
      if (peer.remoteDescriptionSet) {
        await peer.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
      } else {
        peer.pendingIce.push(candidate)
      }
    }
  }

  closeTunnel(tunnelId: string, notifyRemote = true, keepGuestErrorState = false): void {
    this.earlyIceByTunnel.delete(tunnelId)
    const peer = this.peers.get(tunnelId)
    if (!peer) return

    if (peer.connectTimeout !== undefined) {
      window.clearTimeout(peer.connectTimeout)
      peer.connectTimeout = undefined
    }

    this.peers.delete(tunnelId)

    if (notifyRemote) {
      peer.sendSignal({
        targetUserId: peer.peerUserId,
        tunnelId,
        signalType: 'close'
      })
    }

    try {
      peer.dc?.close()
    } catch {
      // Ignore
    }
    try {
      peer.pc.close()
    } catch {
      // Ignore
    }

    window.api.p2pCloseTunnel(tunnelId)

    if (peer.role === 'guest' && !keepGuestErrorState) {
      peer.onGuestState?.(null)
    }

    if (peer.role === 'host') {
      this.notifyHostCount()
    }
  }

  closeAllHostTunnels(): void {
    for (const peer of Array.from(this.peers.values())) {
      if (peer.role === 'host') {
        this.closeTunnel(peer.tunnelId, true)
      }
    }
  }

  closeAll(): void {
    for (const tunnelId of Array.from(this.peers.keys())) {
      this.closeTunnel(tunnelId, true)
    }
  }
}

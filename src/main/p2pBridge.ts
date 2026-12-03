import type { IpcMain, WebContents } from 'electron'
import net from 'net'

interface GuestTunnel {
  server: net.Server
  sender: WebContents
  sockets: Map<number, net.Socket>
  nextConnId: number
}

interface HostTunnel {
  sender: WebContents
  sockets: Map<number, net.Socket>
}

const guestTunnels = new Map<string, GuestTunnel>()
const hostTunnels = new Map<string, HostTunnel>()
const MAX_HOST_TUNNELS = 12
const MAX_HOST_SOCKETS_PER_TUNNEL = 16

function sendTcpEvent(
  sender: WebContents,
  payload: {
    tunnelId: string
    connId: number
    event: 'open' | 'data' | 'close'
    data?: Uint8Array
  }
): void {
  if (sender.isDestroyed()) return
  sender.send('p2p-tcp-event', payload)
}

function getSocketForTunnel(tunnelId: string, connId: number): net.Socket | undefined {
  return guestTunnels.get(tunnelId)?.sockets.get(connId) ?? hostTunnels.get(tunnelId)?.sockets.get(connId)
}

export function closeP2pTunnel(tunnelId: string): void {
  const guest = guestTunnels.get(tunnelId)
  if (guest) {
    for (const socket of guest.sockets.values()) {
      socket.destroy()
    }
    guest.sockets.clear()
    try {
      guest.server.close()
    } catch {
      // Ignore already closed server
    }
    guestTunnels.delete(tunnelId)
  }

  const host = hostTunnels.get(tunnelId)
  if (host) {
    for (const socket of host.sockets.values()) {
      socket.destroy()
    }
    host.sockets.clear()
    hostTunnels.delete(tunnelId)
  }
}

export function closeAllP2pTunnels(): void {
  for (const tunnelId of Array.from(guestTunnels.keys())) {
    closeP2pTunnel(tunnelId)
  }
  for (const tunnelId of Array.from(hostTunnels.keys())) {
    closeP2pTunnel(tunnelId)
  }
}

export function registerP2pIpcHandlers(ipcMain: IpcMain): void {
  ipcMain.handle('p2p-start-guest-proxy', async (event, tunnelId: string): Promise<{ port: number }> => {
    closeP2pTunnel(tunnelId)

    return await new Promise<{ port: number }>((resolve, reject) => {
      const tunnel: GuestTunnel = {
        server: net.createServer(),
        sender: event.sender,
        sockets: new Map<number, net.Socket>(),
        nextConnId: 1
      }

      tunnel.server.on('connection', (socket) => {
        const connId = tunnel.nextConnId++
        socket.setNoDelay(true)
        tunnel.sockets.set(connId, socket)

        sendTcpEvent(tunnel.sender, { tunnelId, connId, event: 'open' })

        socket.on('data', (chunk) => {
          sendTcpEvent(tunnel.sender, {
            tunnelId,
            connId,
            event: 'data',
            data: new Uint8Array(chunk)
          })
        })

        const handleEnd = () => {
          if (!tunnel.sockets.has(connId)) return
          tunnel.sockets.delete(connId)
          sendTcpEvent(tunnel.sender, { tunnelId, connId, event: 'close' })
        }

        socket.on('close', handleEnd)
        socket.on('error', handleEnd)
      })

      tunnel.server.once('error', (error) => {
        closeP2pTunnel(tunnelId)
        reject(error)
      })

      tunnel.server.listen(0, '127.0.0.1', () => {
        const address = tunnel.server.address()
        if (!address || typeof address === 'string') {
          closeP2pTunnel(tunnelId)
          reject(new Error('No se pudo asignar un puerto local para el tunel P2P.'))
          return
        }

        guestTunnels.set(tunnelId, tunnel)
        resolve({ port: address.port })
      })
    })
  })

  ipcMain.on(
    'p2p-host-open',
    (event, payload: { tunnelId: string; connId: number; lanPort: number }) => {
      const { tunnelId, connId, lanPort } = payload
      if (!tunnelId || !Number.isInteger(connId) || !Number.isInteger(lanPort) || lanPort < 1 || lanPort > 65535) {
        return
      }

      let tunnel = hostTunnels.get(tunnelId)
      if (!tunnel) {
        if (hostTunnels.size >= MAX_HOST_TUNNELS) {
          sendTcpEvent(event.sender, { tunnelId, connId, event: 'close' })
          return
        }
        tunnel = {
          sender: event.sender,
          sockets: new Map<number, net.Socket>()
        }
        hostTunnels.set(tunnelId, tunnel)
      }

      const existing = tunnel.sockets.get(connId)
      if (existing) {
        existing.destroy()
        tunnel.sockets.delete(connId)
      }

      if (tunnel.sockets.size >= MAX_HOST_SOCKETS_PER_TUNNEL) {
        sendTcpEvent(tunnel.sender, { tunnelId, connId, event: 'close' })
        return
      }

      const socket = net.createConnection({ host: '127.0.0.1', port: lanPort })
      socket.setNoDelay(true)
      tunnel.sockets.set(connId, socket)

      socket.on('data', (chunk) => {
        sendTcpEvent(tunnel!.sender, {
          tunnelId,
          connId,
          event: 'data',
          data: new Uint8Array(chunk)
        })
      })

      const handleEnd = () => {
        if (!tunnel?.sockets.has(connId)) return
        tunnel.sockets.delete(connId)
        sendTcpEvent(tunnel.sender, { tunnelId, connId, event: 'close' })
      }

      socket.on('close', handleEnd)
      socket.on('error', handleEnd)
    }
  )

  ipcMain.on('p2p-tcp-write', (_event, payload: { tunnelId: string; connId: number; data: Uint8Array }) => {
    const socket = getSocketForTunnel(payload.tunnelId, payload.connId)
    if (!socket || socket.destroyed) return
    try {
      socket.write(Buffer.from(payload.data))
    } catch {
      socket.destroy()
    }
  })

  ipcMain.on('p2p-tcp-close-conn', (_event, payload: { tunnelId: string; connId: number }) => {
    const guest = guestTunnels.get(payload.tunnelId)
    if (guest) {
      const socket = guest.sockets.get(payload.connId)
      if (socket) {
        guest.sockets.delete(payload.connId)
        socket.destroy()
      }
    }

    const host = hostTunnels.get(payload.tunnelId)
    if (host) {
      const socket = host.sockets.get(payload.connId)
      if (socket) {
        host.sockets.delete(payload.connId)
        socket.destroy()
      }
    }
  })

  ipcMain.on('p2p-close-tunnel', (_event, tunnelId: string) => {
    closeP2pTunnel(tunnelId)
  })
}

export type ServerAddress = { ip: string; port: string; baseUrl: string }

export function parseServerAddress(ip: string, port: string): ServerAddress | null {
  const octets = ip.split('.')
  if (octets.length !== 4 || !octets.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)) {
    return null
  }
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) return null

  const normalizedPort = String(Number(port))
  return { ip, port: normalizedPort, baseUrl: `http://${ip}:${normalizedPort}` }
}

export function readServerInputs(storagePrefix: string) {
  return {
    ip: localStorage.getItem(`${storagePrefix}server-ip`) ?? '127.0.0.1',
    port: localStorage.getItem(`${storagePrefix}server-port`) ?? '3001',
  }
}

export function readServerAddress(storagePrefix = '') {
  const { ip, port } = readServerInputs(storagePrefix)
  return parseServerAddress(ip, port)
}

export function writeServerAddress(storagePrefix: string, address: ServerAddress) {
  localStorage.setItem(`${storagePrefix}server-ip`, address.ip)
  localStorage.setItem(`${storagePrefix}server-port`, address.port)
}

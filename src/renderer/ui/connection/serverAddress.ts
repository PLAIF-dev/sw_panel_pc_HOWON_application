export type ServerAddress = { ip: string; port: string; baseUrl: string }

export function validIp(ip: string) {
  const octets = ip.split('.')
  return octets.length === 4 && octets.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
}

export function validPort(port: string) {
  return /^\d{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535
}

export function parseServerAddress(ip: string, port: string): ServerAddress | null {
  if (!validIp(ip) || !validPort(port)) return null

  const normalizedPort = String(Number(port))
  return { ip, port: normalizedPort, baseUrl: `http://${ip}:${normalizedPort}` }
}

const defaultServerInputs = { ip: '192.168.7.146', port: '3001' }

export function readServerInputs(storagePrefix: string) {
  const ip = localStorage.getItem(`${storagePrefix}server-ip`)
  const port = localStorage.getItem(`${storagePrefix}server-port`)
  const savedWithNewDefault = localStorage.getItem(`${storagePrefix}server-address-v2`) === 'true'
  if (!savedWithNewDefault && ip === '127.0.0.1' && (port === null || port === '3001')) {
    return defaultServerInputs
  }
  return { ip: ip ?? defaultServerInputs.ip, port: port ?? defaultServerInputs.port }
}

export function readServerAddress(storagePrefix = '') {
  const { ip, port } = readServerInputs(storagePrefix)
  return parseServerAddress(ip, port)
}

export function writeServerAddress(storagePrefix: string, address: ServerAddress) {
  localStorage.setItem(`${storagePrefix}server-ip`, address.ip)
  localStorage.setItem(`${storagePrefix}server-port`, address.port)
  localStorage.setItem(`${storagePrefix}server-address-v2`, 'true')
}

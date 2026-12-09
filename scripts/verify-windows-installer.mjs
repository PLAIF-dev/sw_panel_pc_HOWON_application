import { Buffer } from 'node:buffer'
import { execFile } from 'node:child_process'
import console from 'node:console'
import { rename } from 'node:fs/promises'
import { basename } from 'node:path'
import { promisify } from 'node:util'
import { crc32 } from 'node:zlib'
import sevenZip from '7zip-bin-full'

const extract = promisify(execFile)
const nsisSignature = Buffer.from('efbeadde4e756c6c736f6674496e7374', 'hex')
const headerSize = 28
const sectorSize = 512
const flagUninstall = 1
const flagNoCrc = 4
const flagForceCrc = 8

function verifyUninstaller(data) {
  if (data.length < 2 || data.readUInt16LE(0) !== 0x5a4d) {
    throw new Error('Embedded uninstaller is not a Windows EXE.')
  }

  // Match the NSIS loader's header alignment and CRC range, including the executable's icon resources.
  for (let offset = sectorSize; offset + headerSize <= data.length; offset += sectorSize) {
    if (!data.subarray(offset + 4, offset + 4 + nsisSignature.length).equals(nsisSignature)) continue

    const flags = data.readUInt32LE(offset)
    if (!(flags & flagUninstall)) throw new Error('Embedded EXE is not an NSIS uninstaller.')
    if ((flags & flagNoCrc) && !(flags & flagForceCrc)) throw new Error('NSIS uninstaller has CRC checks disabled.')

    const length = data.readUInt32LE(offset + 24)
    if (length < headerSize + 4 || length > data.length - offset) {
      throw new Error('NSIS uninstaller data length is invalid.')
    }

    const checksumOffset = offset + length - 4
    const expected = data.readUInt32LE(checksumOffset)
    const actual = crc32(data.subarray(sectorSize, checksumOffset))
    if (actual !== expected) {
      throw new Error(`NSIS uninstaller CRC mismatch (expected ${expected.toString(16)}, got ${actual.toString(16)}).`)
    }
    return
  }

  throw new Error('NSIS uninstaller header is missing.')
}

export async function verifyWindowsInstaller(file, productFilename) {
  const entry = `$R0/Uninstall ${productFilename}.exe`
  const { stdout } = await extract(sevenZip.path7z, ['x', '-so', '-tNsis', '--', file, entry], { encoding: 'buffer' })
  if (!stdout.length) throw new Error(`Installer is missing ${entry}.`)
  verifyUninstaller(stdout)
}

export default async function artifactBuildCompleted({ file, target, packager }) {
  if (target?.name !== 'nsis' || !file?.endsWith('.exe')) return

  try {
    await verifyWindowsInstaller(file, packager.appInfo.productFilename)
  } catch (error) {
    const invalidFile = `${file}.${Date.now()}.invalid`
    await rename(file, invalidFile)
    throw new Error(`Windows installer verification failed. Renamed ${basename(invalidFile)}. ${error.message}`, { cause: error })
  }

  console.info(`Verified embedded NSIS uninstaller CRC in ${basename(file)}.`)
}

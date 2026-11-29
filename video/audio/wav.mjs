// Minimal 16-bit PCM WAV writer for Float32 channel arrays (values clamped to [-1, 1]).
import { writeFileSync } from 'node:fs'

export function writeWav(file, channels, sampleRate) {
  const frames = channels[0].length
  const blockAlign = channels.length * 2
  const buffer = Buffer.alloc(44 + frames * blockAlign)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + frames * blockAlign, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(channels.length, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(sampleRate * blockAlign, 28)
  buffer.writeUInt16LE(blockAlign, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(frames * blockAlign, 40)
  let offset = 44
  for (let i = 0; i < frames; i++) {
    for (const ch of channels) {
      const v = Math.max(-1, Math.min(1, ch[i]))
      buffer.writeInt16LE(Math.round(v * 32767), offset)
      offset += 2
    }
  }
  writeFileSync(file, buffer)
}

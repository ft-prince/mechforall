// Shared: bundle the Remotion project once and pick the composition.
import { bundle } from '@remotion/bundler'
import { selectComposition } from '@remotion/renderer'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const VIDEO_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
export const COMPOSITION = 'MechForAllDemo'

export async function prepare() {
  const serveUrl = await bundle({ entryPoint: join(VIDEO_DIR, 'src', 'index.ts'), publicDir: join(VIDEO_DIR, 'public') })
  const composition = await selectComposition({ serveUrl, id: COMPOSITION })
  return { serveUrl, composition }
}

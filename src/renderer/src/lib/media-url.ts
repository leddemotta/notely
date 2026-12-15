import type { MediaFile } from '@shared/schemas/media'
import { ASSET_PROTOCOL } from '@shared/constants/storage'

/** `notely-asset://media/<sourceId>/<relative path>`; main serves images, videos and PDFs only. */
export function mediaFileUrl(file: MediaFile): string {
  const path = file.relativePath.split('/').map(encodeURIComponent).join('/')
  return `${ASSET_PROTOCOL}://media/${file.sourceId}/${path}`
}

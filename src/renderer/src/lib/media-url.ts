import type { MediaFile } from '@shared/schemas/media'
import { ASSET_PROTOCOL } from '@shared/constants/storage'

/** `notely-asset://media/<sourceId>/<relative path>`; main serves images, videos and PDFs only. */
export function mediaFileUrl(file: MediaFile): string {
  const path = file.relativePath.split('/').map(encodeURIComponent).join('/')
  return `${ASSET_PROTOCOL}://media/${file.sourceId}/${path}`
}

/** Thumbnail sizes (longest side, px) the main process makes; see `asset-protocol.ts`. */
export type MediaThumbnailSize = 128 | 256 | 512

/**
 * A small preview of an image or video made by Windows, so tiles do not decode whole files. The
 * modification time keeps a replaced file from showing its old thumbnail.
 */
export function mediaThumbnailUrl(file: MediaFile, size: MediaThumbnailSize): string {
  return `${mediaFileUrl(file)}?thumb=${size}&v=${file.modifiedAt}`
}

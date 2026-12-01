import type { MediaGroup } from '@shared/utils/media'
import type { MessageKey } from '@/i18n'

export const MEDIA_GROUP_KEYS: Record<MediaGroup, MessageKey> = {
  image: 'media.group.image',
  video: 'media.group.video',
  audio: 'media.group.audio',
  pdf: 'media.group.pdf',
  document: 'media.group.document',
  design: 'media.group.design'
}

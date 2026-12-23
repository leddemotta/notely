import { describe, expect, it } from 'vitest'
import { isVideoFile, noteVideoOf, parseWebVideo } from '@shared/utils/note-video'

describe('note videos', () => {
  it('recognises YouTube links in their usual forms', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtube.com/watch?v=dQw4w9WgXcQ&list=PL123',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
    ]) {
      expect(parseWebVideo(url), url).toMatchObject({
        provider: 'youtube',
        id: 'dQw4w9WgXcQ',
        embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
      })
    }
  })

  it('keeps the start time and uses the privacy-enhanced players', () => {
    expect(parseWebVideo('https://youtu.be/dQw4w9WgXcQ?t=1m30s')).toMatchObject({
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90',
      watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s'
    })
    expect(parseWebVideo('https://vimeo.com/76979871')).toEqual({
      provider: 'vimeo',
      id: '76979871',
      embedUrl: 'https://player.vimeo.com/video/76979871?dnt=1',
      watchUrl: 'https://vimeo.com/76979871'
    })
    expect(parseWebVideo('https://player.vimeo.com/video/76979871')?.id).toBe('76979871')
  })

  it('rejects other sites, bad ids and non-web schemes', () => {
    for (const url of [
      'https://example.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=short',
      'https://www.youtube.com/channel/UC123',
      'https://vimeo.com/channels/staffpicks',
      'javascript:alert(1)',
      'not a url'
    ]) {
      expect(parseWebVideo(url), url).toBeNull()
    }
  })

  it('tells video files from images by extension', () => {
    expect(isVideoFile('../assets/clip.mp4')).toBe(true)
    expect(isVideoFile('../assets/My%20clip.MOV')).toBe(true)
    expect(isVideoFile('file:///D:/Videos/trip.webm?x=1')).toBe(true)
    expect(isVideoFile('../assets/logo.png')).toBe(false)
    expect(isVideoFile('../assets/old.avi')).toBe(false)
    expect(isVideoFile('https://example.com/clip.mp4')).toBe(false)
    expect(noteVideoOf('../assets/clip.mp4')).toEqual({ kind: 'file', src: '../assets/clip.mp4' })
    expect(noteVideoOf('https://youtu.be/dQw4w9WgXcQ')?.kind).toBe('web')
    expect(noteVideoOf('../assets/logo.png')).toBeNull()
  })
})

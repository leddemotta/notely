import { describe, expect, it, vi } from 'vitest'
import type { IpcMainInvokeEvent } from 'electron'
import { createIpcHandler, IpcHandlerError } from '@main/ipc/create-handler'
import { isTrustedSender } from '@main/security/sender'
import { DEFAULT_SETTINGS } from '@shared/schemas/settings'

const origins = () => ({
  devServerUrl: 'http://localhost:5173',
  rendererFile: 'C:\\app\\out\\renderer\\index.html',
  trustedWebContentsIds: new Set([1])
})

function fakeEvent(frameUrl: string, webContentsId = 1, isMainFrame = true): IpcMainInvokeEvent {
  return {
    sender: { id: webContentsId },
    senderFrame: { url: frameUrl, parent: isMainFrame ? null : {} }
  } as unknown as IpcMainInvokeEvent
}

describe('isTrustedSender', () => {
  const trusted = origins()
  it('accepts the dev server main frame', () => {
    expect(
      isTrustedSender(
        { frameUrl: 'http://localhost:5173/#/tasks', isMainFrame: true, webContentsId: 1 },
        trusted
      )
    ).toBe(true)
  })
  it('accepts the packaged renderer file', () => {
    expect(
      isTrustedSender(
        {
          frameUrl: 'file:///C:/app/out/renderer/index.html#/projects',
          isMainFrame: true,
          webContentsId: 1
        },
        trusted
      )
    ).toBe(true)
  })
  it('rejects other origins, iframes, unknown windows and other files', () => {
    expect(
      isTrustedSender(
        { frameUrl: 'https://evil.example', isMainFrame: true, webContentsId: 1 },
        trusted
      )
    ).toBe(false)
    expect(
      isTrustedSender(
        { frameUrl: 'http://localhost:5173/', isMainFrame: false, webContentsId: 1 },
        trusted
      )
    ).toBe(false)
    expect(
      isTrustedSender(
        { frameUrl: 'http://localhost:5173/', isMainFrame: true, webContentsId: 2 },
        trusted
      )
    ).toBe(false)
    expect(
      isTrustedSender(
        { frameUrl: 'file:///C:/other/index.html', isMainFrame: true, webContentsId: 1 },
        trusted
      )
    ).toBe(false)
    expect(
      isTrustedSender({ frameUrl: undefined, isMainFrame: true, webContentsId: 1 }, trusted)
    ).toBe(false)
  })
})

describe('createIpcHandler', () => {
  it('rejects untrusted senders before touching the implementation', async () => {
    const implementation = vi.fn()
    const handler = createIpcHandler('settings:get', implementation, { origins })
    const result = await handler(fakeEvent('https://evil.example'), undefined)
    expect(result).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED_SENDER' } })
    expect(implementation).not.toHaveBeenCalled()
  })

  it('rejects invalid payloads with validation details', async () => {
    const implementation = vi.fn()
    const handler = createIpcHandler('settings:update', implementation, { origins })
    const result = await handler(fakeEvent('http://localhost:5173/'), {
      appearance: { theme: 'neon' }
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('VALIDATION_ERROR')
      expect(result.error.details).toEqual([expect.objectContaining({ path: 'appearance.theme' })])
    }
    expect(implementation).not.toHaveBeenCalled()
  })

  it('rejects payloads of the wrong shape for input-less channels', async () => {
    const handler = createIpcHandler('settings:get', () => DEFAULT_SETTINGS, { origins })
    const result = await handler(fakeEvent('http://localhost:5173/'), { unexpected: true })
    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } })
  })

  it('returns validated data on success', async () => {
    const handler = createIpcHandler('settings:get', () => DEFAULT_SETTINGS, { origins })
    const result = await handler(fakeEvent('http://localhost:5173/'), undefined)
    expect(result).toEqual({ ok: true, data: DEFAULT_SETTINGS })
  })

  it('maps handler errors to codes and hides internal error details', async () => {
    const onError = vi.fn()
    const forbidden = createIpcHandler(
      'shell:open-external',
      () => {
        throw new IpcHandlerError('FORBIDDEN', 'nope')
      },
      { origins, onError }
    )
    expect(await forbidden(fakeEvent('http://localhost:5173/'), 'https://example.com')).toEqual({
      ok: false,
      error: { code: 'FORBIDDEN', message: 'nope' }
    })

    const crashing = createIpcHandler(
      'shell:open-external',
      () => {
        throw new Error('secret stack details')
      },
      { origins, onError }
    )
    const result = await crashing(fakeEvent('http://localhost:5173/'), 'https://example.com')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('INTERNAL_ERROR')
      expect(result.error.message).not.toContain('secret')
    }
    expect(onError).toHaveBeenCalledTimes(2)
  })

  it('rejects responses that violate the output contract', async () => {
    const handler = createIpcHandler(
      'window:get-state',
      () =>
        ({ isMaximized: 'yes' }) as unknown as {
          isMaximized: boolean
          isFullScreen: boolean
          isFocused: boolean
        },
      { origins }
    )
    const result = await handler(fakeEvent('http://localhost:5173/'), undefined)
    expect(result).toMatchObject({ ok: false, error: { code: 'INTERNAL_ERROR' } })
  })

  it('validates window:edit-action payloads', async () => {
    const implementation = vi.fn()
    const handler = createIpcHandler('window:edit-action', implementation, { origins })
    const ok = await handler(fakeEvent('http://localhost:5173/'), 'pasteAndMatchStyle')
    expect(ok).toEqual({ ok: true, data: undefined })
    expect(implementation).toHaveBeenCalledWith('pasteAndMatchStyle', expect.anything())

    const bad = await handler(fakeEvent('http://localhost:5173/'), 'deleteEverything')
    expect(bad).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } })
  })

  it('validates quick-notes:transfer-to-note payloads', async () => {
    const implementation = vi.fn()
    const handler = createIpcHandler('quick-notes:transfer-to-note', implementation, { origins })
    const bad = await handler(fakeEvent('http://localhost:5173/'), {
      id: '',
      projectId: ''
    })
    expect(bad).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } })
    expect(implementation).not.toHaveBeenCalled()
  })
})

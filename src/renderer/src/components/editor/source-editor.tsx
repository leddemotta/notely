import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { EditorState, Compartment } from '@codemirror/state'
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  dropCursor,
  rectangularSelection,
  crosshairCursor
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { bracketMatching, indentOnInput, syntaxHighlighting } from '@codemirror/language'
import {
  highlightSelectionMatches,
  openSearchPanel,
  search,
  searchKeymap
} from '@codemirror/search'
import { notelyHighlightStyle } from './code-theme'

export interface SourceEditorHandle {
  focus: () => void
  openSearch: (replace?: boolean) => void
  getValue: () => string
  /** Types `text` at the cursor, replacing any selection. */
  insertText: (text: string) => void
  /** Measures the lines again after their font size changed from outside (zoom). */
  remeasure: () => void
}

export interface SourceEditorProps {
  value: string
  onChange: (value: string) => void
  readOnly?: boolean
  lineNumbers?: boolean
  wordWrap?: boolean
  /** Underline misspelled words (Settings › Editor › Spellcheck). */
  spellcheck?: boolean
  onSave?: () => void
  /** Accessible name of the text area. */
  label: string
}

/** CodeMirror 6 Markdown source editor. */
export const SourceEditor = forwardRef<SourceEditorHandle, SourceEditorProps>(function SourceEditor(
  {
    value,
    onChange,
    readOnly = false,
    lineNumbers: showLineNumbers = true,
    wordWrap = true,
    spellcheck = true,
    onSave,
    label
  },
  ref
) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const latest = useRef({ onChange, onSave })
  latest.current = { onChange, onSave }
  const compartments = useRef({
    readOnly: new Compartment(),
    lineNumbers: new Compartment(),
    wrap: new Compartment(),
    attributes: new Compartment()
  })
  const contentAttributes = (spell: boolean) =>
    EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: String(spell) })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const { readOnly: ro, lineNumbers: ln, wrap, attributes } = compartments.current
    const state = EditorState.create({
      doc: value,
      extensions: [
        ln.of(showLineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : []),
        wrap.of(wordWrap ? EditorView.lineWrapping : []),
        ro.of(EditorState.readOnly.of(readOnly)),
        history(),
        drawSelection(),
        dropCursor(),
        rectangularSelection(),
        crosshairCursor(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        bracketMatching(),
        indentOnInput(),
        syntaxHighlighting(notelyHighlightStyle),
        attributes.of(contentAttributes(spellcheck)),
        search({ top: true }),
        markdown({ base: markdownLanguage, codeLanguages: languages }),
        keymap.of([
          {
            key: 'Mod-s',
            run: () => {
              latest.current.onSave?.()
              return true
            }
          },
          { key: 'Mod-h', run: (view) => openSearchPanel(view) },
          ...searchKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          indentWithTab
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) latest.current.onChange(update.state.doc.toString())
        })
      ]
    })
    const view = new EditorView({ state, parent: host })
    viewRef.current = view
    return () => {
      view.destroy()
      viewRef.current = null
    }
    // Initial document only; later values are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const current = view.state.doc.toString()
    if (current === value) return
    view.dispatch({ changes: { from: 0, to: current.length, insert: value } })
  }, [value])

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: compartments.current.readOnly.reconfigure(EditorState.readOnly.of(readOnly))
    })
  }, [readOnly])

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: compartments.current.lineNumbers.reconfigure(
        showLineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : []
      )
    })
  }, [showLineNumbers])

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: compartments.current.wrap.reconfigure(wordWrap ? EditorView.lineWrapping : [])
    })
  }, [wordWrap])

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: compartments.current.attributes.reconfigure(contentAttributes(spellcheck))
    })
    // `label` only changes with the language; it is applied together with spellcheck.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spellcheck, label])

  useImperativeHandle(
    ref,
    () => ({
      focus: () => viewRef.current?.focus(),
      openSearch: () => {
        const view = viewRef.current
        if (view) openSearchPanel(view)
      },
      getValue: () => viewRef.current?.state.doc.toString() ?? '',
      insertText: (text) => {
        const view = viewRef.current
        if (!view || text.length === 0) return
        const { from, to } = view.state.selection.main
        const before = from > 0 ? view.state.sliceDoc(from - 1, from) : ''
        const after = view.state.sliceDoc(to, to + 1)
        const prefix = before && !/\s/.test(before) ? ' ' : ''
        const suffix = after && !/\s/.test(after) ? ' ' : ''
        view.dispatch(view.state.replaceSelection(`${prefix}${text}${suffix}`))
        view.focus()
      },
      remeasure: () => viewRef.current?.requestMeasure()
    }),
    []
  )

  return <div ref={hostRef} className="notely-source h-full min-h-0 overflow-hidden" />
})

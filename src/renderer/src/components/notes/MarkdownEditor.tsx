import { useEffect, useRef } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { Markdown, type MarkdownStorage } from 'tiptap-markdown'

interface MarkdownEditorProps {
  /** Unique identifier for the current note (resets editor content when it changes) */
  noteKey: string
  /** Initial / stored Markdown content */
  initialMarkdown: string
  placeholder?: string
  compact?: boolean
  debounceMs?: number
  className?: string
  onSave: (markdown: string) => void
  onPromoteToTask?: (selectedText: string) => void
  onDirtyChange?: (dirty: boolean) => void
}

function getMarkdownFromEditor(editor: ReturnType<typeof useEditor>): string {
  if (!editor) return ''
  const storage = editor.storage as unknown as { markdown?: MarkdownStorage }
  if (storage.markdown && typeof storage.markdown.getMarkdown === 'function') {
    return storage.markdown.getMarkdown()
  }
  return editor.getText()
}

export function MarkdownEditor({
  noteKey,
  initialMarkdown,
  placeholder = 'Write Markdown notes...',
  compact = false,
  debounceMs = 400,
  className = '',
  onSave,
  onPromoteToTask,
  onDirtyChange
}: MarkdownEditorProps): React.JSX.Element {
  const onSaveRef = useRef(onSave)
  const onPromoteRef = useRef(onPromoteToTask)
  const onDirtyRef = useRef(onDirtyChange)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingMarkdownRef = useRef<string | null>(null)
  const lastSavedRef = useRef<string>(initialMarkdown)
  const activeKeyRef = useRef<string>(noteKey)
  const isHydratingRef = useRef<boolean>(false)

  useEffect(() => {
    onSaveRef.current = onSave
  }, [onSave])

  useEffect(() => {
    onPromoteRef.current = onPromoteToTask
  }, [onPromoteToTask])

  useEffect(() => {
    onDirtyRef.current = onDirtyChange
  }, [onDirtyChange])

  const flushPendingSave = (): void => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (
      pendingMarkdownRef.current !== null &&
      pendingMarkdownRef.current !== lastSavedRef.current
    ) {
      const toSave = pendingMarkdownRef.current
      lastSavedRef.current = toSave
      pendingMarkdownRef.current = null
      onSaveRef.current(toSave)
      onDirtyRef.current?.(false)
    }
  }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] }
      }),
      TaskList,
      TaskItem.configure({
        nested: true
      }),
      Placeholder.configure({
        placeholder
      }),
      Markdown.configure({
        html: false,
        tightLists: true,
        bulletListMarker: '-',
        transformPastedText: true,
        transformCopiedText: true
      })
    ],
    content: initialMarkdown,
    editorProps: {
      attributes: {
        class: `jot-editor ${compact ? 'jot-editor-compact' : ''} ${className}`.trim()
      },
      handleKeyDown: (view, event) => {
        if (
          onPromoteRef.current &&
          (event.metaKey || event.ctrlKey) &&
          event.shiftKey &&
          event.key.toLowerCase() === 't'
        ) {
          event.preventDefault()
          const { state } = view
          const { from, to, $from } = state.selection
          const rawExtracted =
            from !== to
              ? state.doc.textBetween(from, to, ' ').trim()
              : $from.parent.textContent.trim()
          // Clean leading markdown list/checkbox markers if any
          const extracted = rawExtracted.replace(/^[-*+]\s*(\[[ xX]\]\s*)?/, '').trim()
          if (extracted) {
            onPromoteRef.current(extracted)
          }
          return true
        }
        return false
      }
    },
    onUpdate: ({ editor: currentEditor }) => {
      if (isHydratingRef.current) return
      const md = getMarkdownFromEditor(currentEditor)
      if (md === lastSavedRef.current) return
      pendingMarkdownRef.current = md
      onDirtyRef.current?.(true)
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        flushPendingSave()
      }, debounceMs)
    }
  })

  // Flush and hydrate when switching notes (noteKey changes) or when updated externally (e.g. Quick Capture)
  useEffect(() => {
    if (!editor) return
    if (activeKeyRef.current !== noteKey) {
      flushPendingSave()
      activeKeyRef.current = noteKey
      lastSavedRef.current = initialMarkdown
      pendingMarkdownRef.current = null
      isHydratingRef.current = true
      editor.commands.setContent(initialMarkdown || '', { emitUpdate: false })
      isHydratingRef.current = false
      onDirtyRef.current?.(false)
      return
    }
    if (pendingMarkdownRef.current === null && initialMarkdown !== lastSavedRef.current) {
      lastSavedRef.current = initialMarkdown
      isHydratingRef.current = true
      editor.commands.setContent(initialMarkdown || '', { emitUpdate: false })
      isHydratingRef.current = false
    }
  }, [editor, noteKey, initialMarkdown])

  // Flush unsaved changes on unmount
  useEffect(() => {
    return () => {
      flushPendingSave()
    }
  }, [])

  return <EditorContent editor={editor} className="w-full h-full" />
}

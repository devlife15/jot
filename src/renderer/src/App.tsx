import { useEffect } from 'react'
import { useJotStore } from '@renderer/store/useJotStore'
import { LeftRail } from '@renderer/components/layout/LeftRail'
import { TaskSidebar } from '@renderer/components/layout/TaskSidebar'
import { CalendarGrid } from '@renderer/components/layout/CalendarGrid'
import { DetailDrawer } from '@renderer/components/layout/DetailDrawer'
import { FocusPopover } from '@renderer/components/layout/FocusPopover'
import { SettingsModal } from '@renderer/components/layout/SettingsModal'
import { Toast } from '@renderer/components/layout/Toast'
import { NotesView } from '@renderer/components/notes/NotesView'
import { DeskpadCalendar } from '@renderer/components/calendar/DeskpadCalendar'
import { WeeklyPlanner } from '@renderer/components/planner/WeeklyPlanner'
import { ProjectsView } from '@renderer/components/projects/ProjectsView'
import { RoutinesView } from '@renderer/components/routines/RoutinesView'
import { HabitsView } from '@renderer/components/habits/HabitsView'
import { CommandPalette } from '@renderer/components/command/CommandPalette'
import { DragGhost } from '@renderer/components/calendar/DragGhost'

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  if (target.isContentEditable) return true
  if (target.closest('[contenteditable="true"]')) return true
  return false
}

export default function App(): React.JSX.Element {
  const isLoaded = useJotStore((s) => s.isLoaded)
  const activeNav = useJotStore((s) => s.activeNav)
  const sidebarOpen = useJotStore((s) => s.sidebarOpen)
  const hydrate = useJotStore((s) => s.hydrate)
  const setGCalStatus = useJotStore((s) => s.setGCalStatus)
  const reloadTasks = useJotStore((s) => s.reloadTasks)
  const reloadNotes = useJotStore((s) => s.reloadNotes)
  const setFocusState = useJotStore((s) => s.setFocusState)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  // Subscribe to Main Process sync, notes, and focus timer push events
  useEffect(() => {
    const unsubStatus = window.api.gcal.onStatusChanged((status) => {
      setGCalStatus(status)
    })
    const unsubTasks = window.api.gcal.onTasksChanged(() => {
      void reloadTasks()
    })
    const unsubNotes = window.api.notes.onNotesChanged(() => {
      void reloadNotes()
    })
    const unsubFocus = window.api.focus.onStateChanged((focus) => {
      setFocusState(focus)
    })
    return () => {
      unsubStatus()
      unsubTasks()
      unsubNotes()
      unsubFocus()
    }
  }, [setGCalStatus, reloadTasks, reloadNotes, setFocusState])

  // Blur active input/editor when clicking non-editable areas (like select-none task rows or calendar blocks)
  useEffect(() => {
    const onPointerDown = (e: PointerEvent): void => {
      if (
        document.activeElement instanceof HTMLElement &&
        isEditableElement(document.activeElement) &&
        !isEditableElement(e.target)
      ) {
        document.activeElement.blur()
      }
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  // Global App Shortcuts: Ctrl/Cmd + K, C (Quick Add), Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const state = useJotStore.getState()

      // Ctrl/Cmd + K -> Toggle Command Palette
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        state.setCommandPaletteOpen(!state.commandPaletteOpen)
        return
      }

      // Escape -> Close overlays in priority order, or blur active input/editor
      if (e.key === 'Escape') {
        if (document.querySelector('[data-floating-popover="true"]')) {
          return
        }
        if (state.commandPaletteOpen) {
          state.setCommandPaletteOpen(false)
          return
        }
        if (state.settingsOpen) {
          state.setSettingsOpen(false)
          return
        }
        if (state.focusPopoverOpen) {
          state.setFocusPopoverOpen(false)
          return
        }
        if (state.selectedTaskId) {
          state.selectTask(null)
          return
        }
        if (
          document.activeElement instanceof HTMLElement &&
          isEditableElement(document.activeElement)
        ) {
          document.activeElement.blur()
          return
        }
      }

      // Single-key "C" (or Shift+C) -> Quick Add Task
      if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        (e.key.toLowerCase() === 'c' || e.code === 'KeyC') &&
        !isEditableElement(e.target) &&
        !isEditableElement(document.activeElement) &&
        !state.commandPaletteOpen &&
        !state.settingsOpen
      ) {
        e.preventDefault()
        if (state.selectedTaskId) {
          state.selectTask(null)
        }
        if (
          state.activeNav === 'notes' ||
          state.activeNav === 'calendar' ||
          state.activeNav === 'planner' ||
          state.activeNav === 'projects' ||
          state.activeNav === 'routines' ||
          state.activeNav === 'habits' ||
          state.activeNav === 'overdue'
        ) {
          state.setActiveNav('today')
        }
        if (!state.sidebarOpen) {
          state.toggleSidebar()
        }
        const existingInput = document.getElementById('jot-quick-add-input')
        if (existingInput instanceof HTMLInputElement) {
          existingInput.focus()
          existingInput.select()
        }
        state.requestQuickAddFocus()
      }
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  if (!isLoaded) {
    return (
      <div
        className="w-full h-full flex items-center justify-center"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
      >
        <div className="font-display font-bold text-lg tracking-tight">Loading Jot...</div>
      </div>
    )
  }

  return (
    <div
      className="flex w-full h-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <LeftRail />

      {activeNav === 'notes' ? (
        <NotesView />
      ) : activeNav === 'calendar' ? (
        <DeskpadCalendar />
      ) : activeNav === 'planner' ? (
        <WeeklyPlanner />
      ) : activeNav === 'projects' ? (
        <ProjectsView />
      ) : activeNav === 'routines' ? (
        <RoutinesView />
      ) : activeNav === 'habits' ? (
        <HabitsView />
      ) : (
        <div className="flex flex-1 h-full min-w-0 overflow-hidden">
          {sidebarOpen && <TaskSidebar />}
          <CalendarGrid />
        </div>
      )}

      {/* Overlays */}
      <DetailDrawer />
      <FocusPopover />
      <CommandPalette />
      <SettingsModal />
      <DragGhost />
      <Toast />
    </div>
  )
}

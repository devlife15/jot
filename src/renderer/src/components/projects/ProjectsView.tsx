import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Calendar,
  CalendarArrowUp,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderKanban,
  Plus,
  Repeat,
  Trash2,
  X
} from 'lucide-react'
import { CATEGORY_META, type Project, type Task } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import {
  formatDateSpan,
  formatDuration,
  formatHumanDate,
  formatTimeShort,
  getTodayKey,
  isMultiDayTask
} from '@renderer/utils/dateUtils'
import { parseQuickTaskInput } from '@renderer/utils/taskParser'
import { HandDrawnStrike, TaskCheckbox } from '@renderer/components/tasks/HandDrawnStrike'
import { DatePickerPopover } from '@renderer/components/ui/DatePickerPopover'

const PROJECT_COLORS = [
  '#6366F1', // Electric Indigo
  '#10B981', // Emerald
  '#2563EB', // Cobalt
  '#0D9488', // Deep Teal
  '#7C3AED', // Royal Violet
  '#E11D48', // Ruby Rose
  '#EA580C', // Burnt Copper
  '#F59E0B' // Amber
]

export function ProjectProgressRing({
  progress,
  color,
  completed = false,
  size = 18
}: {
  progress: number
  color: string
  completed?: boolean
  size?: number
}): React.JSX.Element {
  const clamped = Math.max(0, Math.min(1, progress))
  const strokeWidth = size >= 24 ? 2.2 : 1.8
  const radius = (size - strokeWidth) / 2
  const innerRadius = Math.max(1, radius - strokeWidth * 1.15)
  const center = size / 2

  // Pie-wedge SVG path for classic Things 3 look
  const angle = clamped * 360
  const rad = ((angle - 90) * Math.PI) / 180
  const x = center + innerRadius * Math.cos(rad)
  const y = center + innerRadius * Math.sin(rad)
  const largeArcFlag = angle > 180 ? 1 : 0

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0"
      aria-hidden="true"
    >
      <circle
        cx={center}
        cy={center}
        r={radius}
        fill={completed ? color : 'transparent'}
        stroke={color}
        strokeWidth={strokeWidth}
        opacity={completed ? 1 : 0.85}
      />
      {!completed && clamped > 0 && clamped < 1 && (
        <path
          d={`M ${center} ${center} L ${center} ${center - innerRadius} A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 1 ${x} ${y} Z`}
          fill={color}
          opacity={0.9}
        />
      )}
      {!completed && clamped >= 1 && (
        <circle cx={center} cy={center} r={innerRadius} fill={color} opacity={0.95} />
      )}
      {completed && (
        <path
          d={`M ${size * 0.29} ${size * 0.52} L ${size * 0.44} ${size * 0.67} L ${size * 0.72} ${size * 0.36}`}
          fill="none"
          stroke="#ffffff"
          strokeWidth={size >= 24 ? 2.3 : 1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}

export function ProjectsView(): React.JSX.Element {
  const projects = useJotStore((s) => s.projects)
  const tasks = useJotStore((s) => s.tasks)
  const selectedProjectId = useJotStore((s) => s.selectedProjectId)
  const selectProject = useJotStore((s) => s.selectProject)
  const createProject = useJotStore((s) => s.createProject)

  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(PROJECT_COLORS[0])
  const [newTargetDate, setNewTargetDate] = useState('')
  const [newDateAnchor, setNewDateAnchor] = useState<HTMLElement | null>(null)
  const [showCompletedProjects, setShowCompletedProjects] = useState(false)

  const statsByProject = useMemo(() => {
    const map = new Map<string, { open: number; done: number; total: number }>()
    for (const t of tasks) {
      if (!t.project_id || t.is_external_gcal) continue
      const entry = map.get(t.project_id) ?? { open: 0, done: 0, total: 0 }
      entry.total += 1
      if (t.status === 'done') entry.done += 1
      else entry.open += 1
      map.set(t.project_id, entry)
    }
    return map
  }, [tasks])

  const activeProjects = useMemo(() => projects.filter((p) => p.status === 'active'), [projects])
  const completedProjects = useMemo(
    () => projects.filter((p) => p.status === 'completed'),
    [projects]
  )

  const activeProject =
    projects.find((p) => p.id === selectedProjectId) ??
    activeProjects[0] ??
    completedProjects[0] ??
    null

  const handleCreateProject = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed) return
    await createProject({
      name: trimmed,
      color: newColor,
      target_date: newTargetDate || null
    })
    setNewName('')
    setNewTargetDate('')
    setCreating(false)
  }

  return (
    <div className="flex flex-1 h-full min-w-0 overflow-hidden">
      {/* Left Projects Sidebar */}
      <aside
        className="w-[292px] shrink-0 flex flex-col h-full overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderRight: '1px solid var(--border-strong)'
        }}
      >
        <div className="px-4 pt-5 pb-3 shrink-0 flex items-center justify-between gap-2">
          <div>
            <h1
              className="font-display font-extrabold text-[24px] tracking-[-0.03em] leading-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              Projects
            </h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {activeProjects.length} active
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            title="New Project"
            className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent-coral)',
              color: 'var(--accent-coral-fg)'
            }}
          >
            {creating ? <X size={15} strokeWidth={2.3} /> : <Plus size={16} strokeWidth={2.3} />}
          </button>
        </div>

        {/* Inline New Project Creator */}
        {creating && (
          <form
            onSubmit={(e) => void handleCreateProject(e)}
            className="mx-3 mb-3 p-3 rounded-xl space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-strong)'
            }}
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Project name..."
              autoFocus
              className="w-full bg-transparent text-[13.5px] font-medium outline-none placeholder:text-[var(--text-muted)]"
              style={{ color: 'var(--text-primary)' }}
            />

            <div className="flex items-center justify-between gap-1">
              {PROJECT_COLORS.map((hex) => {
                const selected = newColor === hex
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setNewColor(hex)}
                    className="w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                    style={{
                      backgroundColor: hex,
                      boxShadow: selected
                        ? `0 0 0 2px var(--bg-canvas), 0 0 0 3.5px ${hex}`
                        : 'none'
                    }}
                  >
                    {selected && <Check size={10} color="#fff" strokeWidth={3} />}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={(e) => setNewDateAnchor((prev) => (prev ? null : e.currentTarget))}
                title="Optional target date"
                className="flex-1 min-w-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-active)]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: newTargetDate ? 'var(--text-primary)' : 'var(--text-muted)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <Calendar size={12} className="shrink-0" />
                <span className="truncate">
                  {newTargetDate ? formatHumanDate(newTargetDate) : 'Target date'}
                </span>
              </button>
              <DatePickerPopover
                open={Boolean(newDateAnchor)}
                anchorEl={newDateAnchor}
                onClose={() => setNewDateAnchor(null)}
                value={newTargetDate || null}
                onChange={(dateKey) => setNewTargetDate(dateKey ?? '')}
              />
              <button
                type="submit"
                disabled={!newName.trim()}
                className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--accent-coral)',
                  color: 'var(--accent-coral-fg)'
                }}
              >
                Create
              </button>
            </div>
          </form>
        )}

        {/* Projects List */}
        <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-0.5">
          {projects.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No projects yet
            </div>
          ) : (
            <>
              {activeProjects.map((project) => {
                const stats = statsByProject.get(project.id) ?? { open: 0, done: 0, total: 0 }
                const progress = stats.total > 0 ? stats.done / stats.total : 0
                const isSelected = activeProject?.id === project.id

                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => selectProject(project.id)}
                    className="relative w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent'
                    }}
                  >
                    {isSelected && (
                      <span
                        className="absolute right-0 top-2.5 bottom-2.5 w-[2px] rounded-l-full"
                        style={{ backgroundColor: 'var(--accent-coral)' }}
                      />
                    )}
                    <ProjectProgressRing
                      progress={progress}
                      color={project.color}
                      completed={false}
                      size={17}
                    />
                    <div className="flex-1 min-w-0">
                      <div
                        className="text-[13.5px] font-medium truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {project.name}
                      </div>
                      {project.target_date && (
                        <div
                          className="text-[10.5px] tabular-nums"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Due {formatHumanDate(project.target_date)}
                        </div>
                      )}
                    </div>
                    {stats.open > 0 && (
                      <span
                        className="text-[11px] font-medium tabular-nums shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {stats.open}
                      </span>
                    )}
                  </button>
                )
              })}

              {completedProjects.length > 0 && (
                <div className="pt-3">
                  <button
                    type="button"
                    onClick={() => setShowCompletedProjects((v) => !v)}
                    className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {showCompletedProjects ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    Completed ({completedProjects.length})
                  </button>
                  {showCompletedProjects && (
                    <div className="mt-1 space-y-0.5">
                      {completedProjects.map((project) => {
                        const isSelected = activeProject?.id === project.id
                        return (
                          <button
                            key={project.id}
                            type="button"
                            onClick={() => selectProject(project.id)}
                            className="relative w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                            style={{
                              backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent',
                              opacity: 0.72
                            }}
                          >
                            <ProjectProgressRing
                              progress={1}
                              color={project.color}
                              completed
                              size={17}
                            />
                            <span
                              className="text-[13px] font-medium truncate flex-1"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {project.name}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </aside>

      {/* Right Focused Project Workspace */}
      <main
        className="flex-1 h-full min-w-0 overflow-y-auto"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        {activeProject ? (
          <ProjectWorkspace key={activeProject.id} project={activeProject} />
        ) : (
          <div className="h-full flex flex-col items-center justify-center px-6 text-center">
            <div
              className="w-12 h-12 rounded-2xl mb-3 flex items-center justify-center"
              style={{
                backgroundColor: 'var(--accent-coral-soft)',
                color: 'var(--accent-coral)'
              }}
            >
              <FolderKanban size={22} strokeWidth={1.9} />
            </div>
            <h2
              className="font-display font-bold text-[18px]"
              style={{ color: 'var(--text-primary)' }}
            >
              Organize multi-step work in Projects
            </h2>
            <p
              className="text-[13px] mt-1.5 max-w-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              Group related tasks with a simple checklist and circular progress ring. Undated
              project tasks stay visible in Inbox too.
            </p>
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent-coral)',
                color: 'var(--accent-coral-fg)'
              }}
            >
              <Plus size={15} strokeWidth={2.3} />
              New Project
            </button>
          </div>
        )}
      </main>
    </div>
  )
}

function ProjectWorkspace({ project }: { project: Project }): React.JSX.Element {
  const tasks = useJotStore((s) => s.tasks)
  const selectedTaskId = useJotStore((s) => s.selectedTaskId)
  const selectTask = useJotStore((s) => s.selectTask)
  const createTask = useJotStore((s) => s.createTask)
  const updateTask = useJotStore((s) => s.updateTask)
  const toggleTaskStatus = useJotStore((s) => s.toggleTaskStatus)
  const updateProject = useJotStore((s) => s.updateProject)
  const deleteProject = useJotStore((s) => s.deleteProject)
  const showToast = useJotStore((s) => s.showToast)

  const [nameDraft, setNameDraft] = useState(project.name)
  const [descDraft, setDescDraft] = useState(project.description)
  const [quickInput, setQuickInput] = useState('')
  const [showCompleted, setShowCompleted] = useState(true)
  const [openPicker, setOpenPicker] = useState<'color' | 'date' | null>(null)
  const [dateAnchor, setDateAnchor] = useState<HTMLElement | null>(null)
  const pickerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (openPicker !== 'color') return
    const onPointerDown = (e: PointerEvent): void => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setOpenPicker(null)
      }
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [openPicker])

  const projectTasks = useMemo(
    () => tasks.filter((t) => !t.is_external_gcal && t.project_id === project.id),
    [tasks, project.id]
  )
  const openTasks = useMemo(() => projectTasks.filter((t) => t.status === 'todo'), [projectTasks])
  const doneTasks = useMemo(() => projectTasks.filter((t) => t.status === 'done'), [projectTasks])

  const totalCount = projectTasks.length
  const progress = totalCount > 0 ? doneTasks.length / totalCount : 0
  const percent = Math.round(progress * 100)
  const isProjectDone = project.status === 'completed'

  const commitName = (): void => {
    const trimmed = nameDraft.trim()
    if (trimmed && trimmed !== project.name) {
      void updateProject({ id: project.id, name: trimmed })
    } else {
      setNameDraft(project.name)
    }
  }

  const commitDesc = (): void => {
    const trimmed = descDraft.trim()
    if (trimmed !== project.description) {
      void updateProject({ id: project.id, description: trimmed })
    }
  }

  const handleQuickAdd = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!quickInput.trim()) return
    const parsed = parseQuickTaskInput(quickInput)
    void createTask({
      title: parsed.title,
      duration_min: parsed.duration_min,
      tag: parsed.tag,
      category: parsed.category,
      due_date: null,
      project_id: project.id
    })
    setQuickInput('')
  }

  const handleToggleProjectDone = (): void => {
    const nextStatus = isProjectDone ? 'active' : 'completed'
    void updateProject({ id: project.id, status: nextStatus })
    showToast(
      nextStatus === 'completed'
        ? `Marked "${project.name}" completed`
        : `Reopened "${project.name}"`
    )
  }

  const handleMoveToToday = (e: React.MouseEvent, task: Task): void => {
    e.stopPropagation()
    void updateTask({
      id: task.id,
      due_date: getTodayKey(),
      scheduled_start: null,
      scheduled_end: null
    })
    showToast('Moved to Today')
  }

  return (
    <div className="max-w-[740px] mx-auto px-8 py-8 flex flex-col min-h-full">
      {/* Hero Project Header */}
      <div className="space-y-2.5">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleToggleProjectDone}
            title={isProjectDone ? 'Reopen project' : 'Mark project completed'}
            className="mt-1.5 cursor-pointer transition-transform active:scale-95"
          >
            <ProjectProgressRing
              progress={progress}
              color={project.color}
              completed={isProjectDone}
              size={26}
            />
          </button>

          <div className="flex-1 min-w-0">
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              className="w-full bg-transparent font-display font-extrabold text-[26px] tracking-[-0.03em] leading-tight outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            <input
              type="text"
              value={descDraft}
              onChange={(e) => setDescDraft(e.target.value)}
              onBlur={commitDesc}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              placeholder="Add a short goal or summary..."
              className="w-full bg-transparent text-[13px] mt-1 outline-none placeholder:text-[var(--text-muted)]"
              style={{ color: 'var(--text-secondary)' }}
            />
          </div>

          <button
            type="button"
            onClick={() => void deleteProject(project.id)}
            title="Delete project (keeps all tasks)"
            className="p-2 rounded-lg cursor-pointer transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <Trash2 size={15} />
          </button>
        </div>

        {/* Compact Meta Strip */}
        <div ref={pickerRef} className="flex flex-wrap items-center gap-2 pl-[38px] pt-1">
          {/* Color Swatch Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenPicker((p) => (p === 'color' ? null : 'color'))}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium cursor-pointer hover:bg-[var(--bg-active)]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)'
              }}
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: project.color }}
              />
              Color
            </button>
            {openPicker === 'color' && (
              <div
                className="absolute left-0 top-full mt-1.5 z-40 p-2 rounded-xl flex items-center gap-1.5 animate-modal-in"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  border: '1px solid var(--border-strong)',
                  boxShadow: 'var(--shadow-modal)'
                }}
              >
                {PROJECT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      void updateProject({ id: project.id, color: hex })
                      setOpenPicker(null)
                    }}
                    className="w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                    style={{ backgroundColor: hex }}
                  >
                    {project.color === hex && <Check size={10} color="#fff" strokeWidth={3} />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Target Date Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                if (openPicker === 'date') {
                  setOpenPicker(null)
                  setDateAnchor(null)
                } else {
                  setDateAnchor(e.currentTarget)
                  setOpenPicker('date')
                }
              }}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium cursor-pointer hover:bg-[var(--bg-active)]"
              style={{
                backgroundColor: openPicker === 'date' ? 'var(--bg-active)' : 'var(--bg-elevated)',
                color: project.target_date ? 'var(--text-primary)' : 'var(--text-muted)'
              }}
            >
              <Calendar size={11.5} />
              {project.target_date ? `Due ${formatHumanDate(project.target_date)}` : 'Target date'}
            </button>
            <DatePickerPopover
              open={openPicker === 'date'}
              anchorEl={dateAnchor}
              onClose={() => {
                setOpenPicker(null)
                setDateAnchor(null)
              }}
              value={project.target_date}
              onChange={(dateKey) => {
                void updateProject({ id: project.id, target_date: dateKey })
              }}
            />
          </div>

          {/* Live Progress Summary */}
          <span className="text-xs tabular-nums ml-1" style={{ color: 'var(--text-muted)' }}>
            {totalCount === 0
              ? '0 tasks'
              : `${doneTasks.length} of ${totalCount} done (${percent}%)`}
          </span>
        </div>
      </div>

      {/* Inline Quick Add */}
      <form onSubmit={handleQuickAdd} className="mt-6">
        <div
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-[var(--border-strong)]"
          style={{ backgroundColor: 'var(--bg-sidebar)' }}
        >
          <Plus size={15} style={{ color: project.color }} className="shrink-0" />
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') e.currentTarget.blur()
            }}
            placeholder={`Add task to ${project.name}...`}
            className="flex-1 bg-transparent text-[13.5px] outline-none focus:outline-none placeholder:text-[var(--text-muted)]"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>
      </form>

      {/* Flat Task Checklist */}
      <div className="flex-1 flex flex-col mt-5">
        {openTasks.length === 0 ? (
          <div
            className={`${
              doneTasks.length === 0 ? 'flex-1' : 'py-8'
            } flex items-center justify-center font-display text-[12px] font-medium`}
            style={{ color: 'var(--text-muted)' }}
          >
            All clear
          </div>
        ) : (
          <div className="space-y-0.5">
            {openTasks.map((task) => (
              <ProjectTaskItem
                key={task.id}
                task={task}
                isSelected={selectedTaskId === task.id}
                onSelect={() => selectTask(task.id)}
                onToggle={() => void toggleTaskStatus(task.id)}
                onMoveToToday={(e) => handleMoveToToday(e, task)}
              />
            ))}
          </div>
        )}

        {/* Completed Section */}
        {doneTasks.length > 0 && (
          <div className="pt-5">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className="flex items-center gap-1.5 px-2 py-1 text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              {showCompleted ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              Completed ({doneTasks.length})
            </button>
            {showCompleted && (
              <div className="mt-1 space-y-0.5">
                {doneTasks.map((task) => (
                  <ProjectTaskItem
                    key={task.id}
                    task={task}
                    isSelected={selectedTaskId === task.id}
                    onSelect={() => selectTask(task.id)}
                    onToggle={() => void toggleTaskStatus(task.id)}
                    onMoveToToday={(e) => handleMoveToToday(e, task)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

interface ProjectTaskItemProps {
  task: Task
  isSelected: boolean
  onSelect: () => void
  onToggle: () => void
  onMoveToToday: (e: React.MouseEvent) => void
}

function ProjectTaskItem({
  task,
  isSelected,
  onSelect,
  onToggle,
  onMoveToToday
}: ProjectTaskItemProps): React.JSX.Element {
  const isDone = task.status === 'done'
  const categoryColor = task.category ? CATEGORY_META[task.category]?.color : null
  const completedSubtasks = task.subtasks.filter((st) => st.done).length
  const totalSubtasks = task.subtasks.length
  const hasMeta = Boolean(
    task.due_date ||
    task.scheduled_start ||
    task.duration_min ||
    task.tag ||
    task.category ||
    totalSubtasks > 0 ||
    task.routine_id
  )

  return (
    <div
      onClick={onSelect}
      className="group relative flex items-start gap-2.5 px-3 py-2.5 rounded-xl transition-colors cursor-pointer select-none"
      style={{
        backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent'
      }}
    >
      {!isSelected && (
        <span
          className="pointer-events-none absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ backgroundColor: 'var(--bg-hover)' }}
        />
      )}

      <div className="relative z-10 mt-0.5 flex items-center">
        <TaskCheckbox checked={isDone} onToggle={onToggle} />
      </div>

      <div className="relative z-10 flex-1 min-w-0">
        <div className="text-[14px] font-medium leading-snug">
          <HandDrawnStrike text={task.title} checked={isDone} />
        </div>

        {hasMeta && (
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            {task.due_date && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium"
                style={{
                  backgroundColor: isMultiDayTask(task)
                    ? 'var(--accent-coral-soft)'
                    : 'var(--bg-elevated)',
                  color: isMultiDayTask(task) ? 'var(--accent-coral)' : 'var(--text-secondary)',
                  border: isMultiDayTask(task) ? 'none' : '1px solid var(--border-subtle)'
                }}
              >
                <Calendar size={10} />
                {isMultiDayTask(task) && task.end_date
                  ? formatDateSpan(task.due_date, task.end_date)
                  : formatHumanDate(task.due_date)}
              </span>
            )}

            {task.scheduled_start && (
              <span
                className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums"
                style={{
                  backgroundColor: 'var(--accent-coral-soft)',
                  color: 'var(--accent-coral)'
                }}
              >
                {formatTimeShort(task.scheduled_start)}
              </span>
            )}

            {task.duration_min !== null && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <Clock size={10} />
                {formatDuration(task.duration_min)}
              </span>
            )}

            {(task.tag || task.category) && (
              <span
                className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                {categoryColor && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: categoryColor }}
                  />
                )}
                {task.tag ? `#${task.tag}` : CATEGORY_META[task.category!].shortLabel}
              </span>
            )}

            {totalSubtasks > 0 && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <CheckSquare size={10} />
                {completedSubtasks}/{totalSubtasks}
              </span>
            )}

            {task.routine_id && (
              <span
                title="Repeating routine"
                className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <Repeat size={10} strokeWidth={2.1} />
              </span>
            )}
          </div>
        )}
      </div>

      {!isDone && task.due_date !== getTodayKey() && (
        <button
          type="button"
          onClick={onMoveToToday}
          title="Move to Today"
          className="relative z-10 p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-[var(--bg-active)] shrink-0 mt-0.5"
          style={{ color: 'var(--text-secondary)' }}
        >
          <CalendarArrowUp size={13} />
        </button>
      )}
    </div>
  )
}

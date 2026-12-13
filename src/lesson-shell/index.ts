import { createDialog, element, symbol } from '../design-system/dom'
import type { LessonManifest, LessonRuntime, MountLesson } from '../lesson-contract'
import { createControl } from './control'
import { createStepGuide } from './step-guide'

function guide(lesson: LessonManifest) {
  const dialog = createDialog('guide-title', '怎麼操作')
  const steps = element('ol', 'guide-steps')
  for (const step of lesson.quickStart) {
    const item = element('li')
    item.append(element('strong', '', step.action), element('p', '', `觀察：${step.observe}`))
    steps.append(item)
  }
  const notes = element('section', 'model-notes')
  notes.append(
    element('h3', '', '模型說明'),
    element('p', '', lesson.modelNotes.assumptions),
    element('p', '', lesson.modelNotes.limitations),
  )
  const sources = element('ul', 'source-list')
  for (const source of lesson.modelNotes.sources) {
    const row = element('li')
    const link = element('a', '', source.label)
    link.href = source.url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    row.append(link)
    sources.append(row)
  }
  notes.append(sources)
  const goal = element('p', 'learning-goal')
  goal.append(element('strong', '', '學習目標'), document.createTextNode(lesson.learningGoal))
  dialog.append(goal, steps)
  if (lesson.reflection) dialog.append(element('p', 'reflection', lesson.reflection))
  dialog.append(notes)
  return dialog
}

export function createLessonShell(lesson: LessonManifest, siteHeader: HTMLElement) {
  const page = element('article', 'lesson-page')
  page.dataset.sceneTone = 'dark'
  const heading = element('div', 'floating-panel lesson-heading')
  const title = element('h1', '', lesson.title)
  title.tabIndex = -1
  const how = element('button', 'button secondary help-button', '怎麼操作')
  how.type = 'button'
  how.setAttribute('aria-haspopup', 'dialog')
  heading.append(title, how)

  const stage = element('section', 'stage')
  stage.setAttribute('aria-label', '觀察區')
  const rail = element('aside', 'observation-rail')
  rail.setAttribute('aria-label', '觀察資訊')
  const readout = element('div', 'floating-panel observation-readout')
  const view = element('p', 'view-status', '載入中')
  view.setAttribute('role', 'status')
  const viewInReadout = !lesson.viewStatusPlacement || lesson.viewStatusPlacement === 'stage'
  if (viewInReadout) readout.append(view)
  rail.hidden = !viewInReadout
  const viewport = element('div', 'lesson-viewport')
  function sceneBackground(color: string) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return
    const red = parseInt(color.slice(1, 3), 16)
    const green = parseInt(color.slice(3, 5), 16)
    const blue = parseInt(color.slice(5, 7), 16)
    const brightness = .2126 * red + .7152 * green + .0722 * blue
    page.dataset.sceneTone = brightness >= 150 ? 'light' : 'dark'
    page.style.setProperty('--scene-background', color)
  }
  const message = element('div', 'stage-message')
  const errorTitle = element('p', '', '正在載入教材…')
  errorTitle.setAttribute('role', 'status')
  const back = element('a', 'button secondary', '返回教材清單')
  back.href = './'
  back.hidden = true
  message.append(errorTitle, back)
  stage.append(viewport, message)
  const summary = element('p', 'observation-summary')
  summary.hidden = true
  readout.append(summary)
  rail.append(readout)

  const tools = element('div', 'floating-panel lesson-tools')
  const actions = element('div', 'tool-actions')
  actions.setAttribute('role', 'group')
  actions.setAttribute('aria-label', '教材工具')
  const toggle = element('button', 'button secondary tool-toggle', '操作控制')
  toggle.type = 'button'
  toggle.setAttribute('aria-controls', 'lesson-controls')
  const controls = element('section', 'control-panel')
  controls.id = 'lesson-controls'
  controls.setAttribute('aria-label', '操作控制')
  actions.append(toggle)
  tools.append(actions, controls)
  const compact = matchMedia('(max-width: 860px), (max-height: 620px)')
  let manuallyToggled = false
  function showControls(open: boolean) {
    if (!open && controls.contains(document.activeElement)) toggle.focus()
    toggle.setAttribute('aria-expanded', String(open))
    controls.hidden = !open
  }
  showControls(!compact.matches)
  toggle.onclick = () => {
    manuallyToggled = true
    showControls(controls.hidden)
  }
  const resizeTools = () => {
    if (!manuallyToggled) showControls(!compact.matches)
  }
  compact.addEventListener('change', resizeTools)

  const legend = element('button', 'button secondary', '圖例')
  legend.type = 'button'
  legend.setAttribute('aria-haspopup', 'dialog')
  if (lesson.viewStatusPlacement === 'controls') controls.append(view)
  let runtime: LessonRuntime | undefined
  let failed = false
  const widgets = new Map<string, ReturnType<typeof createControl>>()
  for (const control of lesson.controls) {
    const widget = createControl(control, value => runtime?.handleControl(control.id, value))
    widget.update({ disabled: true })
    widgets.set(control.id, widget)
    if (control.type === 'button' && control.presentation === 'quick-action') actions.append(widget.node)
    else controls.append(widget.node)
  }
  if (lesson.legend.length) actions.append(legend)
  const reset = element('button', 'button secondary wide reset-button', '重設')
  reset.type = 'button'
  reset.disabled = true
  controls.append(reset)

  const dialog = guide(lesson)
  const steps = lesson.quickStart.filter(step => step.guide)
  const tour = steps.length ? createStepGuide(
    steps,
    step => {
      if (step.guide?.target === 'scene') {
        if (compact.matches) showControls(false)
        return viewport
      }
      const target = step.guide?.target === 'reset' ? reset : widgets.get(step.controlId!)!.node
      if (controls.contains(target)) showControls(true)
      return target
    },
    () => {
      dialog.close()
      runtime?.reset({ forGuide: true })
    },
    () => dialog.open,
    how,
  ) : undefined
  reset.onclick = () => {
    runtime?.reset()
    tour?.advance('reset')
  }

  if (tour) {
    dialog.children[0].after(tour.start)
  } else {
    const start = element('section', 'quick-start')
    const first = lesson.quickStart[0]
    const startHeading = element('h2', '', '先做什麼')
    startHeading.id = 'quick-start-title'
    start.setAttribute('aria-labelledby', startHeading.id)
    start.append(startHeading, element('p', 'first-action', first.action),
      element('p', '', `觀察：${first.observe}`))
    controls.prepend(start)
  }
  how.onclick = () => dialog.showModal()
  page.append(heading, tools, stage, rail, dialog)
  if (lesson.legend.length) {
    const legendDialog = createDialog('legend-title', '圖例')
    const list = element('ul', 'lesson-legend')
    for (const entry of lesson.legend) {
      const item = element('li')
      item.append(symbol(entry.shape, entry.tone), document.createTextNode(entry.label))
      list.append(item)
    }
    legendDialog.append(list)
    page.append(legendDialog)
    legend.onclick = () => legendDialog.showModal()
  }
  if (tour) page.append(tour.layer)

  const measure = new ResizeObserver(() => {
    page.style.setProperty('--site-header-height', `${siteHeader.offsetHeight}px`)
    page.style.setProperty('--lesson-heading-height', `${heading.offsetHeight}px`)
    page.style.setProperty('--lesson-rail-height', `${rail.offsetHeight}px`)
  })
  measure.observe(siteHeader)
  measure.observe(heading)
  measure.observe(rail)

  const fail = (text: string) => {
    failed = true
    page.dataset.sceneTone = 'dark'
    page.style.removeProperty('--scene-background')
    if (tour) {
      tour.close()
      tour.start.disabled = true
    }
    for (const widget of widgets.values()) widget.update({ disabled: true })
    reset.disabled = true
    viewport.hidden = true
    message.hidden = false
    back.hidden = false
    summary.hidden = true
    rail.hidden = !viewInReadout
    view.textContent = '無法顯示'
    errorTitle.textContent = text
  }

  return {
    page, title, fail,
    mount(mount: MountLesson) {
      for (const widget of widgets.values()) widget.update({ disabled: false })
      try {
        runtime = mount(viewport, {
          control: (id, state) => { if (!failed) widgets.get(id)?.update(state) },
          commitControl: id => !failed && (widgets.get(id)?.commit?.() ?? true),
          view: text => { if (!failed && view.textContent !== text) view.textContent = text },
          summary: text => {
            if (failed) return
            if (summary.textContent !== text) summary.textContent = text
            summary.hidden = !text
            rail.hidden = !viewInReadout && !text
          },
          sceneBackground: color => { if (!failed) sceneBackground(color) },
          guideEvent: event => { if (!failed) tour?.advance(event) },
          fail,
        })
        if (!failed) {
          reset.disabled = false
          if (tour) tour.start.disabled = false
          message.hidden = true
          if (view.textContent === '載入中') view.textContent = '教材已就緒'
        }
      } catch (error) {
        console.error(error)
        fail('無法啟動教材。你仍可開啟「怎麼操作」，或返回教材清單。')
      }
    },
    dispose() {
      tour?.close()
      measure.disconnect()
      compact.removeEventListener('change', resizeTools)
      runtime?.dispose()
    },
  }
}

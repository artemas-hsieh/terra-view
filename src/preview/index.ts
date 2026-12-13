import logotype from '../../assets/logotype-small.svg'
import { element } from '../design-system/dom'
import '../design-system/styles.css'
import { inspectLessons } from '../lesson-contract'
import type { MountLesson } from '../lesson-contract'
import { createLessonShell } from '../lesson-shell'

const data = import.meta.glob<string>('../lessons/*/lesson.json', { eager: true, query: '?raw', import: 'default' })
const modules = import.meta.glob<{ mountLesson: MountLesson }>('../lessons/*/index.ts')
const covers = import.meta.glob<string>('../lessons/*/cover.png', { eager: true, query: '?url', import: 'default' })
const { lessons, errors } = inspectLessons(data, Object.keys(modules))
const brand = '地球視界'

const app = document.querySelector<HTMLDivElement>('#app')!
const header = element('header', 'site-header')
const headerContent = element('div', 'site-header-inner')
const logoLink = element('a', 'site-logo')
logoLink.href = './'
const logo = element('img')
logo.src = logotype
logo.alt = brand
logo.width = 128
logo.height = 36
logoLink.append(logo)
const catalogLink = element('a', 'site-nav-link', '教材清單')
catalogLink.href = './'
headerContent.append(logoLink, catalogLink)
header.append(headerContent)
const main = element('main', 'site-main')
app.append(header, main)

function catalog() {
  const heading = element('div', 'catalog-header')
  const title = element('h1', 'catalog-title', '教材清單')
  title.tabIndex = -1
  heading.append(title, element('p', '', '高中地球科學互動教材'))
  const list = element('ul', 'lesson-catalog')
  for (const { manifest, directory } of lessons) {
    const item = element('li')
    const card = element('a', 'catalog-card')
    card.href = `?lesson=${encodeURIComponent(manifest.id)}`
    const plate = element('div', 'catalog-plate')
    const cover = covers[`${directory}/cover.png`]
    if (cover) {
      const image = element('img')
      image.src = cover
      image.alt = ''
      plate.append(image)
    } else {
      plate.classList.add('catalog-plate--plain')
      plate.setAttribute('aria-hidden', 'true')
    }
    const text = element('div', 'catalog-card-text')
    if (manifest.category) text.append(element('span', 'catalog-category', manifest.category))
    const name = element('h2', '', manifest.title)
    name.id = `catalog-${manifest.id}-title`
    text.append(name, element('p', '', manifest.learningGoal))
    card.setAttribute('aria-labelledby', name.id)
    card.append(plate, text)
    item.append(card)
    list.append(item)
  }
  main.append(heading, list)
  if (!lessons.length) main.append(element('p', 'problem', '目前沒有可開啟的教材。'))
  return title
}

let active: ReturnType<typeof createLessonShell> | undefined
let route = 0
async function render(moveFocus: boolean) {
  const current = ++route
  active?.dispose()
  active = undefined
  main.replaceChildren()
  main.classList.remove('site-main--lesson')
  header.classList.remove('site-header--lesson')
  const id = new URL(location.href).searchParams.get('lesson')
  document.title = brand
  if (id === null) {
    catalogLink.setAttribute('aria-current', 'page')
    const title = catalog()
    if (errors.length) {
      const notice = element('details', 'problem')
      notice.append(element('summary', '', '部分教材的接入資料需要修正'))
      const list = element('ul')
      errors.forEach(error => list.append(element('li', '', error)))
      notice.append(list)
      main.append(notice)
    }
    if (moveFocus) title.focus()
    return
  }
  catalogLink.removeAttribute('aria-current')
  const lesson = lessons.find(lesson => lesson.manifest.id === id)
  if (!lesson) {
    const problem = element('section', 'problem')
    const title = element('h1', '', '找不到教材')
    title.tabIndex = -1
    const back = element('a', 'button secondary', '返回教材清單')
    back.href = './'
    problem.append(title, element('p', '', '請回到清單選取目前可開啟的教材。'), back)
    main.append(problem)
    if (moveFocus) title.focus()
    return
  }

  const shell = active = createLessonShell(lesson.manifest, header)
  document.title = `${lesson.manifest.title}｜${brand}`
  main.classList.add('site-main--lesson')
  header.classList.add('site-header--lesson')
  main.append(shell.page)
  if (moveFocus) shell.title.focus()
  try {
    const load = modules[`${lesson.directory}/index.ts`]
    const module = await load?.()
    if (current !== route) return
    if (typeof module?.mountLesson !== 'function') throw new Error('缺少 mountLesson')
    shell.mount(module.mountLesson)
  } catch (error) {
    if (current !== route) return
    console.error(error)
    shell.fail('無法載入教材。你仍可開啟「怎麼操作」，或返回教材清單。')
  }
}

app.addEventListener('click', event => {
  const anchor = (event.target as Element).closest<HTMLAnchorElement>('a[href]')
  if (!anchor || anchor.target || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const url = new URL(anchor.href)
  if (url.origin !== location.origin || url.pathname !== location.pathname) return
  event.preventDefault()
  if (url.href === location.href) return
  history.pushState(null, '', url)
  void render(true)
  window.scrollTo(0, 0)
})
window.addEventListener('popstate', () => void render(true))
void render(false)

import { execFile } from 'node:child_process'
import { access, copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'

const [, , preview, ...ids] = process.argv
if (!preview || !ids.length || ids.some(id => !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id))) {
  console.error('用法：npm run covers -- http://localhost:5173/ <教材 ID> [其他教材 ID]')
  process.exit(1)
}
const base = new URL(preview)
const folders = ids.map(id => resolve('src/lessons', id))
await Promise.all(folders.map(folder => access(join(folder, 'lesson.json'))))

async function capture(page, lessons) {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const { url, image } of lessons) {
    await page.goto(url)
    const scene = page.locator('.lesson-viewport')
    await scene.waitFor({ state: 'visible' })
    await page.locator('.stage-message').waitFor({ state: 'hidden' })
    await scene.evaluate(node => {
      Object.assign(node.style, {
        position: 'fixed', inset: '0 auto auto 0', width: '800px', height: '320px',
        zIndex: '100', backgroundColor: 'var(--scene-background, var(--scene))',
      })
      // The cover captures the model without the surrounding floating controls.
      node.style.setProperty('--scene-top-inset', '0px')
      node.style.setProperty('--scene-side-inset', '0px')
      node.style.setProperty('--scene-bottom-inset', '12px')
    })
    await page.evaluate(() => document.fonts.ready)
    await scene.screenshot({ path: image, scale: 'css' })
  }
}

const scratch = await mkdtemp(join(tmpdir(), 'terra-view-covers-'))
const run = promisify(execFile)
const cli = (...args) => run('playwright-cli', [`-s=terra-covers-${process.pid}`, ...args], { cwd: scratch })
try {
  const lessons = ids.map(id => {
    const url = new URL(base)
    url.searchParams.set('lesson', id)
    return { url: url.href, image: join(scratch, `${id}.png`) }
  })
  await cli('open', '--browser=chrome')
  await cli('run-code', `page => (${capture.toString()})(page, ${JSON.stringify(lessons)})`)
  for (const [index, lesson] of lessons.entries()) {
    await copyFile(lesson.image, join(folders[index], 'cover.png'))
    console.log(`${ids[index]}：已更新 cover.png`)
  }
} catch (error) {
  console.error(error.stderr || error.stdout || error.message)
  process.exitCode = 1
} finally {
  await cli('close').catch(() => {})
  await rm(scratch, { recursive: true, force: true })
}

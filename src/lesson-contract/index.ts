import type { Coordinates } from './manifest'

export { coordinateLimits, inspectLessons } from './manifest'
export type { Control, Coordinates, LessonManifest } from './manifest'

export type ControlValue = number | string | boolean | Coordinates | undefined

export interface ControlDisplay {
  value?: Exclude<ControlValue, undefined>
  disabled?: boolean
  label?: string
  status?: string
}

export interface LessonOutput {
  control(id: string, state: ControlDisplay): void
  commitControl?(id: string): boolean
  view(text: string): void
  summary(text: string): void
  sceneBackground?(color: string): void
  guideEvent?(event: string): void
  fail(text: string): void
}

export interface LessonRuntime {
  handleControl(id: string, value: ControlValue): void
  reset(options?: { forGuide?: boolean }): void
  dispose(): void
}

export type MountLesson = (viewport: HTMLElement, output: LessonOutput) => LessonRuntime

export function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className = '',
  text?: string,
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

export function symbol(shape: string, tone: string) {
  const node = element('span', `symbol symbol--${shape} symbol--${tone}`)
  node.setAttribute('aria-hidden', 'true')
  return node
}

export function controlGroup(label: string) {
  const group = element('fieldset', 'control-group')
  group.append(element('legend', 'control-label', label))
  return group
}

export function createDialog(id: string, title: string) {
  const dialog = element('dialog', 'tool-dialog')
  const header = element('div', 'dialog-header')
  const heading = element('h2', 'dialog-title', title)
  heading.id = id
  const close = element('button', 'button secondary', '關閉')
  close.type = 'button'
  close.autofocus = true
  close.onclick = () => dialog.close()
  header.append(heading, close)
  dialog.setAttribute('aria-labelledby', id)
  dialog.append(header)
  return dialog
}

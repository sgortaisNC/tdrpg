/** Fabrique d'éléments : évite des dizaines de `document.createElement`. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

export function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', className, text)
  b.type = 'button'
  b.addEventListener('click', (event) => {
    event.stopPropagation()
    // On relâche le focus : sinon la barre d'espace rejouerait le dernier bouton
    // cliqué en plus du raccourci clavier du jeu.
    b.blur()
    onClick()
  })
  return b
}

export function clear(node: HTMLElement): void {
  node.replaceChildren()
}

/** Nombres compacts : 1240 → « 1,2k ». */
export function short(value: number): string {
  const n = Math.round(value)
  if (Math.abs(n) < 1000) return String(n)
  return `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace('.', ',')}k`
}

export function seconds(value: number): string {
  return `${Math.max(0, Math.ceil(value))} s`
}

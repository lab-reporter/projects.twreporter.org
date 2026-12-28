const STEP_ANCHOR = '.ddd-anchor[data-step]'

function childOf(parent: Element, node: Element): Element {
  let child = node
  while (child.parentElement !== parent) child = child.parentElement!
  return child
}

/**
 * Slots the article blocks between the host and the end anchor into the host,
 * grouped by the step anchor that precedes them.
 */
export function takeArticleBlocks(host: HTMLElement, firstStep: string) {
  const end = [
    ...document.querySelectorAll('.ddd-anchor[data-type="end"]'),
  ].find(
    (anchor) =>
      host.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING,
  )
  if (!end) {
    console.warn('[article-blocks] Missing .ddd-anchor[data-type="end"]')
    return
  }
  let parent = host.parentElement
  while (parent && !parent.contains(end)) parent = parent.parentElement
  if (!parent) return
  const endBlock = childOf(parent, end)

  const blocks: Element[] = []
  const steps = [firstStep]
  let segmentSize = 0
  for (
    let block = childOf(parent, host).nextElementSibling;
    block && block !== endBlock;
    block = block.nextElementSibling
  ) {
    const anchor = block.matches(STEP_ANCHOR)
      ? block
      : block.querySelector(STEP_ANCHOR)
    const step = anchor?.getAttribute('data-step')
    if (step && segmentSize) {
      steps.push(step)
      segmentSize = 0
    } else if (step) {
      steps[steps.length - 1] = step
    }
    block.slot = String(steps.length - 1)
    blocks.push(block)
    segmentSize += 1
  }
  host.append(...blocks)

  return {
    steps,
    restore() {
      endBlock.before(...blocks)
      for (const block of blocks) block.removeAttribute('slot')
    },
  }
}

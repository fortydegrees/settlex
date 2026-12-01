// Clipboard text is independent of artwork, emoji, pip labels and visual layout.
export const getGameLogCopyTokens = (tokens) => {
  const dice = tokens.filter(token => token.kind === 'die');
  const total = dice.reduce((sum, token) => sum + Number(token.value), 0);
  let seenDie = false;
  return tokens.map((token, index) => {
    switch (token.kind) {
      case 'player': return token.name;
      case 'text': return token.text;
      case 'resource': return `${tokens[index - 1]?.kind === 'resource' ? ' ' : ''}${String(token.resource).toLowerCase()}`;
      case 'tileDestination': return `${token.number >= 2 ? token.number : ''}${String(token.resource).toLowerCase()}`;
      case 'die': {
        const text = `${seenDie ? '' : `${total} `}(${token.value})`;
        seenDie = true;
        return text;
      }
      case 'devCard': return token.label ?? token.cardType;
      case 'label': return token.variant === 'server' ? '' : token.text;
      default: return '';
    }
  });
};

const serialize = (node) => {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType === 1 && node.hasAttribute('data-log-copy')) return node.getAttribute('data-log-copy');
  return Array.from(node.childNodes, serialize).join('');
};
const atomicParent = (node) => (node.nodeType === 1 ? node : node.parentElement)?.closest('[data-log-copy]');

export const copyGameLogSelection = (event) => {
  const root = event.currentTarget;
  const selection = root.ownerDocument.getSelection();
  if (!event.clipboardData || !selection || selection.isCollapsed ||
      !root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return;
  const lines = [];
  for (const row of root.querySelectorAll('.game-log-entry')) {
    for (let index = 0; index < selection.rangeCount; index += 1) {
      const selected = selection.getRangeAt(index);
      if (!selected.intersectsNode(row)) continue;
      const range = selected.cloneRange();
      const bounds = root.ownerDocument.createRange();
      bounds.selectNodeContents(row);
      if (range.compareBoundaryPoints(0, bounds) < 0) range.setStart(bounds.startContainer, bounds.startOffset);
      if (range.compareBoundaryPoints(2, bounds) > 0) range.setEnd(bounds.endContainer, bounds.endOffset);
      if (range.collapsed) continue;
      // A selected piece of artwork represents one semantic token, even when
      // the browser puts the range endpoint inside a number or pip span.
      const start = atomicParent(range.startContainer);
      const end = atomicParent(range.endContainer);
      if (start && row.contains(start)) range.setStartBefore(start);
      if (end && row.contains(end)) range.setEndAfter(end);
      const text = serialize(range.cloneContents()).replace(/\s+/g, ' ').trim();
      if (text) lines.push(text);
    }
  }
  if (!lines.length) return;
  event.clipboardData.setData('text/plain', lines.join('\n'));
  event.preventDefault();
};

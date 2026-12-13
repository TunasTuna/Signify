const graphemes = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

export function characterCount(text: string) {
  if (!graphemes) return Array.from(text).length;
  let count = 0;
  for (const _ of graphemes.segment(text)) count++;
  return count;
}

export function editMessage(text: string, start: number, end: number, insert: ' ' | '') {
  if (!insert && start === end && start > 0) {
    const segment = graphemes?.segment(text).containing(start - 1);
    if (segment) {
      start = segment.index;
      end = start + segment.segment.length;
    } else {
      start -= Array.from(text.slice(0, start)).pop()!.length;
    }
  }
  return { text: text.slice(0, start) + insert + text.slice(end), caret: start + insert.length };
}

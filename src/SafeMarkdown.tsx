import { Fragment } from 'react'
import type { ReactNode } from 'react'

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__)/g).map((part, i) => {
    if (
      part.length > 4 &&
      ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__')))
    ) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
    }
    return <Fragment key={i}>{part}</Fragment>
  })
}

function withBreaks(lines: string[]): ReactNode[] {
  const nodes: ReactNode[] = []
  lines.forEach((line, i) => {
    if (i > 0) nodes.push(<br key={'br-' + i} />)
    nodes.push(<Fragment key={'line-' + i}>{inline(line)}</Fragment>)
  })
  return nodes
}

const BULLET = /^\s*[-*+•]\s+(.*)$/
const NUMBERED = /^\s*(\d{1,9})[.)]\s+(.*)$/

// Builds React elements only. All text, including raw HTML, is escaped by React.
export default function SafeMarkdown({ text }: { text: string }) {
  const lines = String(text ?? '').split(/\r\n?|\n/)
  const blocks: ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    if (!lines[i].trim()) {
      i += 1
      continue
    }
    const start = i
    const firstBullet = lines[i].match(BULLET)
    const firstNumber = firstBullet ? null : lines[i].match(NUMBERED)

    if (firstBullet || firstNumber) {
      const ordered = Boolean(firstNumber)
      const items: string[][] = []
      while (i < lines.length) {
        const line = lines[i]
        if (!line.trim()) {
          // Keep a single list when Markdown separates its items with blank lines.
          let next = i + 1
          while (next < lines.length && !lines[next].trim()) next += 1
          if (next < lines.length) {
            const sameList = ordered
              ? !BULLET.test(lines[next]) && NUMBERED.test(lines[next])
              : BULLET.test(lines[next])
            if (sameList) {
              i = next
              continue
            }
          }
          break
        }
        const bullet = line.match(BULLET)
        if (!ordered && bullet) items.push([bullet[1]])
        else if (ordered && !bullet && NUMBERED.test(line)) items.push([line.match(NUMBERED)![2]])
        else if (!bullet && !NUMBERED.test(line) && /^\s+\S/.test(line) && items.length > 0) {
          items[items.length - 1].push(line.trim())
        } else break
        i += 1
      }
      const children = items.map((item, index) => <li key={index}>{withBreaks(item)}</li>)
      blocks.push(
        ordered
          ? <ol key={start} start={Number(firstNumber![1])}>{children}</ol>
          : <ul key={start}>{children}</ul>,
      )
      continue
    }

    const paragraph: string[] = []
    while (i < lines.length && lines[i].trim()) {
      if (BULLET.test(lines[i]) || NUMBERED.test(lines[i])) break
      paragraph.push(lines[i])
      i += 1
    }
    blocks.push(<p key={start}>{withBreaks(paragraph)}</p>)
  }

  return <div className="agent-answer">{blocks}</div>
}

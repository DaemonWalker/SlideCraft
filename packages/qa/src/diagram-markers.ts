export interface DiagramMarkerFinding {
  rule: 'diagram-items-truncated' | 'diagram-invalid-reference'
  selector: string
  message: string
  suggestion: string
  details: Record<string, unknown>
}

export function collectDiagramMarkerFindingsInBrowser(): DiagramMarkerFinding[] {
  const findings: DiagramMarkerFinding[] = []
  for (const el of Array.from(document.querySelectorAll('[data-cycle-truncated="true"]'))) {
    const countAttr = el.getAttribute('data-item-count')
    const count = Number(countAttr)
    findings.push({
      rule: 'diagram-items-truncated',
      selector: '[data-cycle-truncated="true"]',
      message: `CycleDiagram 项目数（${Number.isFinite(count) && countAttr ? countAttr : '未知'}）超过 5 步，仅显示了前 5 步。`,
      suggestion: '将 CycleDiagram 拆分到多页，或减少到 5 个步骤以内（3–5 步为宜）。',
      details: { itemCount: countAttr !== null && Number.isFinite(count) ? count : null },
    })
  }
  for (const el of Array.from(document.querySelectorAll('[data-sequence-dropped-messages]'))) {
    const raw = el.getAttribute('data-sequence-dropped-messages')
    const dropped = Number(raw)
    if (!Number.isFinite(dropped) || dropped <= 0) continue
    findings.push({
      rule: 'diagram-invalid-reference',
      selector: '[data-sequence-dropped-messages]',
      message: `SequenceDiagram 有 ${dropped} 条消息的 from/to 未匹配任何参与者 id，已被组件丢弃。`,
      suggestion: '检查 SequenceDiagram messages 中每条消息的 from/to 是否严格等于 participants 中某项的 id。',
      details: { droppedCount: dropped },
    })
  }
  return findings
}

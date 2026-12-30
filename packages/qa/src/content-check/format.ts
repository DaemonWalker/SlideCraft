import type { ContentIssue } from './types.ts'

export function formatContentIssue(issue: ContentIssue): string {
  return [
    `[${issue.rule}]`,
    `file=${issue.file}`,
    `pageId=${issue.slideId}`,
    `locale=${issue.locale}`,
    `path=${issue.path}`,
    `- ${issue.message}`,
    `修复建议：${issue.suggestion}`,
  ].join(' ')
}

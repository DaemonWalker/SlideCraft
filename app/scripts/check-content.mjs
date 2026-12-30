#!/usr/bin/env node
import { DEFAULT_CONTENT_ENTRY, checkDeckContent, formatContentIssue } from './content-check.mjs'

const parseArgs = (argv) => {
  const entries = []
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      return { help: true, entries }
    }
    if (arg === '--entry') {
      const value = argv[i + 1]
      if (!value || value.startsWith('--')) throw new Error('--entry 需要一个课件入口文件路径参数')
      entries.push(value)
      i += 1
      continue
    }
    if (arg.startsWith('--entry=')) {
      const value = arg.slice('--entry='.length)
      if (!value) throw new Error('--entry 参数值不能为空')
      entries.push(value)
      continue
    }
    throw new Error(`未知参数：${arg}`)
  }
  return { help: false, entries }
}

const main = async () => {
  let parsed
  try {
    parsed = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error(`[SlideCraft check:content] 参数错误：${error.message}`)
    console.error('用法：node scripts/check-content.mjs [--entry <path> ...]')
    process.exitCode = 2
    return
  }

  if (parsed.help) {
    console.log([
      'SlideCraft 内容检查（只检查 defaultLocale 必填项与已提供字段的结构类型）',
      '',
      '用法：',
      '  npm run check:content                         # 默认检查 src/decks/demo/index.ts',
      '  node scripts/check-content.mjs --entry <path> [--entry <path2>]',
      '',
      '不检查是否缺少 ja/en、各语言键集合是否一致或翻译质量。',
    ].join('\n'))
    return
  }

  const entries = parsed.entries.length > 0 ? parsed.entries : [DEFAULT_CONTENT_ENTRY]
  let allOk = true

  for (const entry of entries) {
    const result = await checkDeckContent({ entry })
    if (result.ok) {
      const id = result.deck?.id ?? '(unknown)'
      console.log(`[SlideCraft check:content] PASS ${result.entry} (deck=${id}, slides=${result.deck?.slides?.length ?? 0})`)
    } else {
      allOk = false
      console.error(`[SlideCraft check:content] FAIL ${result.entry} (${result.errors.length} 个问题)`)
      for (const issue of result.errors) {
        console.error(formatContentIssue(issue))
      }
    }
  }

  if (!allOk) process.exitCode = 1
}

main().catch((error) => {
  console.error(`[SlideCraft check:content] 未预期异常：${error instanceof Error ? error.stack : String(error)}`)
  process.exitCode = 1
})

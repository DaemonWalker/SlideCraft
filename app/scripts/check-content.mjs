#!/usr/bin/env node
import { runContentCli } from '@slidecraft/qa/content'

runContentCli(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code
  },
  (error) => {
    console.error(`[SlideCraft check:content] 未预期异常：${error instanceof Error ? error.stack : String(error)}`)
    process.exitCode = 1
  },
)

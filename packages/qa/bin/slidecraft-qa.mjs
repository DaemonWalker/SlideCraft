#!/usr/bin/env node
import { runCli } from '../src/cli.ts'

runCli(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code
  },
  (error) => {
    console.error(`[slidecraft-qa] 未预期异常：${error instanceof Error ? error.stack : String(error)}`)
    process.exitCode = 1
  },
)

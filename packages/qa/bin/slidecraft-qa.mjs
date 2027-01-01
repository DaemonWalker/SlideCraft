#!/usr/bin/env node
import { runCli } from '../dist/cli.js'

runCli(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code
  },
  (error) => {
    console.error(`[slidecraft-qa] 未预期异常：${error instanceof Error ? error.stack : String(error)}`)
    process.exitCode = 1
  },
)

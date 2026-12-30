import { runCli } from '../../src/cli.ts'

const delayMs = Number(process.env.SLIDECRAFT_QA_SELF_SIGNAL_DELAY_MS || 3500)
const signal = process.env.SLIDECRAFT_QA_SELF_SIGNAL || 'SIGINT'
const timer = setTimeout(() => {
  process.emit(signal)
}, delayMs)

try {
  const code = await runCli(process.argv.slice(2))
  clearTimeout(timer)
  process.exitCode = code
} catch (error) {
  clearTimeout(timer)
  console.error(error)
  process.exitCode = 1
}

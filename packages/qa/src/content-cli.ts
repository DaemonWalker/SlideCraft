import { runCli } from './cli.ts'

/** @deprecated Use slidecraft-qa content or runCli(['content', ...]) instead. */
export function runContentCli(argv: string[]): Promise<number> {
  return runCli(['content', ...argv])
}

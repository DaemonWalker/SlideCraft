import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'

const testsDir = path.dirname(fileURLToPath(import.meta.url))
export const QA_ROOT = path.resolve(testsDir, '../..')
export const REPO_ROOT = path.resolve(QA_ROOT, '../..')
export const BIN_PATH = path.join(QA_ROOT, 'bin', 'slidecraft-qa.mjs')
export const FIXTURE_ZH = path.join(QA_ROOT, 'fixtures', 'zh-only')
export const FIXTURE_PARTIAL = path.join(QA_ROOT, 'fixtures', 'partial-en')
export const EXTERNAL_MINIMAL = path.join(REPO_ROOT, 'examples', 'external-minimal')

export const npmCliPath = () => {
  if (process.env.npm_execpath && process.env.npm_execpath.endsWith('.js')) return process.env.npm_execpath
  const winCandidate = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
  if (fsSync.existsSync(winCandidate)) return winCandidate
  const unixCandidate = path.resolve(path.dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js')
  return unixCandidate
}

export function runProcess(command, args, options = {}) {
  const { cwd = REPO_ROOT, env, timeout = 120_000, input } = options
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env: env ? { ...process.env, ...env } : process.env,
      windowsHide: true,
    })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => { stdout += chunk })
    child.stderr.on('data', (chunk) => { stderr += chunk })
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, timeout)
    if (input !== undefined) child.stdin.end(input)
    else child.stdin.end()

    child.on('error', (err) => {
      clearTimeout(timer)
      resolve({ status: null, error: err, stdout, stderr, timedOut, combined: stdout + stderr })
    })
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      resolve({ status: code, signal, stdout, stderr, timedOut, combined: stdout + stderr })
    })
  })
}

export function runQaCli(args, options = {}) {
  return runProcess(process.execPath, [BIN_PATH, ...args], options)
}

export function runNpm(args, options = {}) {
  return runProcess(process.execPath, [npmCliPath(), ...args], options)
}

export function readReport(outDir) {
  const reportPath = path.join(outDir, 'report.json')
  return JSON.parse(fsSync.readFileSync(reportPath, 'utf8'))
}

export function makeTempDir(prefix) {
  return fs.mkdtemp(path.join(os.tmpdir(), `slidecraft-qa-${prefix}-`))
}

export function isPortBindable(port) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => {
      server.close(() => resolve(true))
    })
  })
}

export function isPortListening(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port })
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => {
      socket.destroy()
      resolve(false)
    })
    socket.setTimeout(1500, () => {
      socket.destroy()
      resolve(false)
    })
  })
}

export function listenOnPort(port) {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => resolve(server))
  })
}

export function toPosix(value) {
  return value.split(path.sep).join('/')
}

export function pathToFile(pathname) {
  return pathToFileURL(pathname).href
}

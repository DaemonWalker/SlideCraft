import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(pkgDir, 'dist')
const tmpTypesDir = path.join(pkgDir, '.d.ts-tmp')
const require = createRequire(import.meta.url)

const runNodeTool = (scriptPath, args) => {
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: pkgDir,
    stdio: 'inherit',
  })
  if (result.status !== 0) {
    throw new Error(`core 构建子进程失败（退出码 ${result.status}）：${scriptPath}`)
  }
}

const walkFiles = (dir) => {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full))
    else out.push(full)
  }
  return out
}

const rewriteDtsSpecifiers = (content, fileDir) => {
  let next = content.replace(/(['"])(\.{1,2}\/[^'"\n]+?)\.ts\1/g, '$1$2.js$1')
  next = next.replace(/(['"])(\.{1,2}\/[^'"\n]+?)\1/g, (full, quote, spec) => {
    if (/\.(js|mjs|cjs|vue|css|json)$/.test(spec)) return full
    if (fs.existsSync(path.resolve(fileDir, `${spec}.d.ts`))) return `${quote}${spec}.js${quote}`
    if (fs.existsSync(path.resolve(fileDir, spec, 'index.d.ts'))) {
      return `${quote}${spec.replace(/\/$/, '')}/index.js${quote}`
    }
    return full
  })
  return next
}

fs.rmSync(distDir, { recursive: true, force: true })
fs.rmSync(tmpTypesDir, { recursive: true, force: true })

try {
  runNodeTool(require.resolve('vue-tsc/bin/vue-tsc.js'), ['-p', 'tsconfig.build.json'])

  await build({
    root: pkgDir,
    configFile: false,
    logLevel: 'error',
    plugins: [vue()],
    resolve: { dedupe: ['vue'] },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: true,
      minify: false,
      cssCodeSplit: false,
      lib: {
        entry: path.join(pkgDir, 'src/index.ts'),
        formats: ['es'],
        fileName: () => 'index.js',
        cssFileName: 'style',
      },
      rollupOptions: {
        external: [/^vue(?:\/|$)/, /^@lucide\/vue(?:\/|$)/],
      },
    },
  })

  const cssBundle = path.join(distDir, 'style.css')
  if (!fs.existsSync(cssBundle)) throw new Error('core 构建未产出预期的 CSS bundle：dist/style.css')
  const indexJsPath = path.join(distDir, 'index.js')
  const indexJs = fs.readFileSync(indexJsPath, 'utf8')
  const cssLoaderSnippet = `if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof window.matchMedia === 'function') { void import('./style.css').catch(() => {}); }\n`
  if (!indexJs.includes("./style.css")) {
    fs.writeFileSync(indexJsPath, `${cssLoaderSnippet}${indexJs}`, 'utf8')
  }

  const copyFile = (relFrom, relTo) => {
    const target = path.join(pkgDir, relTo)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.copyFileSync(path.join(pkgDir, relFrom), target)
  }
  copyFile('src/styles/global.css', 'dist/styles/global.css')
  copyFile('src/styles/themes/engineering-blueprint.css', 'dist/styles/themes/engineering-blueprint.css')

  for (const file of walkFiles(tmpTypesDir)) {
    if (!file.endsWith('.d.ts')) continue
    const rel = path.relative(tmpTypesDir, file)
    const target = path.join(distDir, rel)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    const rewritten = rewriteDtsSpecifiers(fs.readFileSync(file, 'utf8'), path.dirname(target))
    fs.writeFileSync(target, rewritten, 'utf8')
  }

  runNodeTool(require.resolve('typescript/bin/tsc'), ['-p', 'tsconfig.vite.json'])

  for (const file of walkFiles(distDir)) {
    if (!file.endsWith('.d.ts')) continue
    const rewritten = rewriteDtsSpecifiers(fs.readFileSync(file, 'utf8'), path.dirname(file))
    fs.writeFileSync(file, rewritten, 'utf8')
  }

  for (const file of walkFiles(distDir)) {
    if (!/\.(?:js|d\.ts)$/.test(file)) continue
    const text = fs.readFileSync(file, 'utf8')
    if (fromOrImportTsPattern(text)) {
      throw new Error(`core dist 残留 .ts 模块说明符：${path.relative(pkgDir, file)}`)
    }
  }

  for (const required of ['index.js', 'index.d.ts', 'vite.js', 'vite.d.ts', 'style.css']) {
    if (!fs.existsSync(path.join(distDir, required))) {
      throw new Error(`core dist 缺少必需产物：${required}`)
    }
  }
} finally {
  fs.rmSync(tmpTypesDir, { recursive: true, force: true })
}

function fromOrImportTsPattern(text) {
  return /(?:from\s+|import\s*\(\s*)['"][^'"]+\.ts['"]/.test(text)
}

import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

export function load(path: string, imports: Record<string, unknown>, globals: Record<string, unknown> = {}) {
  const module = { exports: {} as any }
  runInNewContext(ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, {
    module, exports: module.exports, URL, ...globals,
    require(name: string) {
      if (!(name in imports)) throw new Error(`Unexpected import: ${name}`)
      return imports[name]
    },
    console: { error() {}, warn() {}, log() {} },
  }, { filename: path })
  return module.exports
}


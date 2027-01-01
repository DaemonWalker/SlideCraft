import { QaSetupError } from './browser.ts'

export class QaPeerMissingError extends QaSetupError {
  packageName: string

  constructor(packageName: string, message?: string) {
    super(
      'qa-peer-missing',
      message ?? `缺少 content 检查所需的 peer 依赖包 ${packageName}，请在课件项目中安装该依赖（npm install -D ${packageName}）。`,
    )
    this.name = 'QaPeerMissingError'
    this.packageName = packageName
  }
}

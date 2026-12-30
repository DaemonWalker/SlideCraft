export class QaPeerMissingError extends Error {
  packageName: string
  code = 'qa-peer-missing'

  constructor(packageName: string) {
    super(`缺少 content 检查所需的 peer 依赖包 ${packageName}，请在课件项目中安装该依赖。`)
    this.name = 'QaPeerMissingError'
    this.packageName = packageName
  }
}

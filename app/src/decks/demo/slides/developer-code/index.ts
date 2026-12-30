import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'developer-code',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '面向开发培训的代码表达',
      section: '开发培训组件',
      duration: '代码与配置',
      notes: '展示 CodeBlock 的行号、指定行和错误行高亮，以及 CodeDiff、TerminalBlock 和 ConfigBlock 的组合方式。',
      eyebrow: '04 · 代码与配置',
      subtitle: '从源码、变更到命令输出和环境配置，保持一致的阅读体验。',
      footer: '代码讲解组件',
      configCaption: '应用环境配置',
      configEntries: [
        {
          key: 'APP_ENV',
          value: 'training',
          description: '标识当前运行环境。',
        },
        {
          key: 'API_BASE_URL',
          value: 'http://localhost:8080',
          description: '本地开发服务的接口地址。',
        },
        {
          key: 'DB_PASSWORD',
          value: 'local-only-password',
          sensitive: true,
          description: '敏感值默认掩码显示，不要在课件中放入真实密钥。',
        },
      ],
    },
    ja: {
      title: '開発者トレーニングのためのコード表現',
      section: '開発者向けコンポーネント',
      duration: 'コードと設定',
      notes: 'CodeBlock の行番号、指定行とエラー行のハイライトに加え、CodeDiff、TerminalBlock、ConfigBlock の組み合わせを紹介します。',
      eyebrow: '04 · コードと設定',
      subtitle: 'ソース、差分、コマンド出力、環境設定を統一された見た目で表示します。',
      footer: 'コード解説コンポーネント',
      configCaption: 'アプリケーション環境設定',
      configEntries: [
        {
          key: 'APP_ENV',
          value: 'training',
          description: '現在の実行環境を識別します。',
        },
        {
          key: 'API_BASE_URL',
          value: 'http://localhost:8080',
          description: 'ローカル開発サービスの API アドレスです。',
        },
        {
          key: 'DB_PASSWORD',
          value: 'local-only-password',
          sensitive: true,
          description: '機密値は既定でマスクします。実際のキーは教材に含めないでください。',
        },
      ],
    },
    en: {
      title: 'Code communication for developer training',
      section: 'Developer components',
      duration: 'Code and configuration',
      notes: 'Demonstrate CodeBlock line numbers, highlighted lines, and error lines, together with CodeDiff, TerminalBlock, and ConfigBlock.',
      eyebrow: '04 · Code and configuration',
      subtitle: 'Source, diffs, command output, and configuration in a consistent format.',
      footer: 'Code walkthrough components',
      configCaption: 'Application environment',
      configEntries: [
        {
          key: 'APP_ENV',
          value: 'training',
          description: 'Identifies the current runtime environment.',
        },
        {
          key: 'API_BASE_URL',
          value: 'http://localhost:8080',
          description: 'API address of the local development service.',
        },
        {
          key: 'DB_PASSWORD',
          value: 'local-only-password',
          sensitive: true,
          description: 'Sensitive values are masked. Never include real secrets.',
        },
      ],
    },
  },
})

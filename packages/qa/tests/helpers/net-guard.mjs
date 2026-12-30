import net from 'node:net'

const originalListen = net.Server.prototype.listen
globalThis.__slidecraftQaListenCalls = []

net.Server.prototype.listen = function patchedListen(...args) {
  const first = args[0]
  const isPipe = typeof first === 'string'
  globalThis.__slidecraftQaListenCalls.push(isPipe ? String(first) : (typeof first === 'object' && first !== null ? first.port : first))
  if (!isPipe && process.env.SLIDECRAFT_QA_NET_GUARD !== 'record') {
    throw new Error(`[net-guard] 禁止监听 TCP 端口：${JSON.stringify(first)}`)
  }
  return originalListen.apply(this, args)
}

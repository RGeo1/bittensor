import { useState } from 'react'
import { ArrowRight, BadgeCheck, RefreshCw, ShieldCheck } from 'lucide-react'
import { api, engine, message, registered, short, type Agent, type Miner } from './api'
import { Warning, type Connection } from './shared'
export type Query<T> = { data?: T; error: string; refresh: () => Promise<void> }
export function Identity({
  link,
  miner,
  agent,
  enter,
}: {
  link: Connection
  miner: Query<Miner>
  agent: Agent
  enter?: () => void
}) {
  const [confirm, setConfirm] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(sessionStorage.pending)
  const m = miner.data,
    ok = registered(m) && !miner.error
  const key = JSON.stringify([
    link.net?.genesisHash,
    link.net?.netuid,
    m?.walletAlias,
    m?.hotkey,
    m?.registrationCost,
  ])
  const wallet = JSON.stringify([link.net?.genesisHash, link.net?.netuid, m?.walletAlias, m?.hotkey])
  async function register() {
    if (!m?.walletAlias || key !== confirm || busy || !link.ready || m.registered || pending === wallet)
      return
    setBusy(true)
    setError('')
    setConfirm('')
    try {
      const r = await api.register(m.walletAlias)
      if (r.status === 'pending') {
        sessionStorage.pending = wallet
        setPending(wallet)
      }
    } catch (e) {
      setError(message(e))
    } finally {
      await miner.refresh()
      setBusy(false)
    }
  }
  return (
    <div className="identity">
      <div className="line">
        <BadgeCheck className="mint" />
        <strong>
          {agent.avatar.name} · {engine(agent.engine)}
        </strong>
      </div>
      <dl>
        <dt>本地子网</dt>
        <dd>SN {link.net?.netuid ?? '—'}</dd>
        <dt>开发钱包</dt>
        <dd>{m?.walletAlias ?? '—'}</dd>
        <dt>Miner Hotkey</dt>
        <dd title={m?.hotkey ?? ''}>{short(m?.hotkey)}</dd>
        <dt>{link.ready ? '链上身份' : '最近身份'}</dt>
        <dd>
          {miner.error
            ? '未知'
            : ok
              ? 'Miner UID ' + m?.uid
              : m?.registered === false
                ? '未注册'
                : '查询中'}
        </dd>
      </dl>
      <small className="line">
        <ShieldCheck size={16} />
        只读取你选择的材料，每次签名都需要你确认。
      </small>
      <Warning text={miner.error || error} retry={miner.refresh} />
      {!ok && m && !m.registered && (
        <div className="notice">
          本地注册成本 {m.registrationCost} TAO · 仅用开发余额
          {busy || pending === wallet ? (
            <p>正在查询注册结果，请勿重复注册。</p>
          ) : confirm === key ? (
            <>
              <p>
                确认使用 {m.walletAlias} 注册到 SN {link.net?.netuid}？
              </p>
              <div className="line">
                <button className="secondary" onClick={() => setConfirm('')}>
                  取消
                </button>
                <button className="primary" disabled={!link.ready || !!miner.error} onClick={register}>
                  确认注册
                </button>
              </div>
            </>
          ) : (
            <button
              className="secondary full"
              disabled={!link.ready || !m.walletAlias || m.registrationCost == null || !!miner.error}
              onClick={() => setConfirm(key)}
            >
              注册本地 Miner
            </button>
          )}
        </div>
      )}
      {enter ? (
        <button className="primary full" onClick={enter}>
          {ok ? '进入像素城市' : '先探索城市'}
          <ArrowRight />
        </button>
      ) : (
        <button className="secondary full" onClick={miner.refresh}>
          <RefreshCw />
          重新查询身份
        </button>
      )}
    </div>
  )
}

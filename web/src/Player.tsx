import { useState, useEffect } from 'react'
import {
  ArrowRight,
  Bot,
  ChevronLeft,
  Dices,
  Factory,
  Palette,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { api, message, registered, type Agent } from './api'
import { Brand, NetworkButton, Warning, useNetwork, usePoll } from './shared'
import { Identity } from './Identity'
import { Scene } from './Scene'
import World from './World'
import './player.css'

const styles = ['白发、蓝色外套', '粉发、紫色外套', '黑发、绿色外套', '金发、红色外套', '蓝发、白色外套']
function saved(): Agent | undefined {
  try {
    return JSON.parse(sessionStorage.agent)
  } catch {
    return undefined
  }
}
export default function Player({ world }: { world: boolean }) {
  const [agent, setAgent] = useState<Agent | undefined>(world ? saved() : undefined)
  const [name, setName] = useState(saved()?.avatar.name ?? 'Oracle'),
    [look, setLook] = useState(sessionStorage.look || styles[0])
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const link = useNetwork()
  const miner = usePoll(api.miner, 2000, !!agent, agent?.avatar.name)
  useEffect(() => {
    if (registered(miner.data)) sessionStorage.removeItem('pending')
  }, [miner.data])
  const nickname = name.trim()
  const avatar = agent?.avatar ?? { name: nickname || 'Oracle', hair: look, coat: look }
  async function connect() {
    if (busy || !nickname || Array.from(nickname).length > 16) return
    setBusy(true)
    setError('')
    try {
      const { avatar, engine, capabilities } = await api.connect(nickname, look)
      sessionStorage.agent = JSON.stringify({ avatar, engine, capabilities })
      sessionStorage.look = look
      setAgent({ avatar, engine, capabilities, sessionId: '' })
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  if (world && agent) return <World link={link} agent={agent} miner={miner} />
  return (
    <div className="home">
      <div className="art">
        <Scene home avatar={avatar} />
        <div className="nametag">{avatar.name}</div>
      </div>
      <header>
        <Brand />
        <div className="line">
          <NetworkButton link={link} />
          <a className="pill ownerLink" href="/owner" target="_blank" rel="noopener">
            <Factory />
            Owner 控制台
          </a>
        </div>
      </header>
      <main>
        {!agent ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void connect()
            }}
          >
            <div className="eyebrow">
              <span />
              BITTENSOR <b>/</b> LOCALNET
            </div>
            <h1>
              带上你的 <span>Agent</span>，<br />
              完成第一份子网委托
            </h1>
            <div className="fields">
              <label>
                角色昵称
                <div className="field">
                  <UserRound />
                  <input
                    required
                    maxLength={16}
                    aria-label="角色昵称"
                    autoComplete="off"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <small>{Array.from(name).length}/16</small>
                </div>
              </label>
              <label>
                角色外观
                <div className="field">
                  <Palette />
                  <input
                    aria-label="角色外观"
                    placeholder={styles[0]}
                    value={look}
                    onChange={(e) => setLook(e.target.value)}
                  />
                  <button
                    type="button"
                    title="换个造型"
                    aria-label="换个造型"
                    onClick={() => setLook(styles[(styles.indexOf(look) + 1) % styles.length])}
                  >
                    <Dices />
                  </button>
                </div>
              </label>
              <Warning
                text={error || link.detail}
                retry={() => {
                  setError('')
                  void link.refresh()
                }}
              />
              <button className="primary full start" disabled={busy || !nickname}>
                <Bot />
                {busy ? '正在连接…' : '启动本机 Agent'}
                <ArrowRight />
              </button>
              <small className="line permission">
                <ShieldCheck size={16} />
                仅访问所选材料，签名前需你亲自确认
              </small>
            </div>
          </form>
        ) : (
          <div className="fields">
            <button className="quiet" onClick={() => setAgent(undefined)}>
              <ChevronLeft />
              编辑角色
            </button>
            <h2>本机 Agent 已就绪</h2>
            <Warning text={link.detail} retry={link.refresh} />
            <Identity link={link} miner={miner} agent={agent} enter={() => location.assign('/world')} />
          </div>
        )}
      </main>
    </div>
  )
}

import { useState } from 'react'
import { CopyPlus, Factory, LogIn, Send, FilePlus2, ArrowLeft } from 'lucide-react'
import { api, clock, engine, message, preview, short, type Template, type Task } from './api'
import {
  Brand,
  Checks,
  CopyId,
  Draft,
  NetworkButton,
  TaskList,
  Warning,
  statusText,
  useNetwork,
  usePoll,
} from './shared'

function Submission({ task, clone }: { task: Task; clone: () => void }) {
  const running = ['running', 'validating'].includes(task.status)
  const {
    data: s,
    error,
    refresh,
  } = usePoll(
    () => api.result(task.taskId, task.attemptId!),
    running ? 1000 : 0,
    !!task.attemptId,
    task.taskId + task.attemptId + task.status,
  )
  return (
    <section className="box pad">
      <div className="spread">
        <h3>{task.title}</h3>
        <em>{statusText(task.status)}</em>
      </div>
      <CopyId value={task.taskId} />
      <p>{task.description}</p>
      <button className="secondary" onClick={clone}>
        <CopyPlus />
        复制为新任务
      </button>
      <Warning text={error} retry={refresh} />
      {s ? (
        <>
          <h4>最近提交 · {engine(s.engine)}</h4>
          <p>
            {s.sources.find((x) => x.id === s.sourceId)?.label || '尚未选择材料'} ·{' '}
            {s.events.at(-1)?.message}
          </p>
          <Warning text={s.error?.message} />
          <Checks snap={s} />
          <Draft snap={s} />
        </>
      ) : (
        <p>尚无提交记录</p>
      )}
    </section>
  )
}

export default function Owner() {
  const link = useNetwork()
  const [auth, setAuth] = useState(sessionStorage.owner === 'yes'),
    [code, setCode] = useState('')
  const [template, setTemplate] = useState<Template>(),
    [product, setProduct] = useState('')
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [selected, select] = useState(''),
    [published, setPublished] = useState('')
  const tasks = usePoll(api.tasks, 2000, auth)
  const items = tasks.data?.items ?? []
  const task = items.find((t) => t.taskId === selected)
  const value = product.trim()
  const draft = template && {
    ...template,
    answerKey: { ...template.answerKey, product: value },
    sources: template.sources.map((s) => ({
      ...s,
      text: s.text.split(template.answerKey.product).join(value),
    })),
  }
  function logOut() {
    sessionStorage.removeItem('owner')
    setAuth(false)
    setTemplate(undefined)
    select('')
    setPublished('')
    setError('')
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  function load(id?: string) {
    void run(async () => {
      const t = await api.template(id)
      setTemplate(t)
      setProduct(t.answerKey.product)
      select('')
      setPublished('')
    })
  }
  function publish() {
    if (!draft || !value) return
    void run(async () => {
      const r = await api.publish(draft)
      setPublished(r.taskId)
      select(r.taskId)
      setTemplate(undefined)
      await tasks.refresh()
    })
  }
  return (
    <div className="owner">
      <header>
        <Brand />
        <span className="smallcap">OWNER / 工厂控制台</span>
        <NetworkButton link={link} />
      </header>
      <main>
        <div className="spread">
          <h2>情报工厂</h2>
          <span className="muted">
            SN {link.net?.netuid ?? '—'}　 Owner {short(link.net?.owner)}　 #{link.net?.block ?? '—'} ·{' '}
            {clock(link.net?.lastSyncAt)}
          </span>
        </div>
        <Warning text={link.detail} retry={link.refresh} />
        {!auth ? (
          <form
            className="box pad login"
            onSubmit={(e) => {
              e.preventDefault()
              void run(async () => {
                const { role } = await api.login(code.trim())
                setCode('')
                if (role === 'owner') {
                  sessionStorage.owner = 'yes'
                  setAuth(true)
                }
              })
            }}
          >
            <Factory className="mint" size={38} />
            <h2>Owner 登录</h2>
            {preview ? (
              <p>预览会话仅用于演练。请在同一浏览器的另一个标签页打开玩家入口。</p>
            ) : (
              <label>
                本机一次性管理码
                <input
                  autoComplete="off"
                  type="password"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="输入服务启动时生成的管理码"
                />
              </label>
            )}
            <Warning text={error} />
            <button className="primary full" disabled={busy}>
              <LogIn />
              {preview ? '进入 Owner 预览' : '登录控制台'}
            </button>
          </form>
        ) : (
          <>
            <div className="spread toolbar">
              <button className="primary" onClick={() => load()} disabled={busy}>
                <FilePlus2 />
                载入示例
              </button>
              <button className="quiet" onClick={logOut}>
                重新登录
              </button>
            </div>
            <Warning text={error || tasks.error} retry={tasks.refresh} />
            {published && (
              <div className="notice">
                发布成功　
                <CopyId value={published} />
              </div>
            )}
            <div className="columns">
              <section className="box pad">
                <h3>委托记录 · {items.length}</h3>
                <TaskList
                  items={items}
                  selected={selected}
                  choose={(id) => {
                    select(id)
                    setTemplate(undefined)
                    setPublished('')
                  }}
                />
              </section>
              {draft ? (
                <section className="box pad edit">
                  <div className="spread">
                    <h3>新委托</h3>
                    <button className="quiet" onClick={() => setTemplate(undefined)}>
                      <ArrowLeft />
                      取消
                    </button>
                  </div>
                  <strong>{draft.title}</strong>
                  <p>{draft.description}</p>
                  <label>
                    产品名称
                    <input value={product} maxLength={60} onChange={(e) => setProduct(e.target.value)} />
                  </label>
                  {draft.sources.map((s) => (
                    <blockquote key={s.id}>
                      <b>
                        {s.label} · {s.id}
                      </b>
                      <br />
                      {s.text}
                    </blockquote>
                  ))}
                  <div className="notice">
                    标准答案 · 仅 Owner 可见
                    <br />
                    {draft.answerKey.company} / {value} / {draft.answerKey.eventDate}
                  </div>
                  <p>
                    {draft.ttlSeconds} 秒　·　首次通过 {draft.rewardXp} XP
                  </p>
                  <button
                    className="primary full"
                    disabled={!value || busy || !link.ready}
                    onClick={publish}
                  >
                    <Send />
                    发布到情报工厂
                  </button>
                </section>
              ) : task ? (
                <Submission task={task} clone={() => load(task.taskId)} />
              ) : (
                <section className="box pad empty">
                  <Factory size={46} />
                  <h3>准备发布第一份委托</h3>
                  <p>载入示例，修改产品名后即可发布。</p>
                </section>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  )
}

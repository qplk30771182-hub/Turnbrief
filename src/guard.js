// The quota decision is independent of elapsed time, text in logs and model output.
export function decideQuota(response, now=Date.now()) {
  const bucket=response?.rateLimitsByLimitId?.codex ?? response?.rateLimits
  if (!bucket || (bucket.limitId && bucket.limitId!=='codex')) throw Error('unknown-quota')
  const windows=[bucket.primary,bucket.secondary].filter(Boolean)
  const blocked=windows.filter(w=>w.usedPercent>=100)
  if (bucket.spendControlReached || bucket.individualLimit?.remainingPercent<=0 ||
      (bucket.rateLimitReachedType && bucket.rateLimitReachedType!=='rate_limit_reached'))
    throw Error('spend-control')
  if (response.ordinaryUsageAllowed===true && !blocked.length && !bucket.rateLimitReachedType)
    return {ready:true}
  if (response.ordinaryUsageAllowed!==false) throw Error('unknown-quota')
  const reset=Math.max(0,...blocked.map(w=>Number.isFinite(w.resetsAt)?w.resetsAt*1000:0))
  // A reset time only schedules the next read. It never authorizes a turn.
  return {ready:false,checkAt:reset>now ? reset+30000 : now+15*60000}
}

export const followUp='Continue the user’s unfinished work from the quota interruption in this same project. Check current files, running processes and completed steps first. Never repeat completed work or duplicate side effects. If already done, summarize and stop. Stay within the original request. Do not publish, send messages, spend money, delete data or change permissions. If approval or clarification is needed, stop and explain.'
export const validId=id=>typeof id==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)

const isQuota=t=>t?.status==='failed' && ['usageLimitExceeded','rateLimitExceeded'].includes(t.error?.codexErrorInfo)
export function supervisor({rpc,sleep,now=Date.now,log=()=>{},deadline,checkProject,lock=()=>{},write=false}) {
  let account,login,threadId
  const remaining=()=>deadline-now()
  async function pause(ms) {
    if (remaining()<=0) throw Error('deadline')
    await sleep(Math.min(ms,remaining()))
    if (remaining()<=0) throw Error('deadline')
  }
  async function quota() {
    const identity=(await rpc.call('account/read',{refreshToken:false})).account
    if (identity?.type!=='chatgpt') throw Error('chatgpt-required')
    const res=await rpc.call('account/rateLimits/read',{excludeResetCreditDetails:true})
    if ((account!==undefined || login!==undefined) && (account!==res.accountId || login!==identity.email)) throw Error('account-changed')
    if (!res.accountId && !identity.email) throw Error('unknown-account')
    account=res.accountId
    login=identity.email
    return res
  }
  async function waitForAvailability(requireBlock) {
    let first=true
    while (true) {
      if (remaining()<=0) throw Error('deadline')
      const gate=decideQuota(await quota(),now())
      if (gate.ready) {
        if (requireBlock && first) throw Error('quota-not-confirmed')
        return
      }
      first=false
      log('waiting',gate.checkAt)
      while (now()<gate.checkAt) await pause(Math.min(60000,gate.checkAt-now()))
    }
  }
  function verifyThread(thread) {
    if (thread?.id!==threadId || !checkProject(thread.cwd) || thread.modelProvider!=='openai')
      throw Error('different-thread-or-project')
    return thread.turns?.at(-1)
  }
  async function inspect() {
    const {thread}=await rpc.call('thread/read',{threadId,includeTurns:true})
    const last=verifyThread(thread)
    if (!last?.id) throw Error('no-turn')
    return {last,active:thread.status?.type==='active' || last.status==='inProgress'}
  }
  const options={sandbox:write?'workspace-write':'read-only',approvalPolicy:'on-request',approvalsReviewer:'user'}
  function verifyPermissions(r) {
    if (r.modelProvider!=='openai' || r.sandbox?.type!==(write?'workspaceWrite':'readOnly') ||
        r.sandbox.networkAccess!==false || r.approvalPolicy!=='on-request' ||
        (r.approvalsReviewer && r.approvalsReviewer!=='user'))
      throw Error('permissions')
  }
  async function send(prompt) {
    if (remaining()<=0) throw Error('deadline')
    log('starting')
    const {turn}=await rpc.call('turn/start',{threadId,input:[{type:'text',text:prompt,text_elements:[]}]})
    if (!turn?.id) throw Error('missing-turn')
    if (turn.status!=='inProgress') return turn
    return rpc.completion(threadId,turn.id,remaining())
  }
  async function run({id,task,cwd,watch=false}) {
    if (!watch && !task?.trim()) throw Error('missing-task')
    let turn
    if (id) {
      if (!validId(id)) throw Error('invalid-id')
      threadId=id
      lock(id)
      const initial=await inspect()
      await quota()
      if (watch) {
        turn=initial.last
        let current=initial
        log('watching')
        while (current.active) {
          await pause(30000)
          current=await inspect()
          if (current.last.id!==turn.id) throw Error('thread-changed')
        }
        turn=current.last
      } else {
        if (initial.active) throw Error('already-running')
        await waitForAvailability(false)
        const resumed=await rpc.call('thread/resume',{threadId,...options})
        verifyPermissions(resumed)
        const tail=verifyThread(resumed.thread)
        if (tail?.id!==initial.last.id || tail.status!==initial.last.status || resumed.thread.status?.type==='active')
          throw Error('thread-changed')
        turn=await send(task)
      }
    } else {
      if (!task || watch) throw Error('missing-task')
      await waitForAvailability(false)
      const r=await rpc.call('thread/start',{cwd,...options})
      verifyPermissions(r)
      threadId=r.thread?.id
      if (!validId(threadId)) throw Error('invalid-id')
      verifyThread(r.thread)
      lock(threadId)
      log('created',threadId)
      turn=await send(task)
    }
    if (!isQuota(turn)) return turn.status
    log('quota-failure')
    await waitForAvailability(true)
    const before=await inspect()
    if (before.active || before.last.id!==turn.id || !isQuota(before.last)) throw Error('thread-changed')
    if (watch) {
      const r=await rpc.call('thread/resume',{threadId,...options})
      verifyPermissions(r)
      const tail=verifyThread(r.thread)
      if (r.thread.status?.type==='active' || tail?.id!==turn.id || !isQuota(tail)) throw Error('thread-changed')
    }
    if (!decideQuota(await quota(),now()).ready) throw Error('quota-changed')
    const final=await inspect()
    if (final.active || final.last.id!==turn.id || !isQuota(final.last)) throw Error('thread-changed')
    log('retry-once')
    // Never resubmit the original prompt or replay a failed transport request.
    return (await send(followUp)).status
  }
  return run
}

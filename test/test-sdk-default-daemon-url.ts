/**
 * test/test-sdk-default-daemon-url.ts
 *
 * Pins the default local-daemon URL. @synoi/gateway-lite listens on 127.0.0.1:8787
 * by default (SYNOI_LITE_PORT / PORT override), so a local-mode gate() call with
 * no daemonUrl and no SYNOI_DAEMON_URL must target that port. It previously
 * defaulted to 7990, a port nothing in the stack listens on.
 *
 *   SDK-DEFAULT-URL   no daemonUrl, no env -> POST http://127.0.0.1:8787/local/gate
 *   SDK-ENV-OVERRIDE  SYNOI_DAEMON_URL wins over the default
 *   SDK-CFG-OVERRIDE  explicit daemonUrl wins over env
 *
 * No em dashes. No AI attribution.
 */
import { gate } from '../src/index'

function assert(cond: unknown, msg: string): void {
  if (!cond) { console.error('FAIL:', msg); process.exit(1) }
  console.log('OK  ', msg)
}

const PENDING = 'oid-' + 'a'.repeat(64)
const RECEIPT = 'oid-' + 'b'.repeat(64)

function stub(): { f: typeof fetch; urls: string[] } {
  const urls: string[] = []
  const f = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : (input as URL).toString()
    urls.push(url)
    const body = url.includes(`/local/gate/${PENDING}`)
      ? { pending_oid: PENDING, status: 'allowed', decision: 'allow', receipt_oid: RECEIPT }
      : { pending_oid: PENDING, status: 'pending', challenge_nonce: 'nc' }
    return new Response(JSON.stringify(body), {
      status: url.includes(`/local/gate/${PENDING}`) ? 200 : 201,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch
  return { f, urls }
}

async function run(cfg: { daemonUrl?: string }): Promise<string[]> {
  const { f, urls } = stub()
  await gate({ tool_name: 't', tool_input: {} }, () => 'ok',
    { local: true, bundle_oid: 'capbundle/1', fetcher: f, ...cfg })
  return urls
}

async function main(): Promise<void> {
  delete process.env['SYNOI_DAEMON_URL']
  const d = await run({})
  assert(d[0] === 'http://127.0.0.1:8787/local/gate', `SDK-DEFAULT-URL: first call is 8787 (got ${d[0]})`)
  assert(d.every(u => u.startsWith('http://127.0.0.1:8787/')), 'SDK-DEFAULT-URL: every call uses 8787')

  process.env['SYNOI_DAEMON_URL'] = 'http://127.0.0.1:9001'
  const e = await run({})
  assert(e.every(u => u.startsWith('http://127.0.0.1:9001/')), 'SDK-ENV-OVERRIDE: env var wins over default')

  const c = await run({ daemonUrl: 'http://127.0.0.1:9002' })
  assert(c.every(u => u.startsWith('http://127.0.0.1:9002/')), 'SDK-CFG-OVERRIDE: explicit daemonUrl wins over env')
  delete process.env['SYNOI_DAEMON_URL']

  console.log('\nAll SDK default daemon URL tests passed.')
}
main().catch(err => { console.error('Test failed:', err); process.exit(1) })

import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { AUDIT_KEEP, readAudit, record } from '../src/audit'
import { makeTestSandbox, migrate } from './helpers'

beforeAll(migrate)

/**
 * The activity log is a table a visitor can write to without a limit: changing a
 * member's role or the gate records a row each time. It is bounded where it is
 * written, per sandbox.
 */
describe('how much activity a sandbox keeps', () => {
  it('keeps the newest and drops the rest, in that sandbox only', async () => {
    const noisy = await makeTestSandbox()
    const quiet = await makeTestSandbox()
    await record(env.DB, quiet.id, 'qa', 'sign-in', 'the only one')
    const before = await countOf(quiet.id)

    for (let i = 0; i < AUDIT_KEEP + 5; i++) {
      await record(env.DB, noisy.id, 'admin', 'gate-changed', `n${i}`)
    }

    expect(await countOf(noisy.id)).toBe(AUDIT_KEEP)
    const kept = await readAudit(env.DB, noisy.id)
    expect(kept[0]?.detail).toBe(`n${AUDIT_KEEP + 4}`)
    expect(kept.at(-1)?.detail).toBe('n5')
    expect(await countOf(quiet.id)).toBe(before)
  })
})

const countOf = async (sandboxId: string) =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log WHERE sandbox_id = ?1')
    .bind(sandboxId)
    .first<{ n: number }>())!.n

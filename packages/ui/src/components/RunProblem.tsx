import { useEffect, useState, type CSSProperties } from 'react'
import { api, type Run, type RunDetails, type RunFailure } from '../api'
import { failureSummary, flakySummary, hasTestList, problemNote, where } from '../run-problem'
import { c, mono, status as sc } from '../theme'

/**
 * Why a run did not pass, in the detail row — and which tests a passing one had
 * to try twice.
 *
 * The row says "2 failed" and a bar; this says which two. Fetched when the row
 * is opened rather than carried by the list: a page of rows each holding twenty
 * messages is a payload the list should not become, and most rows are never
 * opened.
 */
export function RunProblem({ run }: { run: Run }) {
  const note = problemNote(run)
  if (note) return <p style={s.note}>{note}</p>
  if (!hasTestList(run)) return null
  return <FailureLoader run={run} />
}

type Loaded =
  { state: 'loading' } | { state: 'failed' } | { state: 'ready'; details: RunDetails | null }

function FailureLoader({ run }: { run: Run }) {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })

  useEffect(() => {
    // Not applied if the row is closed, or another opened, before it answers.
    let live = true
    setLoaded({ state: 'loading' })
    api
      .run(run.id)
      .then((r) => live && setLoaded({ state: 'ready', details: r.details }))
      .catch(() => live && setLoaded({ state: 'failed' }))
    return () => {
      live = false
    }
  }, [run.id])

  return <FailureList run={run} loaded={loaded} />
}

/** The presentation, apart from the fetch, so each state can be rendered. */
export function FailureList({ run, loaded }: { run: Run; loaded: Loaded }) {
  if (loaded.state === 'loading') return <p style={s.note}>Loading the tests…</p>
  if (loaded.state === 'failed') return <p style={s.note}>Could not load the tests for this run.</p>
  const { details } = loaded
  const flaky = details?.flaky ?? []
  const failures = details?.failures ?? []
  return (
    <>
      {run.status === 'failed' && failures.length === 0 && (
        <p style={s.note}>
          This result did not say which tests failed.
          {run.reportUrl ? ' The report has them.' : ''}
        </p>
      )}
      {details && failures.length > 0 && (
        <TestList
          label="Failures"
          heading={failureSummary(details, run.failed)}
          tests={failures}
          tone="fail"
        />
      )}
      {flaky.length > 0 && (
        <TestList
          label="Flaky tests"
          heading={flakySummary(flaky.length)}
          tests={flaky}
          tone="flaky"
        />
      )}
    </>
  )
}

function TestList({
  label,
  heading,
  tests,
  tone,
}: {
  label: string
  heading: string
  tests: RunFailure[]
  tone: 'fail' | 'flaky'
}) {
  // Text, so the themed colours and their 4.5:1, not the status mark's 3:1.
  const text = tone === 'fail' ? c.danger : c.warn
  const mark = tone === 'fail' ? sc.fail : c.warn
  return (
    <section style={s.wrap} aria-label={label}>
      <h3 style={{ ...s.heading, color: text }}>{heading}</h3>
      <ul style={s.list}>
        {tests.map((f, i) => (
          <li
            key={`${f.style}-${f.file}-${f.title}-${i}`}
            style={{ ...s.item, borderLeft: `3px solid ${mark}` }}
          >
            <div style={s.title}>{f.title}</div>
            <div style={s.meta}>
              <span style={mono}>{where(f)}</span>
              {f.style && <span style={s.chip}>{f.style}</span>}
              {f.tags.map((t) => (
                <span key={t} style={s.chip}>
                  @{t}
                </span>
              ))}
            </div>
            {f.message && <div style={s.message}>{f.message}</div>}
          </li>
        ))}
      </ul>
    </section>
  )
}

const s: Record<string, CSSProperties> = {
  note: { margin: '14px 0 0', fontSize: 13, color: c.t3, lineHeight: 1.5 },
  wrap: { marginTop: 16 },
  heading: { margin: '0 0 8px', fontSize: 13, fontWeight: 600 },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 },
  item: {
    padding: '9px 12px',
    background: c.card,
    border: `1px solid ${c.border}`,
    borderRadius: 8,
  },
  title: { fontSize: 13, fontWeight: 600, color: c.t1 },
  meta: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    fontSize: 12,
    color: c.t4,
  },
  chip: {
    ...mono,
    fontSize: 11,
    padding: '0 6px',
    border: `1px solid ${c.border}`,
    borderRadius: 5,
    color: c.t4,
  },
  message: {
    ...mono,
    marginTop: 6,
    fontSize: 12,
    color: c.t2,
    lineHeight: 1.45,
    overflowWrap: 'anywhere',
  },
}

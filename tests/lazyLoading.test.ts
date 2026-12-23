/** Code splitting must not change behaviour: guides, drills and charts load on demand and then work as before. */
import assert from 'node:assert/strict'
import { after, describe, it } from 'node:test'
import { setupStores } from './support/storeHarness'

const h = await setupStores('2026-12-21T03:00:00Z')
const s = await h.boot()

describe('loaded on demand', () => {
  after(() => h.reset())

  it('study guides and interview drills arrive after start-up', async () => {
    await s.learning.loadGuides()
    assert.equal(s.learning.guidesReady, true)
    const seeded = s.learning.topics.find((t) => !t.isCustom)!
    const guide = s.learning.guideForTopic(seeded)
    assert.ok(guide && guide.objectives.length > 0, 'roadmap topic has its built-in guide')
    assert.ok(s.learning.drillForWeek(1, 1)?.questions.length)
  })

  it('a custom topic still shows its own guide', () => {
    const custom = { ...s.learning.topics[0]!, id: 'custom-x', isCustom: true, guide: { objectives: ['Mine'], concepts: [], resources: [], exercises: [], interviewQuestions: [], outcome: '', doneWhen: 'Done' } }
    assert.deepEqual(s.learning.guideForTopic(custom as never)?.objectives, ['Mine'])
  })

  it('Chart.js loads once with the bar and line parts registered', async () => {
    const { loadChart } = await import('@/utils/loadChart')
    const [a, b] = await Promise.all([loadChart(), loadChart()])
    assert.equal(a, b, 'cached')
    assert.ok(a.registry.getController('bar'))
    assert.ok(a.registry.getController('line'))
  })
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { biteClock, biteDuration } from '../apps/web/src/desktop/bite.ts'

test('吸气、拖住、提前放手、吞咽、取消与重复投喂连续衔接', () => {
  for (const hold of [0, 40, 190, 385, 550, 1070, 4500]) {
    const clock = biteClock()
    const neutral = clock.sample(0)
    clock.set('hungry', 0)
    const before = clock.sample(hold)
    clock.set('eating', hold)
    assert.deepEqual(clock.sample(hold), before)
    let max = 0,
      last = before
    for (let frame = 1; frame <= 95; frame++) {
      const next = clock.sample(hold + (frame * 1000) / 60)
      max = Math.max(max, next.open)
      assert.ok(Math.abs(next.open - last.open) < 0.08, 'no jump at 60 fps')
      assert.ok(next.wide >= 0 && next.wide < 1.2)
      last = next
    }
    assert.ok(max >= 0.99)
    assert.deepEqual(clock.sample(hold + biteDuration()), neutral)
    assert.equal(clock.playing(hold + biteDuration()), false)
    clock.set('hungry', 7000)
    const cancel = clock.sample(7000 + hold)
    clock.set('rest', 7000 + hold)
    assert.deepEqual(clock.sample(7000 + hold), cancel)
    assert.deepEqual(clock.sample(7350 + hold), neutral)
    clock.set('eating', 13000)
    const again = clock.sample(13600)
    clock.set('eating', 13600)
    assert.deepEqual(clock.sample(13600), again)
  }
})

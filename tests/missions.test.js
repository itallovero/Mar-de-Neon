import assert from 'node:assert/strict'
import test from 'node:test'
import { createMissions } from '../src/missions.js'

function fixture() {
  let stored = null
  const storage = {
    getItem: () => stored,
    setItem: (key, value) => { stored = value },
  }
  const notifications = []
  const sounds = []
  const heat = []
  const hooks = {
    notify: (message) => notifications.push(message),
    sound: (name) => sounds.push(name),
    addHeat: (level) => heat.push(level),
  }
  const game = createMissions(hooks, storage)
  const player = { x: 0, z: 12, yaw: 0, health: 100, car: null }
  function place(x, z) {
    Object.assign(player, { x, z })
  }
  function interact(x, z) {
    place(x, z)
    return game.interact(player)
  }
  function completeFirstChapter() {
    interact(-5, -2)
    interact(-5, -55)
    interact(55, -64)
  }
  return { game, player, storage, sounds, notifications, heat, place, interact, completeFirstChapter }
}

test('the three story missions progress through pickups, pursuit and broadcast', () => {
  const { game, player, storage, interact, completeFirstChapter, notifications, heat } = fixture()
  assert.equal(game.interact(player), false)
  assert.equal(game.markers[0].label, 'Joca · Rádio Bruma')
  completeFirstChapter()
  assert.equal(game.state.cash, 450)
  assert.equal(game.state.chapters, 1)
  assert.equal(game.state.rep, 3)
  assert.ok(game.markers.some(({ kind }) => kind === 'race'))

  assert.equal(interact(55, -64), true)
  assert.equal(interact(124, 96), true)
  assert.equal(game.state.timer, null)
  assert.match(notifications.at(-1), /Traga um carro/)
  player.car = { speed: 0, damage: 0 }
  assert.equal(interact(124, 96), true)
  assert.deepEqual(heat, [2])
  assert.equal(game.state.timer, 85)
  game.update(10, player)
  assert.equal(game.state.timer, 75)
  assert.equal(interact(-3, 176), true)
  assert.equal(game.state.cash, 1250)
  assert.equal(game.state.chapters, 2)

  assert.equal(interact(-3, 176), true)
  interact(64, -90)
  interact(-5, -2)
  assert.equal(game.state.chapters, 3)
  assert.equal(game.state.completed, 3)
  assert.equal(game.state.cash, 2500)
  assert.match(notifications.at(-1), /Agora vocês vão ouvir os nomes/)
  assert.deepEqual(createMissions({}, storage).state, game.state)
})

test('timer expiry and respawn allow retry without duplicate rewards', () => {
  const { game, player, interact, completeFirstChapter, notifications } = fixture()
  completeFirstChapter()
  player.car = { speed: 0, damage: 0 }
  interact(55, -64)
  interact(124, 96)
  game.update(85, player)
  assert.match(notifications.at(-1), /tempo esgotado/)
  assert.equal(game.state.chapters, 1)
  assert.equal(game.state.active, false)
  assert.equal(game.state.cash, 450)
  interact(55, -64)
  game.reset()
  assert.equal(game.markers[0].x, 55)
  assert.equal(game.state.active, false)
})

test('the car race requires each checkpoint in order and persists the best time', () => {
  const { game, player, storage, place, interact, completeFirstChapter } = fixture()
  completeFirstChapter()
  interact(55, 7)
  assert.equal(game.state.active, false)
  player.car = { speed: 0, damage: 0 }
  interact(55, 7)
  const gates = [[117, 7], [124, -53], [63, -63], [63, 55], [117, 56], [125, 7], [55, 7]]
  place(...gates[1])
  game.update(3, player)
  assert.match(game.state.objective, /1\/7/)

  for (const gate of gates) {
    place(...gate)
    game.update(4, player)
  }
  assert.equal(game.state.raceBest, 31)
  assert.equal(game.state.completed, 2)

  interact(55, 7)
  for (const gate of gates) {
    place(...gate)
    game.update(3, player)
  }
  assert.equal(game.state.raceBest, 21)
  assert.equal(game.state.cash, 1290)
  assert.equal(createMissions({}, storage).state.raceBest, 21)
})

test('a timed market courier run funds a garage repair', () => {
  const { game, player, interact, completeFirstChapter } = fixture()
  completeFirstChapter()
  player.car = { speed: 0, damage: 77 }
  assert.equal(interact(-55, 65), true)
  assert.equal(game.state.timer, 105)
  game.update(11, player)
  interact(-116, 128)
  game.update(14, player)
  interact(4, 183)
  assert.equal(game.state.courierBest, 25)
  assert.equal(game.state.completed, 2)
  assert.equal(game.state.cash, 790)
  player.car.speed = 12
  interact(5, -116)
  assert.equal(player.car.damage, 77)
  player.car.speed = 0
  interact(5, -116)
  assert.equal(player.car.damage, 0)
  assert.equal(game.state.cash, 640)
  interact(5, -116)
  assert.equal(game.state.cash, 640)
})

test('radio fragments require the player to remain on foot near the antenna', () => {
  const { game, player, storage, place, interact } = fixture()
  const antennas = [[-123, -81], [65, -88], [55, 161]]
  player.car = { speed: 0, damage: 0 }
  assert.equal(interact(...antennas[0]), false)
  player.car = null
  assert.equal(interact(...antennas[0]), true)
  place(0, 0)
  game.update(1, player)
  assert.equal(game.state.active, false)
  assert.equal(game.state.tapes, 0)

  for (const antenna of antennas) {
    assert.equal(interact(...antenna), true)
    game.update(2, player)
    assert.equal(game.state.active, true)
    game.update(0.7, player)
  }
  assert.equal(game.state.tapes, 3)
  assert.equal(game.state.rep, 3)
  assert.equal(game.state.cash, 680)
  assert.equal(game.markers.some(({ kind }) => kind === 'secret'), false)
  assert.equal(createMissions({}, storage).state.tapes, 3)
})

test('corrupt or blocked storage falls back to a playable session', () => {
  const player = { x: -5, z: -2, health: 100, car: null }
  const corrupt = { getItem: () => 'not valid JSON' }
  const blocked = {
    getItem() { throw Error('storage blocked') },
    setItem() { throw Error('storage blocked') },
  }
  assert.equal(createMissions({}, corrupt).state.cash, 0)
  const game = createMissions({}, blocked)
  assert.equal(game.interact(player), true)
  player.z = -55
  game.interact(player)
  player.x = 55
  player.z = -64
  assert.doesNotThrow(() => game.interact(player))
  assert.equal(game.state.cash, 450)
})

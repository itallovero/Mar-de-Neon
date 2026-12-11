import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { createTraffic } from '../src/traffic.js'

const roads = [-180, -120, -60, 0, 60, 120, 180]
const bounds = (x, z, radius = 0) => Math.abs(x) + radius > 215 || Math.abs(z) + radius > 215

function fixture(collides = bounds) {
  const scene = new Scene()
  const messages = []
  const sounds = []
  const injuries = []
  const traffic = createTraffic(scene, { roads, collides }, {
    notify: (message) => messages.push(message),
    sound: (event) => sounds.push(event),
    hurt: (amount) => injuries.push(amount),
  })
  const player = { x: 4, z: 10, yaw: 0, car: null, health: 100 }
  function step(count, input = {}) {
    for (let frame = 0; frame < count; frame++) {
      traffic.update(1 / 60, player, input)
      if (player.car) Object.assign(player, { x: player.car.x, z: player.car.z, yaw: player.car.yaw })
    }
  }
  return { traffic, player, step, messages, sounds, injuries }
}

test('a parked car can be driven, steered, braked, reversed and exited', () => {
  const { traffic, player, step } = fixture()
  const car = traffic.nearest(player)
  assert.equal(car.type, 'coupe')
  assert.equal(traffic.blocksPlayer(car.x, car.z), true)
  player.car = traffic.enter(car)
  const start = car.z
  step(34, { KeyW: true })
  assert.ok(car.speed > 6)
  assert.ok(car.z < start - 1)
  step(18, { KeyW: true, KeyA: true })
  assert.ok(car.yaw > 0.12)
  step(56, { Space: true })
  assert.equal(car.speed, 0)
  const stop = car.z
  step(51, { KeyS: true })
  assert.ok(car.speed < -3)
  assert.ok(car.z > stop + 0.5)
  const outside = traffic.exit(car)
  player.car = null
  assert.equal(car.mode, 'parked')
  assert.equal(car.speed, 0)
  assert.equal(traffic.blocksPlayer(outside.x, outside.z), false)
})

test('a wall stops the attached car and strong impacts damage the car and player', () => {
  const { traffic, player, step, sounds, injuries } = fixture((x, z, radius = 0) => z - radius < -13 || bounds(x, z, radius))
  player.car = traffic.enter(traffic.nearest(player))
  step(122, { KeyW: true })
  assert.ok(player.car.z > -12)
  assert.ok(player.car.damage > 15)
  assert.ok(sounds.includes('crash'))
  assert.ok(injuries.some(amount => amount > 0))
  traffic.reset()
  assert.equal(player.car.damage, 0)
  assert.equal(player.car.z, 8)
})

test('traffic and pedestrians use routes and pedestrians can acknowledge the player', () => {
  const { traffic, player, step, messages } = fixture()
  const car = traffic.cars.find(vehicle => vehicle.mode === 'traffic')
  const person = traffic.pedestrians[0]
  const initialCar = { x: car.x, z: car.z }
  const initialPerson = { x: person.x, z: person.z }
  step(240)
  assert.ok(Math.hypot(car.x - initialCar.x, car.z - initialCar.z) > 4)
  assert.ok(Math.hypot(person.x - initialPerson.x, person.z - initialPerson.z) > 2)
  Object.assign(player, { x: person.x, z: person.z })
  assert.equal(traffic.nearbyPerson(player), person)
  traffic.talk(person)
  step(30)
  assert.ok(person.pause > 0)
  assert.ok(messages.some(message => message.includes(person.name)))
})

test('pursuit escalates to multiple interceptors and expires after breaking contact', () => {
  const { traffic, player, step, sounds, messages } = fixture((x, z, radius = 0) => (
    Math.abs(x - 200) < 5 + radius || bounds(x, z, radius)
  ))
  traffic.addHeat(1)
  traffic.addHeat(1)
  assert.equal(traffic.wanted, 2)
  step(210)
  assert.equal(traffic.cars.filter(car => car.mode === 'police').length, 2)
  assert.ok(traffic.siren > 0)
  assert.ok(traffic.searchTime > 0)
  assert.ok(sounds.includes('alert'))
  Object.assign(player, { x: 209, z: 209 })
  step(1020)
  assert.equal(traffic.wanted, 0)
  assert.equal(traffic.siren, 0)
  assert.ok(messages.includes('Busca encerrada'))
  step(220)
  assert.equal(traffic.cars.some(car => car.mode === 'retreat'), false)
})

test('an interceptor can deploy an officer to pursue a pedestrian player', () => {
  const { traffic, player, step, injuries } = fixture()
  traffic.addHeat(1)
  step(540)
  const unit = traffic.cars.find(car => car.mode === 'police')
  assert.ok(unit?.officer)
  assert.ok(Math.hypot(unit.officer.x - player.x, unit.officer.z - player.z) < 2)
  assert.ok(injuries.length > 0)
  traffic.reset()
  assert.equal(traffic.cars.some(car => car.mode === 'police'), false)
})

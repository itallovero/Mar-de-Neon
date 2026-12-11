import { animateCar, animatePerson, createCar, createPerson } from './models.js'

const LANES = 3.15
const PARKING = 6.05
const SIDEWALK = 10.25
const MAX_WANTED = 3

const SPECS = {
  coupe: { top: 33, power: 14.8, grip: 4.2, turn: 1.67, length: 1.26 },
  van: { top: 24, power: 9.8, grip: 3.1, turn: 1.32, length: 1.39 },
  interceptor: { top: 31, power: 15.2, grip: 4.65, turn: 1.61, length: 1.38 },
  taxi: { top: 28, power: 12, grip: 4.1, turn: 1.49, length: 1.34 },
  pickup: { top: 27, power: 12.2, grip: 3.55, turn: 1.38, length: 1.49 },
}

const COLORS = [0xd48675, 0x4d8988, 0xd4c4a0, 0x787d91, 0x975d63, 0x36524c, 0xd19745]
const WALKERS = [
  ['Bia', 'Quando os letreiros acendem, Porto Bruma troca de turno.', 0xe5a56e],
  ['Davi', 'O cais ainda tem vista boa, principalmente depois da chuva.', 0x4cae9c],
  ['Noa', 'Tem gente que atravessa a cidade só pelo pastel da Garoa.', 0x846cbd],
  ['Cris', 'As melhores rotas daqui são as que você descobre andando.', 0xbc6d8e],
  ['Ravi', 'Cada esquina do Centro soa diferente. Vai ouvindo.', 0xb79156],
  ['Lia', 'Gosto de esperar a maré virar do lado de fora.', 0x7ca9d4],
]

const distance = (x, z, tx, tz) => Math.hypot(tx - x, tz - z)
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
const moveToward = (v, target, amount) => v + clamp(target - v, -amount, amount)
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const heading = (dx, dz) => Math.atan2(-dx, -dz)
const square = value => value * value

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function pointOnRoute(route, offset, target) {
  const position = ((offset % route.length) + route.length) % route.length
  let i = 0
  while (i < route.points.length - 1 && route.ends[i] < position) i++
  const a = route.points[i]
  const b = route.points[(i + 1) % route.points.length]
  const start = i === 0 ? 0 : route.ends[i - 1]
  const part = (position - start) / (route.ends[i] - start)
  target.x = a.x + (b.x - a.x) * part
  target.z = a.z + (b.z - a.z) * part
  target.yaw = heading(b.x - a.x, b.z - a.z)
  return target
}

function finishRoute(points) {
  let length = 0
  const ends = points.map((p, i) => {
    const q = points[(i + 1) % points.length]
    length += distance(p.x, p.z, q.x, q.z)
    return length
  })
  return { points, ends, length }
}

function vehicleLoop(left, top, right, bottom, clockwise) {
  const centers = [{ x: left, z: top }, { x: right, z: top }, { x: right, z: bottom }, { x: left, z: bottom }]
  if (!clockwise) centers.reverse()
  const points = []
  for (let i = 0; i < centers.length; i++) {
    const center = centers[i]
    const last = centers[(i + 3) % 4]
    const next = centers[(i + 1) % 4]
    const inX = Math.sign(center.x - last.x)
    const inZ = Math.sign(center.z - last.z)
    const outX = Math.sign(next.x - center.x)
    const outZ = Math.sign(next.z - center.z)
    const turn = 11
    const entry = { x: center.x - inX * turn - inZ * LANES, z: center.z - inZ * turn + inX * LANES }
    const pivot = { x: center.x - (inZ + outZ) * LANES, z: center.z + (inX + outX) * LANES }
    const exit = { x: center.x + outX * turn - outZ * LANES, z: center.z + outZ * turn + outX * LANES }
    for (let step = 0; step <= 7; step++) {
      const t = step / 7
      points.push({
        x: square(1 - t) * entry.x + 2 * t * (1 - t) * pivot.x + square(t) * exit.x,
        z: square(1 - t) * entry.z + 2 * t * (1 - t) * pivot.z + square(t) * exit.z,
      })
    }
  }
  return finishRoute(points)
}

function sidewalkLoop(x, z, spacing) {
  const inner = spacing - SIDEWALK
  return finishRoute([
    { x: x + SIDEWALK, z: z + SIDEWALK }, { x: x + inner, z: z + SIDEWALK },
    { x: x + inner, z: z + inner }, { x: x + SIDEWALK, z: z + inner },
  ])
}

function closestRoad(roads, position) {
  let result = roads[0]
  for (const road of roads) {
    if (Math.abs(road - position) < Math.abs(result - position)) result = road
  }
  return result
}

function distanceToCarAxis(x, z, car) {
  const dx = -Math.sin(car.yaw)
  const dz = -Math.cos(car.yaw)
  const position = clamp((x - car.x) * dx + (z - car.z) * dz, -car.spec.length, car.spec.length)
  return distance(x, z, car.x + dx * position, car.z + dz * position)
}

function overlapsCar(x, z, yaw, spec, other) {
  if (square(x - other.x) + square(z - other.z) > 28) return false
  const dx = -Math.sin(yaw)
  const dz = -Math.cos(yaw)
  for (const step of [-1, 0, 1]) {
    if (distanceToCarAxis(x + dx * spec.length * step, z + dz * spec.length * step, other) < 1.9) return true
  }
  return false
}

function clearLine(city, x, z, tx, tz, radius) {
  const length = distance(x, z, tx, tz)
  const steps = Math.ceil(length / 3)
  for (let i = 1; i <= steps; i++) {
    if (city.collides(x + (tx - x) * i / steps, z + (tz - z) * i / steps, radius)) return false
  }
  return true
}

export function createTraffic(scene, city, hooks = {}) {
  const cars = []
  const pedestrians = []
  const units = []
  const roads = city.roads
  const spacing = roads[1] - roads[0]
  const random = randomSequence(1861)
  const nextPosition = {}
  const seekPosition = {}
  let time = 0
  let heat = 0
  let cooldown = 0
  let seenTimer = 0
  let patrolTimer = 0
  let collisionTimer = 0
  let closeSiren = 0

  function addCar(type, color, mode, x, z, yaw = 0) {
    const model = createCar(type, color)
    model.position.set(x, 0, z)
    model.rotation.y = yaw
    scene.add(model)
    const car = {
      model, type, mode, x, z, yaw, spec: SPECS[type], speed: 0, damage: 0,
      steer: 0, vx: 0, vz: 0, route: null, offset: 0, cruise: 0, stuck: 0,
    }
    cars.push(car)
    return car
  }

  const startingCars = [
    ['coupe', 0xeab64c, PARKING, 8, 0],
    ['van', 0x66aeb6, -PARKING, -22, Math.PI],
    ['pickup', 0xd55a4d, PARKING, 39, 0],
    ['taxi', 0xe0a857, 30, -PARKING, -Math.PI / 2],
    ['coupe', 0xc0456b, -60 + PARKING, 37, 0],
    ['van', 0x85a578, 60 - PARKING, -38, Math.PI],
    ['pickup', 0xd87742, 93, 60 + PARKING, Math.PI / 2],
    ['taxi', 0xe9b74f, -94, -60 - PARKING, -Math.PI / 2],
    ['coupe', 0x71a2b0, -120 + PARKING, 90, 0],
    ['pickup', 0xbb7145, 120 + PARKING, -96, 0],
    ['van', 0xa7a89b, 146, -120 + PARKING, Math.PI / 2],
    ['coupe', 0x70b0a3, 60 - PARKING, 134, Math.PI],
  ]
  const parked = startingCars.map(([type, color, x, z, yaw]) => addCar(type, color, 'parked', x, z, yaw))

  const patrolLoops = [
    [2, 2, 3, 3], [3, 3, 4, 4], [3, 1, 5, 3], [1, 3, 3, 5],
    [0, 1, 2, 3], [4, 4, 6, 6], [4, 0, 6, 2], [0, 4, 2, 6],
    [2, 2, 4, 4], [1, 1, 3, 3], [3, 3, 5, 5], [1, 4, 3, 6],
    [0, 0, 2, 2], [4, 1, 5, 4],
  ]
  const types = ['taxi', 'van', 'coupe', 'pickup', 'coupe']
  for (const [i, [left, top, right, bottom]] of patrolLoops.entries()) {
    if (roads[right] === undefined || roads[bottom] === undefined) continue
    const route = vehicleLoop(roads[left], roads[top], roads[right], roads[bottom], i % 3 !== 1)
    const offset = route.length * (0.2 + random() * 0.75)
    const point = pointOnRoute(route, offset, {})
    const type = types[i % types.length]
    const car = addCar(type, type === 'taxi' ? 0xe5b34e : COLORS[i % COLORS.length], 'traffic', point.x, point.z, point.yaw)
    car.route = route
    car.offset = offset
    car.cruise = 7.6 + random() * 3.6
    car.speed = car.cruise
  }

  const footBlocks = [
    [2, 2, 3], [2, 3, 2], [3, 2, 3], [3, 3, 3], [2, 4, 2], [4, 2, 2],
    [1, 3, 1], [4, 3, 2], [3, 4, 2], [3, 1, 1], [1, 1, 1], [4, 0, 1],
    [0, 4, 1], [4, 4, 2], [5, 2, 1], [2, 5, 1], [5, 5, 1], [0, 1, 1],
  ]
  for (const [ix, iz, count] of footBlocks) {
    if (roads[ix + 1] === undefined || roads[iz + 1] === undefined) continue
    const route = sidewalkLoop(roads[ix], roads[iz], spacing)
    for (let i = 0; i < count; i++) {
      const offset = route.length * ((i + random() * 0.75) / count)
      const point = pointOnRoute(route, offset, {})
      const identity = WALKERS[pedestrians.length % WALKERS.length]
      const model = createPerson('pedestrian', identity[2])
      model.position.set(point.x, 0.15, point.z)
      model.rotation.y = point.yaw
      scene.add(model)
      pedestrians.push({
        model, route, offset, x: point.x, z: point.z, yaw: point.yaw, pace: 1.1 + random() * 0.65,
        pause: 0, alarm: 0, name: identity[0], line: identity[1], phase: random() * 10,
      })
    }
  }

  function addHeat(level = 1) {
    if (level <= 0) return
    const next = Math.min(MAX_WANTED, heat + Math.ceil(level))
    if (next !== heat) {
      const lines = ['Ocorrência no rádio da cidade', 'Reforços na rota', 'Cerco em Porto Bruma']
      hooks.notify?.(lines[next - 1])
      hooks.sound?.('alert', next / MAX_WANTED)
      patrolTimer = Math.min(patrolTimer, 0.8)
    }
    heat = next
    cooldown = 9 + heat * 2.5
  }

  function clearHeat(announce = true) {
    const hadHeat = heat > 0
    heat = 0
    cooldown = 0
    closeSiren = 0
    for (const unit of units) {
      if (unit.officer) scene.remove(unit.officer.model)
      unit.officer = null
      unit.mode = 'retreat'
      unit.retreatTime = 3
    }
    if (hadHeat && announce) hooks.notify?.('Busca encerrada')
  }

  function spawnUnit(player) {
    const px = player.car?.x ?? player.x
    const pz = player.car?.z ?? player.z
    const locations = []
    for (const x of roads) {
      for (const z of roads) {
        const separation = distance(px, pz, x, z)
        if (separation < 49 || separation > 111) continue
        const direction = Math.cos(player.yaw) * (z - pz) + Math.sin(player.yaw) * (x - px)
        const otherUnits = units.some(unit => distance(x, z, unit.x, unit.z) < 20)
        const blocked = cars.some(car => distance(x, z, car.x, car.z) < 8)
        if (!otherUnits && !blocked) locations.push({ x, z, score: separation - direction * 0.25 + random() * 12 })
      }
    }
    locations.sort((a, b) => a.score - b.score)
    const spot = locations[0]
    if (!spot) return
    const dx = px - spot.x
    const dz = pz - spot.z
    const yaw = Math.abs(dx) > Math.abs(dz) ? heading(dx, 0) : heading(0, dz)
    const unit = addCar('interceptor', 0xd8e1db, 'police', spot.x, spot.z, yaw)
    units.push(unit)
  }

  function blockedByCity(x, z, yaw, spec) {
    const dx = -Math.sin(yaw) * (spec.length + 0.35)
    const dz = -Math.cos(yaw) * (spec.length + 0.35)
    return city.collides(x, z, 0.98) || city.collides(x + dx, z + dz, 0.9) || city.collides(x - dx, z - dz, 0.9)
  }

  function blockedByCar(car, x, z, yaw) {
    return cars.find(other => other !== car && overlapsCar(x, z, yaw, car.spec, other))
  }

  function moveManual(car, input, dt) {
    const { spec } = car
    const forward = input.KeyW || input.ArrowUp
    const backward = input.KeyS || input.ArrowDown
    const brake = input.Space || (forward && backward)
    const steer = Number(Boolean(input.KeyA || input.ArrowLeft)) - Number(Boolean(input.KeyD || input.ArrowRight))
    const performance = Math.max(0.22, 1 - car.damage * 0.0072)
    const previous = car.speed
    const throttle = forward ? 1 : backward ? -1 : 0
    if (brake) {
      car.speed = moveToward(car.speed, 0, 25 * dt)
    } else if (throttle && car.damage < 100) {
      const reversing = Math.sign(car.speed) !== throttle && Math.abs(car.speed) > 0.2
      const limit = throttle > 0 ? spec.top * performance : 8.5 * performance
      const torque = reversing ? 28 : spec.power * (throttle > 0 ? 1 : 0.65) * Math.sqrt(performance)
      car.speed = moveToward(car.speed, limit * throttle, torque * dt)
    } else {
      car.speed = moveToward(car.speed, 0, (car.damage >= 100 ? 12 : 2.35 + Math.abs(car.speed) * 0.045) * dt)
    }

    car.steer = moveToward(car.steer, steer, dt * 6)
    const speed = Math.abs(car.speed)
    const turning = Math.min(1, speed / 5.8) / (1 + 0.037 * speed)
    car.yaw += car.steer * spec.turn * turning * Math.sign(car.speed) * (brake ? 1.45 : 1) * dt
    const grip = brake && speed > 5 ? 1.15 : spec.grip
    const align = 1 - Math.exp(-dt * grip * (speed < 3 ? 4 : 1))
    car.vx += (-Math.sin(car.yaw) * car.speed - car.vx) * align
    car.vz += (-Math.cos(car.yaw) * car.speed - car.vz) * align
    const x = car.x + car.vx * dt
    const z = car.z + car.vz * dt

    const collision = blockedByCar(car, x, z, car.yaw)
    if (collision || blockedByCity(x, z, car.yaw, spec)) {
      const impact = Math.max(Math.abs(previous), Math.hypot(car.vx, car.vz))
      car.speed = -car.speed * 0.16
      car.vx *= -0.14
      car.vz *= -0.14
      car.steer *= 0.3
      if (impact > 3.75 && collisionTimer <= 0) {
        collisionTimer = 0.52
        car.damage = clamp(car.damage + impact * 1.4, 0, 100)
        hooks.sound?.('crash', Math.min(1, impact / 20))
        if (impact > 13) hooks.hurt?.(impact * 0.56)
        if (collision && collision.mode !== 'parked' && impact > 7 && seenTimer <= 0) {
          seenTimer = 4
          addHeat(1)
        }
        if (car.damage === 100) hooks.notify?.('Veículo imobilizado')
      }
    } else {
      car.x = x
      car.z = z
    }

    if (speed > 6 && seenTimer <= 0) {
      const bystander = pedestrians.find(person => distanceToCarAxis(person.x, person.z, car) < 1.32)
      if (bystander) {
        bystander.alarm = 2.2
        car.speed *= 0.68
        seenTimer = 4
        addHeat(1)
        hooks.sound?.('impact', 0.3)
      }
    }
  }

  function moveTraffic(car, player, dt) {
    const dx = -Math.sin(car.yaw)
    const dz = -Math.cos(car.yaw)
    const aheadX = car.x + dx * 4.3
    const aheadZ = car.z + dz * 4.3
    const waiting = cars.some(other => other !== car && distanceToCarAxis(aheadX, aheadZ, other) < 1.55)
    const walking = !player.car && distance(aheadX, aheadZ, player.x, player.z) < 2.2
    const ix = closestRoad(roads, car.x)
    const iz = closestRoad(roads, car.z)
    const phase = (time + (ix + iz) / 51 + 24) % 14
    const onRed = Math.abs(dx) > 0.8
      ? (ix - car.x) * dx > 3 && Math.abs(ix - car.x) < 11 && phase < 6.4
      : Math.abs(dz) > 0.8 && (iz - car.z) * dz > 3 && Math.abs(iz - car.z) < 11 && phase > 7
    car.stuck = waiting ? car.stuck + dt : 0
    const halted = (waiting && car.stuck < 5) || walking || onRed
    car.speed = moveToward(car.speed, halted ? 0 : car.cruise, (halted ? 12 : 4) * dt)
    const offset = car.offset + car.speed * dt
    pointOnRoute(car.route, offset, nextPosition)
    if (blockedByCar(car, nextPosition.x, nextPosition.z, nextPosition.yaw)) {
      car.speed = 0
      return
    }
    if (!player.car && distance(nextPosition.x, nextPosition.z, player.x, player.z) < 1.7) {
      car.speed = 0
      return
    }
    car.x = nextPosition.x
    car.z = nextPosition.z
    const turn = angleDelta(car.yaw, nextPosition.yaw)
    car.steer = moveToward(car.steer, clamp(turn * 3.6, -1, 1), dt * 5)
    car.yaw += turn * (1 - Math.exp(-dt * 10))
    car.offset = offset % car.route.length
  }

  function pursuitTarget(car, tx, tz) {
    if (clearLine(city, car.x, car.z, tx, tz, 1.5)) {
      seekPosition.x = tx
      seekPosition.z = tz
      return seekPosition
    }
    const x = closestRoad(roads, car.x)
    const z = closestRoad(roads, car.z)
    const targetX = closestRoad(roads, tx)
    const targetZ = closestRoad(roads, tz)
    seekPosition.x = x
    seekPosition.z = z
    if (Math.abs(car.x - x) > 5.2 && Math.abs(car.z - z) > 5.2) {
      if (Math.abs(car.x - x) < Math.abs(car.z - z)) seekPosition.z = car.z
      else seekPosition.x = car.x
    } else if (Math.abs(car.x - x) > 5.2) {
      if (Math.abs(car.z - targetZ) < 5 && Math.abs(car.x - targetX) > 5.2) seekPosition.x = targetX
    } else if (Math.abs(car.z - z) > 5.2) {
      if (Math.abs(car.x - targetX) < 5 && Math.abs(car.z - targetZ) > 5.2) seekPosition.z = targetZ
    } else if (Math.abs(car.x - targetX) > 6 || Math.abs(car.z - targetZ) > 6) {
      const dx = targetX - x
      const dz = targetZ - z
      const turnX = dx ? Math.abs(angleDelta(car.yaw, heading(dx, 0))) : Infinity
      const turnZ = dz ? Math.abs(angleDelta(car.yaw, heading(0, dz))) : Infinity
      if (turnX <= turnZ) seekPosition.x = targetX
      else seekPosition.z = targetZ
    }
    return seekPosition
  }

  function moveUnit(unit, player, dt) {
    const tx = player.car?.x ?? player.x
    const tz = player.car?.z ?? player.z
    const range = distance(unit.x, unit.z, tx, tz)
    if (unit.officer && updateOfficer(unit, player, dt)) {
      unit.speed = 0
      return
    }
    if (unit.mode === 'police' && !player.car && range > 2.4 && range < 13 && Math.abs(unit.speed) < 9) {
      const door = findDoor(unit)
      if (door && clearLine(city, door.x, door.z, tx, tz, 0.25)) {
        const model = createPerson('police', 0x38516c)
        model.position.set(door.x, 0, door.z)
        scene.add(model)
        unit.officer = { model, x: door.x, z: door.z, yaw: unit.yaw }
        unit.speed = 0
        return
      }
    }
    if (unit.mode === 'retreat') {
      unit.retreatTime -= dt
    }
    const point = unit.mode === 'retreat'
      ? pursuitTarget(unit, closestRoad(roads, unit.x + (unit.x - tx)), closestRoad(roads, unit.z + (unit.z - tz)))
      : pursuitTarget(unit, tx, tz)
    let aim = heading(point.x - unit.x, point.z - unit.z)
    const forwardX = unit.x - Math.sin(aim) * 4.6
    const forwardZ = unit.z - Math.cos(aim) * 4.6
    if (blockedByCar(unit, forwardX, forwardZ, aim) && range > 8) {
      for (const turn of [0.55, -0.55, 0.95, -0.95]) {
        const detour = aim + turn
        const x = unit.x - Math.sin(detour) * 4.6
        const z = unit.z - Math.cos(detour) * 4.6
        if (!blockedByCar(unit, x, z, detour) && !blockedByCity(x, z, detour, unit.spec)) {
          aim = detour
          break
        }
      }
    }
    const angle = angleDelta(unit.yaw, aim)
    if (Math.abs(angle) < 0.35 && unit.stuck <= 0) unit.steer = 0
    else unit.steer = Math.sign(angle) || 1
    if (unit.stuck > 0) unit.stuck -= dt
    const approach = !player.car && range < 17 ? Math.max(1.6, range * 0.49) : 17 + heat * 2.8
    const desired = unit.stuck > 0 ? -5 : unit.mode === 'retreat' ? 11 : Math.min(approach, Math.abs(angle) > 0.55 ? 7.4 : 29)
    unit.speed = moveToward(unit.speed, desired, dt * (desired < unit.speed ? 15 : 11))
    unit.yaw += clamp(angle + (unit.stuck > 0 ? unit.steer * 0.9 : 0), -dt * 2.65, dt * 2.65)
    const x = unit.x - Math.sin(unit.yaw) * unit.speed * dt
    const z = unit.z - Math.cos(unit.yaw) * unit.speed * dt
    const collision = blockedByCar(unit, x, z, unit.yaw)
    if (collision || blockedByCity(x, z, unit.yaw, unit.spec)) {
      unit.speed *= 0.4
      if (unit.stuck <= 0) unit.stuck = 0.55
      if (unit.mode === 'police' && collision && collision === player.car && collisionTimer <= 0) {
        collisionTimer = 0.85
        collision.damage = Math.min(100, collision.damage + 5 + heat * 2)
        collision.speed *= 0.74
        hooks.hurt?.(2 + heat * 2)
        hooks.sound?.('crash', 0.45)
      }
    } else {
      unit.x = x
      unit.z = z
    }

    unit.model.userData.siren = unit.mode === 'police' && heat > 0
    if (!unit.model.userData.siren) return
    if (!player.car && range < 3.7 && collisionTimer <= 0) {
      collisionTimer = 1.05
      hooks.hurt?.(7 + heat * 3)
      hooks.notify?.('Intercepção da Guarda Portuária')
      hooks.sound?.('impact', 0.5)
    }
  }

  function updateOfficer(unit, player, dt) {
    const officer = unit.officer
    const target = player.car ?? player
    const range = distance(officer.x, officer.z, target.x, target.z)
    const returning = Boolean(player.car && (range > 4 || Math.abs(player.car.speed) > 3)) || range > 34
    const destination = returning ? unit : target
    if (returning && distance(officer.x, officer.z, unit.x, unit.z) < 3.2) {
      scene.remove(officer.model)
      unit.officer = null
      return false
    }
    const speed = returning || range > 1.8 ? 3.35 + heat * 0.42 : 0
    const aim = heading(destination.x - officer.x, destination.z - officer.z)
    const advance = speed * dt
    let moving = false
    for (const detour of [0, 0.7, -0.7, 1.32, -1.32]) {
      const yaw = aim + detour
      const x = officer.x - Math.sin(yaw) * advance
      const z = officer.z - Math.cos(yaw) * advance
      if (city.collides(x, z, 0.32) || (!returning && blocksPlayer(x, z, 0.28))) continue
      officer.x = x
      officer.z = z
      officer.yaw += angleDelta(officer.yaw, yaw) * Math.min(1, dt * 8)
      moving = speed > 0
      break
    }
    officer.model.position.set(officer.x, 0, officer.z)
    officer.model.rotation.y = officer.yaw
    animatePerson(officer.model, moving ? speed : 0, time)
    if (!player.car && range < 1.9 && collisionTimer <= 0) {
      collisionTimer = 1.16
      hooks.hurt?.(8 + heat * 3)
      hooks.sound?.('impact', 0.38)
    }
    return true
  }

  function updatePerson(person, player, dt) {
    const px = player.car?.x ?? player.x
    const pz = player.car?.z ?? player.z
    const range = distance(person.x, person.z, px, pz)
    if (player.car && range < 5.8 && Math.abs(player.car.speed) > 6) person.alarm = 1.65
    if (person.alarm > 0) person.alarm -= dt
    if (person.pause > 0) {
      person.pause -= dt
      if (range < 5 && range > 0.3) person.yaw += angleDelta(person.yaw, heading(px - person.x, pz - person.z)) * dt * 5.5
    }
    const pace = person.pause > 0 ? 0 : person.alarm > 0 ? 3.5 : person.pace
    if (pace) {
      const offset = person.offset + pace * dt
      pointOnRoute(person.route, offset, nextPosition)
      if (!city.collides(nextPosition.x, nextPosition.z, 0.24)) {
        person.x = nextPosition.x
        person.z = nextPosition.z
        person.yaw += angleDelta(person.yaw, nextPosition.yaw) * Math.min(1, dt * 8)
      }
      person.offset = offset % person.route.length
    }
    person.model.visible = range < 133
    if (person.model.visible) {
      person.model.position.set(person.x, 0.15, person.z)
      person.model.rotation.y = person.yaw
      animatePerson(person.model, pace, time + person.phase)
    }
  }

  function update(dt, player, input) {
    dt = Math.min(dt, 0.055)
    time += dt
    collisionTimer -= dt
    seenTimer -= dt
    patrolTimer -= dt
    closeSiren = 0
    if (heat) {
      const px = player.car?.x ?? player.x
      const pz = player.car?.z ?? player.z
      const closest = units.reduce((range, unit) => unit.mode === 'police' ? Math.min(range, distance(unit.x, unit.z, px, pz)) : range, Infinity)
      closeSiren = Math.max(0.06, clamp(1 - closest / 91, 0, 1))
      const observed = units.some(unit => {
        const observer = unit.officer ?? unit
        return unit.mode === 'police' && distance(observer.x, observer.z, px, pz) < 25 && clearLine(city, observer.x, observer.z, px, pz, 0.4)
      })
      cooldown = observed ? Math.min(9 + heat * 2.5, cooldown + dt * 1.2) : cooldown - dt
      if (cooldown <= 0) clearHeat()
      else if (patrolTimer <= 0 && units.filter(unit => unit.mode === 'police').length < heat) {
        spawnUnit(player)
        patrolTimer = 2.3
      }
    }

    if (player.car) moveManual(player.car, input, dt)
    for (const car of cars) {
      if (car.mode === 'traffic') moveTraffic(car, player, dt)
      if (car.mode === 'police' || car.mode === 'retreat') moveUnit(car, player, dt)
      car.model.visible = car === player.car || distance(car.x, car.z, player.x, player.z) < 182
      if (car.model.visible) {
        car.model.position.set(car.x, 0, car.z)
        car.model.rotation.y = car.yaw
        animateCar(car.model, car.speed, car.steer, dt)
      }
    }
    for (let i = units.length - 1; i >= 0; i--) {
      const unit = units[i]
      if (unit.mode === 'retreat' && unit.retreatTime <= 0) {
        scene.remove(unit.model)
        cars.splice(cars.indexOf(unit), 1)
        units.splice(i, 1)
      }
    }
    for (const person of pedestrians) updatePerson(person, player, dt)
  }

  function nearest(player, range = 4) {
    let best = null
    for (const car of cars) {
      if (car.mode === 'police' || car.mode === 'retreat' || car.damage >= 100 || Math.abs(car.speed) > 1.5) continue
      const separation = distanceToCarAxis(player.x, player.z, car)
      if (separation <= range) {
        range = separation
        best = car
      }
    }
    return best
  }

  function nearbyPerson(player, range = 2.8) {
    let best = null
    for (const person of pedestrians) {
      const separation = distance(player.x, player.z, person.x, person.z)
      if (separation < range && person.alarm <= 0) {
        range = separation
        best = person
      }
    }
    return best
  }

  function talk(person) {
    person.pause = 4
    hooks.notify?.(`${person.name} · ${person.line}`)
  }

  function enter(car) {
    const occupied = car.mode === 'traffic'
    car.mode = 'manual'
    car.vx = 0
    car.vz = 0
    if (occupied && !heat) addHeat(1)
    return car
  }

  function findDoor(car) {
    const rightX = Math.cos(car.yaw)
    const rightZ = -Math.sin(car.yaw)
    const backX = Math.sin(car.yaw)
    const backZ = Math.cos(car.yaw)
    const options = [
      [rightX * 2.4, rightZ * 2.4], [-rightX * 2.4, -rightZ * 2.4],
      [backX * 3.4, backZ * 3.4], [-backX * 3.4, -backZ * 3.4],
    ]
    for (const [x, z] of options) {
      const px = car.x + x
      const pz = car.z + z
      if (!city.collides(px, pz, 0.5) && !blocksPlayer(px, pz, 0.42)) return { x: px, z: pz }
    }
    return null
  }

  function exit(car) {
    const door = findDoor(car)
    if (!door) return null
    car.mode = 'parked'
    car.speed = 0
    car.steer = 0
    car.vx = 0
    car.vz = 0
    return door
  }

  function blocksPlayer(x, z, radius = 0.38) {
    return cars.some(car => distanceToCarAxis(x, z, car) < 0.94 + radius)
  }

  function reset() {
    clearHeat(false)
    for (const unit of units) {
      scene.remove(unit.model)
      cars.splice(cars.indexOf(unit), 1)
    }
    units.length = 0
    for (const car of cars) {
      if (car.mode === 'manual') car.mode = 'parked'
      if (car.route && car.mode === 'parked') {
        car.mode = 'traffic'
        pointOnRoute(car.route, car.offset, nextPosition)
        car.x = nextPosition.x
        car.z = nextPosition.z
        car.yaw = nextPosition.yaw
      }
    }
    for (const [i, car] of parked.entries()) {
      const [, , x, z, yaw] = startingCars[i]
      Object.assign(car, { x, z, yaw, damage: 0, speed: 0, steer: 0, vx: 0, vz: 0 })
    }
  }

  return {
    cars, pedestrians, update, nearest, nearbyPerson, talk, enter, exit, reset, blocksPlayer, addHeat,
    get wanted() { return heat },
    get siren() { return closeSiren },
    get searchTime() { return Math.ceil(cooldown) },
  }
}

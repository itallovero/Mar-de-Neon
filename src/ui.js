import './ui.css'

const money = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const controls = [
  ['W A S D', 'Mover ou dirigir'],
  ['Mouse', 'Arrastar para olhar'],
  ['Shift', 'Correr'],
  ['Espaço', 'Saltar ou freio de mão'],
  ['E', 'Conversar ou interagir'],
  ['F', 'Entrar ou sair do veículo'],
  ['R', 'Trocar estação de rádio'],
  ['M', 'Abrir mapa'],
  ['C', 'Câmera cinematográfica'],
  ['Esc', 'Pausar'],
]

const pinColors = { contact: '#f5be75', target: '#fff0a9', race: '#ee89a6', secret: '#72e5d3' }
const carNames = { coupe: 'Coupé', van: 'Furgão', interceptor: 'Interceptador', taxi: 'Táxi', pickup: 'Picape' }

const panel = `
  <section class="mn-overlay" aria-labelledby="mn-title" data-ui="menu">
    <header class="mn-overlay-top">
      <span class="mn-location"><i aria-hidden="true"></i> Porto Bruma</span>
      <span class="mn-signal"><i aria-hidden="true"></i><span>Bruma FM · 88,3</span></span>
    </header>
    <div class="mn-hero">
      <h1 class="mn-title" id="mn-title"><span>Maré</span> <span>de neon</span></h1>
      <p class="mn-intro">Você é Iara Vale. Uma entrega fora do roteiro pode virar o porto inteiro do avesso.</p>
      <div class="mn-hero-actions">
        <button class="mn-primary" id="start-game" data-action="start"><span>Jogar</span><i aria-hidden="true">↗</i></button>
        <button class="mn-tertiary" id="open-controls" data-action="settings">Controles e ajustes</button>
      </div>
    </div>
  </section>
  <section class="mn-overlay mn-pause" aria-labelledby="mn-pause-title" data-ui="pause" hidden>
    <div class="mn-pause-intro">
      <span class="mn-location"><i aria-hidden="true"></i> Porto Bruma</span>
      <h2 id="mn-pause-title">Pausa</h2>
      <button class="mn-primary" id="resume-game" data-action="resume"><span>Continuar</span><i aria-hidden="true">↗</i></button>
      <dl class="mn-progress" id="mn-progress" hidden>
        <div><dt>Capítulos</dt><dd id="mn-chapters">0/3</dd></div>
        <div><dt>Fitas gravadas</dt><dd id="mn-tapes">0/3</dd></div>
        <div><dt>Reputação</dt><dd id="mn-reputation">0</dd></div>
      </dl>
    </div>
    <section class="mn-settings" aria-labelledby="mn-settings-title">
      <h3 id="mn-settings-title">Controles e ajustes</h3>
      <dl class="mn-controls">${controls.map(([key, label]) => `<div><dt><kbd>${key}</kbd></dt><dd>${label}</dd></div>`).join('')}</dl>
      <div class="mn-settings-row">
        <label for="mn-quality">Gráficos</label>
        <select id="mn-quality"><option value="high">Alto</option><option value="balanced" selected>Equilibrado</option><option value="low">Baixo</option></select>
      </div>
      <div class="mn-settings-row">
        <label for="mn-volume">Volume</label>
        <input id="mn-volume" type="range" min="0" max="100" step="1" value="70">
        <output id="mn-volume-value" for="mn-volume">70%</output>
      </div>
    </section>
  </section>
  <section class="mn-hud" aria-label="Painel de jogo" data-ui="hud" hidden>
    <article class="mn-journal">
      <div class="mn-journal-top"><i aria-hidden="true"></i><span id="mn-mission-title">Missão</span><span id="mn-timer" class="mn-timer" hidden></span></div>
      <h2 id="mn-objective"></h2>
      <p id="mn-detail"></p>
    </article>
    <div class="mn-status">
      <div class="mn-status-top"><time id="mn-clock">19:00</time><span id="mn-cash">R$ 0</span></div>
      <div class="mn-status-bottom">
        <div class="mn-health" id="mn-health" role="progressbar" aria-label="Vida" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><i></i></div>
        <div class="mn-heat" id="mn-heat" role="img" aria-label="Nível de alerta zero"><i></i><i></i><i></i></div>
      </div>
      <button class="mn-pause-link" id="pause-game" data-action="pause" aria-label="Pausar jogo"><kbd>Esc</kbd> Pausa</button>
    </div>
    <div class="mn-navigation">
      <button id="open-map" class="mn-minimap" data-action="map" aria-label="Abrir mapa de Porto Bruma">
        <canvas id="mn-minimap-canvas" width="292" height="292" aria-hidden="true"></canvas>
        <span aria-hidden="true">N</span>
      </button>
      <div class="mn-district"><span id="mn-district">Porto Bruma</span><span><kbd>M</kbd> Mapa</span></div>
    </div>
    <div class="mn-instruments">
      <div class="mn-driving" id="mn-driving" hidden>
        <div class="mn-vehicle-name" id="mn-car-name"></div>
        <div class="mn-speed"><span id="mn-speed">000</span><span>km/h</span></div>
        <div class="mn-speed-track"><i></i></div>
      </div>
      <button class="mn-radio" id="mn-radio" data-action="radio" aria-label="Trocar estação de rádio"><i aria-hidden="true"></i><span id="mn-station">Rádio</span><kbd>R</kbd></button>
    </div>
    <div class="mn-prompt" id="mn-prompt" hidden><kbd>E</kbd><span></span></div>
  </section>
  <div class="mn-cinematic" id="mn-cinematic" hidden><span></span><span></span><button class="mn-tertiary" data-action="camera"><kbd>C</kbd> Voltar à câmera normal</button></div>
  <section class="mn-map-panel" aria-labelledby="mn-map-title" id="mn-map" hidden>
    <header>
      <div><span class="mn-location"><i aria-hidden="true"></i> Costa de Bruma</span><h2 id="mn-map-title">Porto Bruma</h2></div>
      <button class="mn-tertiary" id="close-map" data-action="map"><kbd>M</kbd> Fechar mapa</button>
    </header>
    <div class="mn-map-chart"><canvas id="mn-map-canvas" width="720" height="560" aria-label="Mapa da cidade com posição do jogador e objetivos"></canvas></div>
    <div class="mn-legend"><span class="mn-legend-player">Iara</span><span class="mn-legend-contact">Contato</span><span class="mn-legend-target">Objetivo</span><span class="mn-legend-race">Corrida</span><span class="mn-legend-secret">Sinal</span></div>
  </section>
  <div class="mn-toast" id="mn-toast" role="status" aria-live="polite"></div>
`

function valueText(element, value) {
  if (element.textContent !== value) element.textContent = value
}

function clockText(hours) {
  if (!Number.isFinite(hours)) return '19:00'
  const total = ((Math.floor(hours * 60) % 1440) + 1440) % 1440
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function timerText(seconds) {
  const remain = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(remain / 60)}:${String(remain % 60).padStart(2, '0')}`
}

function getDistrict(city, x, z) {
  let bestDistance = Infinity
  let closest = 'Porto Bruma'
  for (const district of city?.districts ?? []) {
    const distance = (district.x - x) ** 2 + (district.z - z) ** 2
    if (distance < bestDistance) {
      closest = district.name
      bestDistance = distance
    }
  }
  return closest
}

function drawCityMap(canvas, context, state, large) {
  if (!context || !state.city) return
  const { width, height } = canvas
  const extent = state.city.extent || 215
  const centerX = large ? 0 : state.x
  const centerZ = large ? 0 : state.z
  const range = large ? extent * 2 + 35 : 115
  const scale = Math.min(width, height) / range
  const ox = width / 2 - centerX * scale
  const oz = height / 2 - centerZ * scale
  const worldX = x => ox + x * scale
  const worldZ = z => oz + z * scale
  const start = worldX(-extent)
  const end = worldX(extent)
  const north = worldZ(-extent)
  const south = worldZ(extent)
  const roads = state.city.roads ?? []

  context.fillStyle = '#142628'
  context.fillRect(0, 0, width, height)
  context.strokeStyle = '#243636'
  context.lineWidth = 1
  context.beginPath()
  for (let tick = (ox % 31 + 31) % 31; tick < width; tick += 31) {
    context.moveTo(tick, 0)
    context.lineTo(tick, height)
  }
  for (let tick = (oz % 31 + 31) % 31; tick < height; tick += 31) {
    context.moveTo(0, tick)
    context.lineTo(width, tick)
  }
  context.stroke()
  context.fillStyle = '#323837'
  context.fillRect(start, north, end - start, south - north)
  context.strokeStyle = '#141c1d'
  context.lineWidth = scale * 16
  context.beginPath()
  for (const road of roads) {
    const x = worldX(road)
    const z = worldZ(road)
    context.moveTo(x, north)
    context.lineTo(x, south)
    context.moveTo(start, z)
    context.lineTo(end, z)
  }
  context.stroke()
  context.strokeStyle = '#5e7774'
  context.lineWidth = large ? 1.1 : 1.45
  context.setLineDash([4, 5])
  context.stroke()
  context.setLineDash([])
  context.fillStyle = '#4d5350'
  for (const block of state.city.blocks ?? []) {
    context.fillRect(worldX(block.x - block.w / 2), worldZ(block.z - block.d / 2), block.w * scale, block.d * scale)
  }

  if (large) {
    context.font = '600 11px system-ui'
    context.textAlign = 'center'
    for (const district of state.city.districts ?? []) {
      context.fillStyle = '#d4cbba'
      context.fillText(district.name.toUpperCase(), worldX(district.x), worldZ(district.z))
    }
  }

  for (const [index, pin] of (state.markers ?? []).entries()) {
    let x = worldX(pin.x)
    let z = worldZ(pin.z)
    if (!large) {
      const dx = x - width / 2
      const dz = z - height / 2
      const distance = Math.hypot(dx, dz)
      const boundary = width * .42
      if (distance > boundary) {
        x = width / 2 + dx * boundary / distance
        z = height / 2 + dz * boundary / distance
      }
    }
    const color = pinColors[pin.kind] ?? pinColors.target
    const radius = large ? 5 : 8
    context.fillStyle = color
    context.strokeStyle = '#151817'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(x, z - radius)
    context.lineTo(x + radius, z)
    context.lineTo(x, z + radius)
    context.lineTo(x - radius, z)
    context.closePath()
    context.fill()
    context.stroke()
    const majorPin = state.mission?.active || (index === 0 && pin.kind === 'contact' && state.mission?.chapters < 3)
    if (large && majorPin && pin.label) {
      context.font = '700 12px system-ui'
      const labelWidth = context.measureText(pin.label).width
      const labelX = x + radius + labelWidth + 22 < width ? x + radius + 9 : x - radius - labelWidth - 9
      context.textAlign = 'left'
      context.fillStyle = '#121b19'
      context.fillRect(labelX - 5, z - 10, labelWidth + 10, 18)
      context.fillStyle = color
      context.fillText(pin.label, labelX, z + 3)
    }
  }

  context.save()
  context.translate(worldX(state.x), worldZ(state.z))
  context.rotate(-(state.yaw || 0))
  const radius = large ? 7 : 12
  context.fillStyle = '#faf8ec'
  context.strokeStyle = '#161913'
  context.lineWidth = 2.5
  context.beginPath()
  context.moveTo(0, -radius)
  context.lineTo(radius * .79, radius * .72)
  context.lineTo(0, radius * .43)
  context.lineTo(-radius * .79, radius * .72)
  context.closePath()
  context.fill()
  context.stroke()
  context.restore()
}

export function createUI(callbacks = {}) {
  const root = document.querySelector('#interface')
  root.innerHTML = panel
  root.classList.add('mn-interface')
  const find = selector => root.querySelector(selector)
  const menu = find('[data-ui="menu"]')
  const pause = find('[data-ui="pause"]')
  const hud = find('[data-ui="hud"]')
  const mainAction = find('#start-game span')
  const pauseTitle = find('#mn-pause-title')
  const resumeAction = find('#resume-game span')
  const progress = find('#mn-progress')
  const chapters = find('#mn-chapters')
  const tapes = find('#mn-tapes')
  const reputation = find('#mn-reputation')
  const quality = find('#mn-quality')
  const volume = find('#mn-volume')
  const volumeValue = find('#mn-volume-value')
  const missionTitle = find('#mn-mission-title')
  const objective = find('#mn-objective')
  const details = find('#mn-detail')
  const timer = find('#mn-timer')
  const clock = find('#mn-clock')
  const cash = find('#mn-cash')
  const health = find('#mn-health')
  const heat = find('#mn-heat')
  const minMapCanvas = find('#mn-minimap-canvas')
  const minMapContext = minMapCanvas.getContext('2d')
  const district = find('#mn-district')
  const driving = find('#mn-driving')
  const carName = find('#mn-car-name')
  const speed = find('#mn-speed')
  const station = find('#mn-station')
  const prompt = find('#mn-prompt')
  const promptValue = prompt.querySelector('span')
  const cinematic = find('#mn-cinematic')
  const map = find('#mn-map')
  const fullMapCanvas = find('#mn-map-canvas')
  const fullMapContext = fullMapCanvas.getContext('2d')
  const toast = find('#mn-toast')

  let view = 'menu'
  let menuSettings = false
  let minimapDraw = -Infinity
  let fullMapDraw = -Infinity
  let toastTimer

  root.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action
    if (action === 'settings') {
      menuSettings = true
      show('menu')
      find('#resume-game').focus()
    } else if (action === 'resume' && menuSettings) {
      menuSettings = false
      show('menu')
      find('#open-controls').focus()
    } else if (action && callbacks[action]) {
      callbacks[action]()
    }
  })

  root.addEventListener('keydown', event => {
    if (event.code !== 'Escape' || !menuSettings) return
    event.preventDefault()
    event.stopPropagation()
    menuSettings = false
    show('menu')
    find('#open-controls').focus()
  })

  quality.addEventListener('change', () => callbacks.quality?.(quality.value))
  volume.addEventListener('input', () => {
    valueText(volumeValue, `${volume.value}%`)
    callbacks.volume?.(Number(volume.value) / 100)
  })

  function show(mode) {
    if (mode !== 'menu') menuSettings = false
    if (view !== mode && mode !== 'play') {
      map.hidden = true
      cinematic.hidden = true
    }
    view = mode
    menu.hidden = mode !== 'menu' || menuSettings
    pause.hidden = mode !== 'pause' && !menuSettings
    progress.hidden = mode !== 'pause'
    hud.hidden = mode !== 'play'
    root.dataset.mode = menuSettings ? 'settings' : mode
    valueText(pauseTitle, menuSettings ? 'Ajustes' : 'Pausa')
    valueText(resumeAction, menuSettings ? 'Voltar' : 'Continuar')
  }

  function notify(text) {
    if (!text) return
    valueText(toast, text)
    toast.dataset.active = 'true'
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { toast.dataset.active = 'false' }, 4300)
  }

  function showPrompt(text) {
    const content = (text ?? '').replace(/^\s*(\[E\]|E\s+[—–·-])\s*/i, '')
    prompt.hidden = !content
    valueText(promptValue, content)
  }

  function drawMap(state) {
    const now = performance.now()
    if (state.mapOpen && now - fullMapDraw >= 80) {
      drawCityMap(fullMapCanvas, fullMapContext, state, true)
      fullMapDraw = now
    } else if (!state.mapOpen && now - minimapDraw >= 65) {
      drawCityMap(minMapCanvas, minMapContext, state, false)
      minimapDraw = now
    }
  }

  function update(state) {
    const mission = state.mission ?? {}
    valueText(mainAction, mission.completed || mission.rep ? 'Continuar' : 'Jogar')
    if (view === 'pause') {
      valueText(chapters, `${mission.chapters ?? 0}/3`)
      valueText(tapes, `${mission.tapes ?? 0}/3`)
      valueText(reputation, money.format(mission.rep ?? 0))
    }
    if (state.quality && quality.value !== state.quality) quality.value = state.quality
    if (Number.isFinite(state.volume) && document.activeElement !== volume) {
      const amount = String(Math.round(state.volume * 100))
      if (volume.value !== amount) volume.value = amount
      valueText(volumeValue, `${amount}%`)
    }
    if (view !== 'play') return
    const isCinema = !!state.cinematic && !state.mapOpen
    hud.hidden = isCinema || !!state.mapOpen
    cinematic.hidden = !isCinema
    map.hidden = !state.mapOpen
    if (isCinema) return
    valueText(missionTitle, mission.title || (mission.active ? 'Em andamento' : 'Porto Bruma'))
    valueText(objective, mission.objective ?? '')
    valueText(details, mission.detail ?? '')
    timer.hidden = !Number.isFinite(mission.timer)
    if (!timer.hidden) valueText(timer, timerText(mission.timer))
    valueText(clock, clockText(state.time))
    valueText(cash, `R$ ${money.format(mission.cash ?? 0)}`)
    valueText(district, getDistrict(state.city, state.x, state.z))
    const healthValue = String(Math.round(Math.min(100, Math.max(0, state.health ?? 100))))
    if (health.getAttribute('aria-valuenow') !== healthValue) {
      health.setAttribute('aria-valuenow', healthValue)
      health.firstElementChild.style.width = `${healthValue}%`
    }
    const wanted = Number(state.wanted) || 0
    if (heat.dataset.wanted !== String(wanted)) {
      heat.dataset.wanted = String(wanted)
      heat.setAttribute('aria-label', `Nível de alerta ${wanted}`)
      for (let index = 0; index < heat.children.length; index++) {
        heat.children[index].dataset.active = String(index < wanted)
      }
    }
    driving.hidden = !state.car
    valueText(station, state.station?.name ?? state.station ?? 'Rádio')
    if (state.car) {
      const type = state.car.type ?? state.car
      const kmh = Math.round(Math.abs(state.speed ?? state.car.speed ?? 0) * 3.6)
      valueText(carName, carNames[type] ?? 'Veículo')
      if (speed.textContent !== String(kmh).padStart(3, '0')) {
        valueText(speed, String(kmh).padStart(3, '0'))
        speed.parentElement.nextElementSibling.firstElementChild.style.width = `${Math.min(100, kmh / 1.6)}%`
      }
    }
    showPrompt(state.prompt)
    drawMap(state)
  }

  show('menu')
  return { update, show, notify, drawMap, showPrompt }
}

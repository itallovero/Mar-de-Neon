const STATIONS = ['Bruma FM · 88,3', 'Onda Morta · 101,7', 'Rádio desligado']
const MIN_GAIN = 0.0001

const BRUMA_CHORDS = [
  [45, 55, 59, 60, 64],
  [41, 52, 55, 57, 60],
  [48, 55, 59, 62, 64],
  [43, 53, 57, 59, 62],
]
const ONDA_CHORDS = [
  [38, 50, 53, 57],
  [34, 50, 55, 57],
  [31, 46, 50, 57],
  [33, 45, 49, 55],
]
const BRUMA_MELODY = [
  [76, 74, 71, 72],
  [72, 69, 67, 64],
  [74, 76, 79, 76],
  [74, 71, 69, 67],
]
const ONDA_MELODY = [
  [69, 72, 65, 62],
  [69, 67, 62, 65],
  [62, 69, 67, 58],
  [61, 64, 67, 64],
]

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const note = midi => 440 * 2 ** ((midi - 69) / 12)

// Both stations use fixed original arrangements. The seed controls sound textures.
function noiseGenerator() {
  let seed = 146123
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
}

export function createAudio() {
  let context
  let master
  let mix
  let music
  let room
  let noise
  let street
  let rainLoop
  let siren
  let engine
  let volume = 0.66
  let station = 0
  let step = 0
  let nextBeat = 0
  let elapsed = 0
  let lastFootfall = -1
  const random = noiseGenerator()
  const targets = new WeakMap()

  function gain(input, value) {
    const node = context.createGain()
    node.gain.value = value
    node.connect(input)
    return node
  }

  function filter(input, type, frequency, q = 0.7) {
    const node = context.createBiquadFilter()
    node.type = type
    node.frequency.value = frequency
    node.Q.value = q
    node.connect(input)
    return node
  }

  function noiseLoop(type, frequency) {
    const level = gain(mix, 0)
    const tone = filter(level, type, frequency)
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.connect(tone)
    source.start()
    return {level: level.gain, tone: tone.frequency}
  }

  function oscillator(input, type, frequency) {
    const source = context.createOscillator()
    source.type = type
    source.frequency.value = frequency
    source.connect(input)
    return source
  }

  function buildGraph() {
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -14
    limiter.knee.value = 19
    limiter.ratio.value = 6
    limiter.attack.value = 0.003
    limiter.release.value = 0.2
    limiter.connect(context.destination)
    master = gain(limiter, volume)
    mix = gain(master, 1)
    music = gain(master, 0.7)

    const impulse = context.createBuffer(2, Math.floor(context.sampleRate * 0.55), context.sampleRate)
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel)
      for (let i = 0; i < data.length; i++) {
        data[i] = random() * (1 - i / data.length) ** 3.8
      }
    }
    const convolver = context.createConvolver()
    convolver.buffer = impulse
    convolver.connect(gain(music, 0.14))
    room = convolver

    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = random()

    street = noiseLoop('bandpass', 260)
    rainLoop = noiseLoop('highpass', 950)

    const motorLevel = gain(mix, 0)
    const motorTone = filter(motorLevel, 'lowpass', 185)
    const motor = oscillator(motorTone, 'sawtooth', 36)
    const cylinder = oscillator(gain(motorTone, 0.65), 'triangle', 72)
    const vibration = context.createGain()
    vibration.gain.value = 0
    const vibrationSpeed = oscillator(vibration, 'sine', 21)
    vibration.connect(motorLevel.gain)
    motor.start()
    cylinder.start()
    vibrationSpeed.start()
    engine = {level: motorLevel.gain, tone: motorTone.frequency, motor, cylinder,
      vibrationSpeed, vibrationDepth: vibration.gain}

    const sirenLevel = gain(mix, 0)
    const sirenTone = filter(sirenLevel, 'lowpass', 1300)
    const sweep = oscillator(sirenTone, 'triangle', 530)
    const overtone = oscillator(gain(sirenTone, 0.2), 'sine', 1060)
    sweep.start()
    overtone.start()
    siren = {level: sirenLevel.gain, sweep, overtone}
  }

  function start() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio) return
    try {
      if (!context || context.state === 'closed') {
        context = new Audio()
        buildGraph()
      }
      if (context.state !== 'running') context.resume()?.catch(() => {})
    } catch {
      // The game continues if its host disallows Web Audio.
    }
  }

  function smooth(param, value, time, decay = 0.07) {
    const previous = targets.get(param)
    if (value === previous || (value !== 0 && Math.abs(value - previous) < Math.max(0.0005, Math.abs(value) * 0.001))) return
    targets.set(param, value)
    param.setTargetAtTime(value, time, decay)
  }

  function setVolume(value) {
    if (!Number.isFinite(value)) return
    volume = clamp(value, 0, 1)
    if (master) smooth(master.gain, volume, context.currentTime)
  }

  function setStation(index) {
    if (!Number.isInteger(index)) return
    const selection = (index % STATIONS.length + STATIONS.length) % STATIONS.length
    if (station === selection) return
    station = selection
    step = 0
    nextBeat = context ? context.currentTime + 0.02 : 0
  }

  function envelope(destination, amplitude, time, duration, attack = 0.01) {
    const level = gain(destination, MIN_GAIN)
    level.gain.setValueAtTime(MIN_GAIN, time)
    level.gain.linearRampToValueAtTime(Math.max(MIN_GAIN, amplitude), time + attack)
    level.gain.exponentialRampToValueAtTime(MIN_GAIN, time + duration)
    return level
  }

  function disconnectAfter(source, nodes) {
    source.onended = () => {
      source.disconnect()
      for (const node of nodes) node.disconnect()
    }
  }

  function voice(destination, {frequency, to, type = 'sine', amplitude, time, duration, attack, wet = false}) {
    const level = envelope(destination, amplitude, time, duration, attack)
    if (wet) level.connect(room)
    const source = oscillator(level, type, frequency)
    if (to) source.frequency.exponentialRampToValueAtTime(to, time + duration * 0.76)
    source.start(time)
    source.stop(time + duration + 0.01)
    disconnectAfter(source, [level])
  }

  function burst(destination, {type = 'bandpass', frequency, q, amplitude, time, duration, attack = 0.003}) {
    const level = envelope(destination, amplitude, time, duration, attack)
    const tone = filter(level, type, frequency, q)
    const source = context.createBufferSource()
    source.buffer = noise
    source.connect(tone)
    source.start(time, (random() + 1) * 0.65)
    source.stop(time + duration + 0.01)
    disconnectAfter(source, [tone, level])
  }

  function percussion(time, beat, bruma) {
    if (beat === 0 || beat === 10 || (bruma && beat === 6)) {
      voice(music, {frequency: 126, to: 42, amplitude: 0.19, time, duration: 0.22, attack: 0.004})
    }
    if (beat === 4 || beat === 12) {
      burst(music, {frequency: 1180, amplitude: 0.13, time, duration: 0.13})
      voice(music, {frequency: 190, to: 127, amplitude: 0.07, time, duration: 0.095, attack: 0.004})
    }
    if (bruma || beat % 2 === 0) {
      const open = beat === 14 || beat === 6
      burst(music, {
        type: 'highpass', frequency: open ? 4400 : 6700, time,
        amplitude: (beat % 4 === 2 ? 0.083 : 0.042) * (bruma ? 1 : 0.68),
        duration: open ? 0.12 : 0.047,
      })
    }
    if (bruma && (beat === 3 || beat === 9 || beat === 15)) {
      voice(music, {
        frequency: beat === 9 ? 319 : 245, to: beat === 9 ? 180 : 135, type: 'triangle',
        amplitude: 0.074, time, duration: 0.14, attack: 0.004,
      })
    }
  }

  function arrange(time, index, bruma) {
    const bar = Math.floor(index / 16) % 4
    const beat = index % 16
    const chord = bruma ? BRUMA_CHORDS[bar] : ONDA_CHORDS[bar]
    percussion(time, beat, bruma)

    if (beat === 0 || beat === 8 || (bruma && beat === 13)) {
      const frequency = note(chord[0] + (beat === 13 ? 12 : 0))
      voice(music, {
        frequency, type: 'triangle', amplitude: 0.145, time,
        duration: beat === 13 ? 0.24 : 0.63, attack: 0.012,
      })
    }

    const chordHit = bruma ? beat === 0 || beat === 6 || beat === 11 : beat === 0
    if (chordHit) {
      for (let i = 1; i < chord.length; i++) {
        const frequency = note(chord[i])
        const when = time + i * 0.008
        const duration = bruma ? 0.62 : 2.55
        voice(music, {frequency, type: bruma ? 'triangle' : 'sine', amplitude: 0.041,
          time: when, duration, attack: bruma ? 0.013 : 0.29, wet: true})
        if (!bruma) {
          voice(music, {frequency: frequency * 1.003, amplitude: 0.033,
            time: when, duration: 2.22, attack: 0.35, wet: true})
        }
      }
    }

    const melodySteps = bruma ? [2, 7, 10, 14] : [3, 6, 11, 15]
    const melodyStep = melodySteps.indexOf(beat)
    if (melodyStep !== -1) {
      const melody = bruma ? BRUMA_MELODY : ONDA_MELODY
      const frequency = note(melody[bar][melodyStep])
      voice(music, {frequency, amplitude: 0.065, time, duration: bruma ? 0.32 : 0.7,
        attack: bruma ? 0.009 : 0.051, wet: true})
      voice(music, {frequency: frequency * 2, amplitude: 0.022, time: time + 0.003,
        duration: bruma ? 0.12 : 0.37, attack: 0.01, wet: true})
    }
  }

  function update(dt, {speed = 0, driving = false, siren: chase = 0, rain = 0, paused = false, type = ''} = {}) {
    if (!engine || context.state !== 'running') return
    const time = context.currentTime
    elapsed += clamp(dt, 0, 0.1)

    const motion = clamp(Math.abs(speed) / 43, 0, 1.35)
    const idle = type === 'van' || type === 'pickup' ? 28 : type === 'interceptor' ? 46 : 36
    const rpm = idle + motion * 115
    const moving = !paused && driving
    smooth(engine.level, moving ? 0.074 + motion * 0.074 : 0, time, 0.1)
    smooth(engine.motor.frequency, rpm, time, 0.1)
    smooth(engine.cylinder.frequency, rpm * 2.006, time, 0.1)
    smooth(engine.vibrationSpeed.frequency, rpm * 0.58, time, 0.1)
    smooth(engine.vibrationDepth, moving ? 0.013 + motion * 0.006 : 0, time, 0.1)
    smooth(engine.tone, 205 + motion * 410, time, 0.14)
    smooth(street.level, paused ? 0.018 : 0.036 + motion * 0.012, time, 0.21)
    smooth(street.tone, 220 + 55 * Math.sin(elapsed * 0.45), time, 0.21)
    smooth(rainLoop.level, paused ? 0 : clamp(Number(rain) || 0, 0, 1) * 0.12, time, 0.42)
    const sweep = 575 + 176 * Math.sin(elapsed * 6.3) + 64 * Math.sin(elapsed * 12.6)
    smooth(siren.level, paused ? 0 : clamp(Number(chase) || 0, 0, 1) * 0.095, time, 0.12)
    smooth(siren.sweep.frequency, sweep, time, 0.028)
    smooth(siren.overtone.frequency, sweep * 2.026, time, 0.028)
    smooth(music.gain, station === 2 ? 0 : paused ? 0.13 : driving ? 0.76 : 0.46, time, 0.16)

    if (station === 2) return
    const bruma = station === 0
    const interval = 60 / (bruma ? 94 : 76) / 4
    if (nextBeat < time - 0.12) nextBeat = time + 0.02
    while (nextBeat < time + 0.14) {
      arrange(Math.max(time, nextBeat), step, bruma)
      nextBeat += interval * (bruma ? (step % 2 ? 0.89 : 1.11) : 1)
      step = (step + 1) % 64
    }
  }

  function effect(name, intensity = 1) {
    if (!engine || context.state !== 'running') return
    const time = context.currentTime
    const force = clamp(Number(intensity) || 0, 0, 1.4)
    if (!force) return
    switch (name) {
      case 'step':
      case 'footstep':
        if (time - lastFootfall < 0.075) break
        lastFootfall = time
        burst(mix, {type: 'lowpass', frequency: 310 + random() * 60, amplitude: force * 0.26, time, duration: 0.105})
        burst(mix, {frequency: 1550 + random() * 180, amplitude: force * 0.055, time: time + 0.008, duration: 0.073})
        break
      case 'crash':
      case 'collision':
      case 'collide':
      case 'impact':
      case 'hit':
        burst(mix, {type: 'lowpass', frequency: 710, q: 1.7, amplitude: force * 0.42, time, duration: 0.31})
        burst(mix, {frequency: 1440, q: 2.7, amplitude: force * 0.16, time: time + 0.017, duration: 0.25})
        voice(mix, {frequency: 112, to: 37, type: 'triangle', amplitude: force * 0.23, time, duration: 0.22})
        break
      case 'jump':
      case 'land':
        burst(mix, {type: 'lowpass', frequency: name === 'jump' ? 490 : 320, amplitude: force * 0.19, time, duration: 0.14})
        break
      case 'collectible':
      case 'collect':
      case 'success':
      case 'complete':
      case 'reward':
      case 'mission':
        for (const [index, pitch] of [64, 69, 71, 76].entries()) {
          voice(mix, {frequency: note(pitch), type: 'triangle', amplitude: force * 0.1, time: time + index * 0.082, duration: 0.48, wet: true})
        }
        break
      case 'signal':
        burst(mix, {frequency: 1860, q: 1.1, amplitude: force * 0.31, time, duration: 0.26})
        voice(mix, {frequency: 720, to: 1030, type: 'triangle', amplitude: force * 0.07,
          time: time + 0.023, duration: 0.14, attack: 0.006})
        voice(mix, {frequency: note(81), amplitude: force * 0.12,
          time: time + 0.165, duration: 0.33, attack: 0.008, wet: true})
        break
      case 'fail':
      case 'respawn':
        voice(mix, {frequency: 248, to: 71, type: 'triangle', amplitude: force * 0.19, time, duration: 0.47, wet: true})
        break
      case 'enter':
      case 'exit':
      case 'door':
        burst(mix, {type: 'lowpass', frequency: 420, q: 1.8, amplitude: force * 0.38, time, duration: 0.17})
        voice(mix, {frequency: 101, to: 58, type: 'triangle', amplitude: force * 0.13, time, duration: 0.15})
        break
      case 'skid':
        burst(mix, {frequency: 2580, q: 2, amplitude: force * 0.12, time, duration: 0.23})
        break
      case 'horn':
        voice(mix, {frequency: 335, type: 'square', amplitude: force * 0.039, time, duration: 0.3})
        voice(mix, {frequency: 412, type: 'triangle', amplitude: force * 0.13, time, duration: 0.3})
        break
      case 'heat':
      case 'wanted':
        voice(mix, {frequency: 310, to: 460, type: 'triangle', amplitude: force * 0.16, time, duration: 0.27})
        break
      case 'interact':
      case 'select':
      case 'confirm':
      case 'ui':
        voice(mix, {frequency: 530, to: 392, type: 'triangle', amplitude: force * 0.12, time, duration: 0.078, attack: 0.004})
        break
    }
  }

  return {start, update, effect, setVolume, setStation, stations: [...STATIONS]}
}

const SAVE_KEY = 'mare-de-neon.progress.v1'
const REPAIR_PRICE = 150
const CONTACT_RADIUS = 5.8

function point(x, z, label, kind = 'target') {
  return { x, z, label, kind }
}

const story = [
  {
    title: 'Frequência fantasma',
    contact: point(-5, -2, 'Joca · Rádio Bruma', 'contact'),
    intro: 'Joca · Em Porto Bruma, até o silêncio tem dono. Pegue a fita na cabine da avenida.',
    reward: 450,
    stages: [
      {
        ...point(-5, -55, 'Cabine da avenida'),
        objective: 'Recolha a fita na cabine da avenida',
        detail: 'Siga a avenida ao norte. Há um cupê estacionado perto da Rádio Bruma.',
        action: 'Recolher a fita',
        dialogue: 'Iara · “Concessão aprovada antes da votação.” Maya precisa ouvir isto.',
      },
      {
        ...point(55, -64, 'Maya · Viaduto norte'),
        objective: 'Leve a fita a Maya',
        detail: 'Vire a leste no cruzamento e encontre Maya no viaduto norte.',
        action: 'Entregar a fita',
      },
    ],
  },
  {
    title: 'Papel salgado',
    contact: point(55, -64, 'Maya · Viaduto norte', 'contact'),
    intro: 'Maya · A fita abre uma porta. A planilha da enseada mostra quem passou por ela.',
    reward: 800,
    stages: [
      {
        ...point(124, 96, 'Enseada · Arquivo'),
        objective: 'Recolha a planilha na Enseada Industrial',
        detail: 'Leve um carro. A partir do arquivo, a saída do cais tem hora marcada.',
        action: 'Recolher a planilha',
        dialogue: 'Maya · O portão do cais fecha em 85 segundos. Iara, vá!',
        heat: 2,
        timer: 85,
        needsCar: true,
      },
      {
        ...point(-3, 176, 'Cais · Barco de coleta'),
        objective: 'Entregue a planilha no Cais das Lanternas',
        detail: 'O barco de coleta espera no extremo sul da avenida central.',
        action: 'Entregar a planilha',
      },
    ],
  },
  {
    title: 'A cidade escuta',
    contact: point(-3, 176, 'Maya · Cais das Lanternas', 'contact'),
    intro: 'Maya · Um arquivo pode sumir. Um bairro inteiro ouvindo a mesma denúncia dá mais trabalho.',
    reward: 1250,
    ending: 'Iara · Boa noite, Porto Bruma. Agora vocês vão ouvir os nomes.',
    stages: [
      {
        ...point(64, -90, 'Jardim do Farol · Repetidora'),
        objective: 'Ative a repetidora do Jardim do Farol',
        detail: 'Leve a cópia pelo eixo leste até a estação do farol.',
        action: 'Ativar a repetidora',
        dialogue: 'Joca · Farol no ar. Me entregue a fita-mãe que eu abro o microfone.',
      },
      {
        ...point(-5, -2, 'Rádio Bruma · Estúdio'),
        objective: 'Transmita os documentos pela Rádio Bruma',
        detail: 'Volte ao prédio onde a história começou.',
        action: 'Abrir o microfone',
      },
    ],
  },
]

const race = {
  id: 'race',
  title: 'Volta dos letreiros',
  contact: point(55, 7, 'Largada · Volta dos letreiros', 'race'),
  intro: 'Volta dos letreiros · Passe por todos os portais na ordem e volte à largada.',
  reward: 420,
  timer: 80,
  stages: [
    point(117, 7, '01 · Avenida leste', 'race'),
    point(124, -53, '02 · Viaduto norte', 'race'),
    point(63, -63, '03 · Retorno do farol', 'race'),
    point(63, 55, '04 · Baixada', 'race'),
    point(117, 56, '05 · Avenida da enseada', 'race'),
    point(125, 7, '06 · Retorno do centro', 'race'),
    point(55, 7, '07 · Chegada', 'race'),
  ],
}

const courier = {
  id: 'courier',
  title: 'Última remessa',
  contact: point(-55, 65, 'Nina · Mercado da Maré', 'contact'),
  intro: 'Nina · É comida, Iara. O bairro do cais ainda janta depois da meia-noite.',
  reward: 340,
  timer: 105,
  stages: [
    {
      ...point(-116, 128, 'Vila baixa · Ponto de apoio'),
      objective: 'Entregue a primeira caixa na Vila Baixa',
      detail: 'Siga para oeste e desça a avenida da vila.',
      action: 'Entregar a primeira caixa',
      dialogue: 'Nina · Falta só o pessoal do cais. Diga que mandei um abraço.',
    },
    {
      ...point(4, 183, 'Cais · Cantina'),
      objective: 'Leve a última caixa à cantina do cais',
      detail: 'Continue para o sul antes de cruzar rumo à avenida central.',
      action: 'Entregar a última caixa',
    },
  ],
}

const stations = [
  {
    ...point(-123, -81, 'Sinal pirata · Vila das Ondas', 'secret'),
    id: 'ondas',
    fragment: 'Vila das Ondas · “Quando o mar subiu, foi a vizinha quem trouxe a luz.”',
  },
  {
    ...point(65, -88, 'Sinal pirata · Jardim do Farol', 'secret'),
    id: 'farol',
    fragment: 'Jardim do Farol · “Gravem esta data. O parque ainda é nosso.”',
  },
  {
    ...point(55, 161, 'Sinal pirata · Cais das Lanternas', 'secret'),
    id: 'cais',
    fragment: 'Cais das Lanternas · “Aqui, cada lanterna é o endereço de quem foi embora.”',
  },
]

const garages = [
  point(5, -116, 'Oficina · Centro', 'contact'),
  point(124, 116, 'Oficina · Enseada', 'contact'),
]

const INITIAL_PROFILE = {
  cash: 0,
  rep: 0,
  chapter: 0,
  jobs: 0,
  courierBest: null,
  raceBest: null,
  tapes: [],
}

function nonnegative(value, fallback = 0) {
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback
}

function loadProfile(storage) {
  try {
    const data = JSON.parse(storage?.getItem(SAVE_KEY) ?? 'null')
    if (data && typeof data === 'object') {
      return {
        cash: nonnegative(data.cash),
        rep: nonnegative(data.rep),
        chapter: Math.min(story.length, nonnegative(data.chapter)),
        jobs: nonnegative(data.jobs),
        courierBest: nonnegative(data.courierBest, null),
        raceBest: nonnegative(data.raceBest, null),
        tapes: Array.isArray(data.tapes) ? stations.filter((station) => data.tapes.includes(station.id)).map(({ id }) => id) : [],
      }
    }
  } catch {
    // Storage can fail in private browsing or when the host disables it.
  }
  return { ...INITIAL_PROFILE, tapes: [] }
}

function browserStorage() {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

function near(player, marker, radius = CONTACT_RADIUS) {
  return Math.hypot(player.x - marker.x, player.z - marker.z) <= radius
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

export function createMissions(hooks = {}, storage = browserStorage()) {
  const { notify = () => {}, sound = () => {}, addHeat = () => {} } = hooks
  const profile = loadProfile(storage)
  let active = null
  let listening = null
  let markers = []

  function save() {
    try {
      storage?.setItem(SAVE_KEY, JSON.stringify(profile))
    } catch {
      // Keep progress for the current session if storage is unavailable.
    }
  }

  function getNextChapter() {
    return story[profile.chapter]
  }

  function updateMarkers() {
    if (active) {
      markers = [active.job.stages[active.index]]
      return
    }
    if (listening) {
      markers = [listening.station]
      return
    }
    const chapter = getNextChapter()
    markers = [
      ...(chapter ? [chapter.contact] : []),
      ...(profile.chapter ? [race.contact, courier.contact, ...garages] : []),
      ...stations.filter((station) => !profile.tapes.includes(station.id)),
    ]
  }

  function start(job) {
    active = { job, index: 0, remaining: job.timer ?? null, elapsed: 0 }
    updateMarkers()
    notify(job.intro)
    sound('confirm', 0.6)
  }

  function finish() {
    const { job, elapsed } = active
    profile.cash += job.reward
    profile.rep += job.id ? 1 : 3
    profile.jobs += 1
    if (!job.id) profile.chapter += 1

    let record = ''
    if (job.id) {
      const key = job.id === 'race' ? 'raceBest' : 'courierBest'
      const result = Math.max(1, Math.ceil(elapsed))
      if (profile[key] === null || result < profile[key]) {
        profile[key] = result
        record = ` · recorde ${formatTime(result)}`
      }
    }

    active = null
    save()
    updateMarkers()
    notify(`Concluído · ${job.title} · +R$ ${job.reward}${record}${job.ending ? ` · ${job.ending}` : ''}`)
    sound('success', 1)
  }

  function advance() {
    const stage = active.job.stages[active.index]
    if (stage.heat) addHeat(stage.heat)
    if (stage.timer) active.remaining = stage.timer
    active.index += 1

    if (active.index === active.job.stages.length) {
      finish()
      return
    }

    updateMarkers()
    if (stage.dialogue) notify(stage.dialogue)
    else if (active.job.id === 'race') notify(`Portal ${active.index}/${active.job.stages.length}`)
    sound('confirm', 0.8)
  }

  function fail(message) {
    const title = active.job.title
    active = null
    updateMarkers()
    notify(`${title} · ${message}`)
    sound('fail', 0.75)
  }

  function update(dt, player) {
    if (listening) {
      if (player.car || !near(player, listening.station, 3.5) || player.health <= 0) {
        listening = null
        updateMarkers()
        notify('Sinal perdido. Fique junto à antena para sintonizar.')
        return
      }
      listening.remaining -= dt
      if (listening.remaining > 0) return

      profile.tapes.push(listening.station.id)
      profile.rep += 1
      const allTapes = profile.tapes.length === stations.length
      profile.cash += allTapes ? 480 : 100
      const caption = listening.station.fragment
      notify(allTapes ? `${caption} · Sintonia completa · +R$ 480` : `${caption} · +R$ 100`)
      sound('success', 0.8)
      listening = null
      save()
      updateMarkers()
      return
    }

    if (!active) return
    if (player.health <= 0) {
      fail('interrompida. Volte ao ponto de partida.')
      return
    }

    active.elapsed += dt
    if (active.remaining !== null) {
      const previous = active.remaining
      active.remaining -= dt
      if (active.remaining <= 0) {
        fail('tempo esgotado. Volte ao ponto de partida para tentar novamente.')
        return
      }
      if (previous > 15 && active.remaining <= 15) {
        notify('Restam 15 segundos.')
        sound('confirm', 0.5)
      }
    }

    if (active.job.id === 'race' && player.car && near(player, active.job.stages[active.index], 9)) advance()
  }

  function nextAction(player) {
    if (listening) return null
    if (active) {
      if (active.job.id === 'race') return null
      const stage = active.job.stages[active.index]
      return near(player, stage) ? { type: 'stage', target: stage, label: stage.action } : null
    }

    const chapter = getNextChapter()
    if (chapter && near(player, chapter.contact)) return { type: 'job', target: chapter, label: `Iniciar ${chapter.title}` }
    if (profile.chapter && near(player, race.contact)) return { type: 'job', target: race, label: 'Largar na Volta dos letreiros' }
    if (profile.chapter && near(player, courier.contact)) return { type: 'job', target: courier, label: 'Iniciar Última remessa' }

    if (profile.chapter && player.car && garages.some((garage) => near(player, garage))) {
      return { type: 'repair', label: `Reparar carro · R$ ${REPAIR_PRICE}` }
    }

    const station = stations.find((item) => !profile.tapes.includes(item.id) && near(player, item, 3.5))
    return station && !player.car ? { type: 'listen', target: station, label: 'Sintonizar sinal pirata' } : null
  }

  function canHandoff(player) {
    if (player.car && Math.abs(player.car.speed) > 4) {
      notify('Reduza a velocidade para interagir.')
      return false
    }
    return true
  }

  function interact(player) {
    const action = nextAction(player)
    if (!action) return false
    if (!canHandoff(player)) return true

    if (action.type === 'stage') {
      if (action.target.needsCar && !player.car) notify('Traga um carro para transportar a planilha.')
      else advance()
    } else if (action.type === 'job') {
      if (action.target.id && !player.car) notify('Traga um carro para começar esta atividade.')
      else start(action.target)
    } else if (action.type === 'listen') {
      listening = { station: action.target, remaining: 2.6 }
      updateMarkers()
      sound('signal', 0.75)
    } else if (player.car.damage <= 0) {
      notify('O carro já está em boas condições.')
    } else if (profile.cash < REPAIR_PRICE) {
      notify(`O reparo custa R$ ${REPAIR_PRICE}.`)
    } else {
      player.car.damage = 0
      profile.cash -= REPAIR_PRICE
      save()
      notify('Carro reparado · −R$ 150')
      sound('success', 0.65)
    }
    return true
  }

  function getState() {
    const job = active?.job
    const stage = job?.stages[active.index]
    const chapter = getNextChapter()
    let title = chapter?.title ?? 'Porto Bruma livre'
    let objective = chapter ? `Encontre ${chapter.contact.label}` : 'Explore Porto Bruma e escolha uma atividade'
    let detail = chapter ? 'Siga o marcador de contato e interaja ao chegar.' : 'Há corridas, entregas e sinais piratas pela cidade.'

    if (listening) {
      title = 'Sintonia da Bruma'
      objective = `Captando sinal · ${listening.station.label.split(' · ')[1]}`
      detail = 'Permaneça junto à antena até completar a gravação.'
    }

    if (job) {
      title = job.title
      objective = stage.objective ?? `Passe pelo portal ${active.index + 1}/${job.stages.length}`
      detail = stage.detail ?? `Destino · ${stage.label}`
    }

    return {
      cash: profile.cash,
      rep: profile.rep,
      title,
      objective,
      detail,
      timer: active?.remaining ?? null,
      active: Boolean(active || listening),
      completed: profile.jobs,
      chapters: profile.chapter,
      tapes: profile.tapes.length,
      raceBest: profile.raceBest,
      courierBest: profile.courierBest,
    }
  }

  function reset() {
    if (active) fail('interrompida. Volte ao ponto de partida.')
    if (listening) {
      listening = null
      updateMarkers()
    }
  }

  updateMarkers()
  return {
    update,
    interact,
    prompt: (player) => nextAction(player)?.label ?? '',
    reset,
    abandon: reset,
    get state() { return getState() },
    get markers() { return markers },
  }
}

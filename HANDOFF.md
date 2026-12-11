# Handoff · Maré de Neon

**Edição 1.0.0** · Jogo 3D de mundo aberto para desktop · Porto Bruma, Brasil fictício

## Estrutura

```text
.
├── .gitignore
├── README.md
├── HANDOFF.md
├── TESTES.md
├── CREDITOS.md
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── art/
│   └── build_relay.py
├── public/
│   ├── icon.svg
│   ├── licenses/
│   │   └── three.txt
│   └── models/
│       ├── farol-do-porto.glb
│       └── relay.glb
├── scripts/
│   ├── build-portable.mjs
│   └── generate_farol.py
├── src/
│   ├── assets.js
│   ├── atmosphere.js
│   ├── audio.js
│   ├── beacons.js
│   ├── city.js
│   ├── controls.js
│   ├── main.js
│   ├── missions.js
│   ├── models.js
│   ├── traffic.js
│   ├── ui.css
│   └── ui.js
└── tests/
    ├── browser.mjs
    ├── missions.test.js
    └── traffic.test.js
```

As pastas `node_modules/`, `dist/` e `test-results/` são geradas localmente.

## Arquitetura

O cliente é JavaScript ES modules, Three.js com WebGL 2 e interface HTML/CSS. O Vite gera arquivos estáticos com caminhos relativos. `main.js` conecta entrada, câmera, renderização e estados do jogo. `traffic.js` resolve condução, colisões com o mapa e carros, pedestres e policiais. `missions.js` resolve objetivos, prazos, recompensas, oficinas e persistência. `ui.js` desenha HUD, mapa e menus, e `audio.js` gera trilhas e efeitos em Web Audio após o primeiro gesto.

A cidade usa geração determinística, malhas instanciadas por região e materiais compartilhados. Texturas de asfalto e letreiros são criadas em Canvas 2D. A água e o céu usam shaders GLSL. As colisões da cidade consultam estruturas vizinhas indexadas por quadra. Objetos distantes são descartados pelo frustum e por distância. As opções gráficas ajustam a escala de renderização, as sombras e a quantidade de chuva.

A economia e os ajustes usam `localStorage` da origem em execução. Nenhum servidor, conta, API, segredo ou variável de ambiente é necessário para jogar.

## Dependências e comandos

| Recurso | Versão | Uso |
| --- | --- | --- |
| Three.js | 0.183.2 | Renderização e carregamento glTF |
| Vite | 7.3.1 | Desenvolvimento e build |
| Playwright Core | 1.58.2 | Roteiros QA no Chromium, com o binário separado |
| Node.js | ≥ 22.12.0 | Compilação e testes. Utilizado 24.22.3 |
| Blender | 4.3.2 | Regeneração opcional dos dois GLB originais |

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
npm run build:portable
```

O build estático sai em `dist/`. O comando portátil gera `Maré de Neon.html`, com o programa, o CSS, os modelos e o ícone incorporados. Para indicar outro destino, use `npm run build:portable -- caminho/arquivo.html`.

## Publicação

Importe o repositório na Vercel e selecione **Vite**. Use a raiz do projeto, `npm ci` para instalar, `npm run build` para compilar e `dist` como diretório de saída. Escolha uma versão de Node.js suportada que satisfaça o requisito acima. Não há variáveis de ambiente nem regras de rewrite necessárias. Outra hospedagem estática pode servir o mesmo conteúdo de `dist/` pela raiz ou por um subdiretório.

Para transferir o ZIP a um repositório GitHub vazio, extraia a pasta do projeto, confira os arquivos e execute, trocando `URL_DO_REPOSITORIO_AUTORIZADO` pelo destino do jogo.

```sh
git init -b main
git add .
git commit -m "Import Maré de Neon v1.0.0"
git remote add origin URL_DO_REPOSITORIO_AUTORIZADO
git push -u origin main
```

Se o destino já tiver histórico, clone-o primeiro e importe os arquivos preservando seus commits. Para publicar uma cópia da versão congelada, compile o commit de entrega sem alterações. O manifesto de arquivos, SHA-256 e versão acompanha os artefatos.

## Inventário

| Recurso | Fonte editável |
| --- | --- |
| Farol de morro, malha e materiais | `scripts/generate_farol.py` → `public/models/farol-do-porto.glb` |
| Repetidora de sinal, malha e materiais | `art/build_relay.py` → `public/models/relay.glb` |
| Carros, Iara, pedestres e policiais | `src/models.js` |
| Edifícios, orla, letreiros, asfalto, vegetação, água | `src/city.js` |
| Céu, serra, luz e chuva | `src/atmosphere.js` |
| Rádios, sons e filtros | `src/audio.js` |
| Marca, ícone e interface | `public/icon.svg`, `src/ui.js`, `src/ui.css` |

Regere os modelos com `blender -b -P scripts/generate_farol.py` e `blender -b -P art/build_relay.py`. Os GLB finais já acompanham o código.

## Limitações

A edição é para desktop com teclado e mouse. A câmera e a colisão são ajustadas à escala do jogo, com física veicular arcade. Os interiores não são exploráveis. O modo policial se limita a perseguição, bloqueio, dano e recuperação. O salvamento é local ao navegador e conserva o progresso concluído.

## Registro de produção

A organização forneceu o enunciado e o ambiente. Durante o desenvolvimento, a implementação, a produção gráfica, os testes e o preparo da entrega ocorreram autonomamente, com agentes nativos autorizados no ambiente. Não houve intervenção humana adicional. Custo financeiro adicional efetivo de **R$ 0,00**.

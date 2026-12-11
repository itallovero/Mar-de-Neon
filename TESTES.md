# Relatório de testes · Maré de Neon 1.0.0

O código passou por testes em Node.js e no Chromium. O ambiente Cloud usa Chromium 156.0.8078.79 com ANGLE/SwiftShader, sem GPU dedicada exposta. Resultados de renderização neste ambiente não representam uma GPU de desktop.

## Testes de lógica

**11 de 11 passaram** com `npm test`.

- Campanha completa, três capítulos, recompensas e carregamento de progresso.
- Prazo de entrega, interrupção no respawn, retorno à missão e proteção contra recompensa duplicada.
- Ordem e exigência de carro na corrida. Novo recorde fora do tempo anterior.
- Entrega de mercado, pagamento, gasto na oficina e restauração do veículo.
- Coleta, interrupção e persistência das transmissões do bairro.
- Armazenamento bloqueado ou corrompido.
- Condução, direção, freio, marcha a ré e desembarque.
- Colisão com a cidade, danos ao carro e à personagem e respawn.
- Rotas de veículos e pedestres, e conversa com NPC.
- Escalonamento e término da perseguição. Um interceptor também pode desembarcar um agente.

A validação de integração da cidade incluiu 4.970 amostras de faixa com raio de 1,15 m, limites do mapa, litoral e acesso aos marcadores testados. Em uma simulação de um minuto com a malha de colisão real, os 14 veículos autônomos circularam sem violar os colisores da rua.

## Navegador

- A build de produção abriu em 1440 × 900, mostrou o menu e iniciou a cena 3D. A interface da build também foi verificada em 800 × 480 e 390 × 780. O viewport estreito valida a disposição da interface, e o jogo requer teclado e mouse.
- A verificação da interface cobriu abertura e retorno dos ajustes, pausa e retomada, desenho do mapa, fechamento pelo teclado e câmera cinematográfica.
- Durante o teste do jogo, o controlador foi exercitado com teclado e mouse. Foram observados salto, retorno ao solo, câmera orbital, circulação autônoma, entrada no carro, aceleração, velocímetro, ré e saída.
- A primeira missão foi completada navegando pela cidade com teclado. Depois de recarregar, o saldo de R$ 450 e o segundo capítulo permaneceram disponíveis.
- O teste isolado de Web Audio mediu sinal de ambas as estações, motor, sirene, chuva, impacto, passos e missão. O analisador registrou silêncio com volume zero.
- O Chromium gerenciado bloqueia navegação para `file://` por política. O HTML autônomo foi executado com o conteúdo exato do arquivo em uma página offline, sem requisições externas nem erros JavaScript.

## Amostra de desempenho

Em 880 × 540, com a qualidade baixa e SwiftShader, o Chromium apresentou 6 quadros em uma janela de 2.783 ms logo após abrir uma nova sessão. O quadro amostrado registrou 314 chamadas de desenho e 287.120 triângulos. A execução desse renderizador por software permaneceu abaixo da meta de fluidez em desktop. A simulação usa subpassos limitados para reduzir a desaceleração do jogo durante quadros longos e manter os testes de colisão. A taxa de quadros em uma GPU física ficou sem medição.

## Reproduzir

```sh
npm ci
npm test
npm run dev -- --port 3000
```

Em outro terminal, execute `npm run test:browser`. Use `MARE_CHROMIUM_BIN` caso o Chromium esteja em outro caminho. Opcionalmente defina `MARE_RELEASE_URL` com a URL da build de produção e `MARE_PORTABLE_URL` com o caminho do arquivo HTML. O roteiro registra capturas e `browser.json` em `test-results/`. Use `MARE_CHROMIUM_SOFTWARE=0` para medir via configuração gráfica normal da máquina de teste.

`npm run build` gera a versão estática. `npm run build:portable` gera a versão incorporada. A verificação do build inclui os modelos de farol e repetidora e o carregamento de uma nova sessão após recarregar a página.

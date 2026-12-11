# Maré de Neon

Iara Vale é entregadora em Porto Bruma. Uma fita sobre a concessão do porto coloca sua próxima entrega no centro de uma disputa pelo futuro da cidade. Encontre Joca na Rádio Bruma para começar.

**Maré de Neon** é um jogo 3D de mundo aberto para navegador, em português brasileiro. A campanha tem três capítulos. A volta cronometrada, a entrega do mercado e as oficinas abrem após o primeiro capítulo. Os três sinais piratas já podem ser encontrados no começo do jogo.

## Jogar

Use um navegador de desktop com WebGL 2, teclado e mouse. Se recebeu **Maré de Neon.html**, basta abrir o arquivo no navegador. Se recebeu a pasta estática `dist/`, sirva-a por HTTP. O jogo carrega os recursos no próprio navegador e roda sem conta.

| Controle | Ação |
| --- | --- |
| W A S D ou setas | Mover ou dirigir |
| Shift | Correr a pé |
| Espaço | Saltar ou usar o freio de mão |
| Arrastar com o mouse | Orbitar a câmera |
| Roda do mouse | Ajustar a distância da câmera |
| E | Conversar, interagir e iniciar atividades |
| F | Entrar ou sair do veículo |
| R | Trocar de rádio |
| M | Abrir ou fechar o mapa de Porto Bruma |
| C | Alternar a câmera cinematográfica |
| Esc | Fechar o mapa ou pausar |

Um carro amarelo fica perto do ponto de partida. Aproxime-se da porta e use **F**. Para entregar um item dirigindo, quase pare antes de usar **E**. Os ajustes de volume e qualidade ficam no menu de pausa.

## O que há em Porto Bruma

- Seis distritos com comércio, moradias, indústria, jardim, centro e orla. Há placas em português, farol, terminais e arquitetura original.
- Cinco modelos de veículos com aceleração, frenagem, marcha a ré, diferença de aderência e velocidade, derrapagem e danos. A cidade começa com 12 veículos estacionados e 14 em circulação autônoma.
- Trinta pedestres com rotas, reações e conversas. O sistema policial fictício escala até três níveis e reage à condução e à história.
- História em três capítulos, entregas, corrida com recorde, oficinas e coleta de três transmissões de bairro. Em **Sintonia da Bruma**, Iara precisa parar a pé junto à repetidora para gravar cada voz.
- Duas rádios originais, efeitos sintetizados, ciclo de luz, chuva, HUD, minimapa, mapa tático e câmera cinematográfica.
- Dinheiro, reputação, capítulos, fitas, tempos e ajustes salvos no navegador. Missões em andamento recomeçam no ponto de contato após recarregar.

## Desenvolvimento

Requisitos de desenvolvimento, Node.js 22.12 ou superior e npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

O build sai em `dist/`. Para um arquivo HTML com os recursos embarcados, execute `npm run build:portable`. O [handoff](HANDOFF.md) traz a estrutura, o inventário e a configuração de publicação. O [relatório](TESTES.md) registra o que foi verificado.

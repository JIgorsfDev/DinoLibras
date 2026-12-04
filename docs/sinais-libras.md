# Sinais de Libras usados no DinoLibras (Pessoa 5)

O MediaPipe (Pessoa 4) entrega 21 pontos de cada mão. O arquivo
`Front-end/js/reconhecimentoSinais.js` transforma esses pontos em comandos
usando regras geométricas e envia o evento `comando-libras` para o fluxo do
jogo (`Front-end/index.js`, Pessoa 6).

Os sinais seguem os vídeos de referência enviados ao grupo. As regras foram
calibradas rodando o próprio MediaPipe sobre esses vídeos: cada vídeo dispara
apenas o seu comando.

## Comandos

| Comando | Sinal em Libras | Como o jogo reconhece | Tipo |
|---|---|---|---|
| **Pular** | Mão de apoio aberta, palma para cima. A outra mão em "V" invertido (indicador e médio = pernas) salta sobre a palma. | A mão de cima **sobe** em relação à mão de apoio (≥ 0,6 tamanho de mão em até 0,4 s). Cada salto = um pulo. Também funciona só com o "V" invertido, sem a mão de apoio. | Movimento |
| **Abaixar** | Duas mãos espalmadas, palmas para baixo, que **descem** da altura da cabeça até o peito. | As duas mãos, com dedos na horizontal, descem ≥ 1 tamanho de mão. O dino fica abaixado enquanto as mãos ficarem embaixo; levanta ao subir as mãos ou tirá-las da câmera. | Movimento + contínuo |
| **Começar** | Mão de apoio aberta, palma para cima. A outra mão de lado, **polegar para cima**, apoiada sobre a palma. | Polegar para cima sobre a mão aberta, mantido por 0,4 s. | Estático (2 mãos) |
| **Pausar** | Mão **fechada** batendo sobre a outra mão fechada. | Um punho sobre o outro, encostados, por 0,4 s. Repetir o sinal **retoma** o jogo. | Estático (2 mãos) |
| **Recomeçar** | **Polegar para baixo** seguido do sinal de COMEÇAR. | Polegar para baixo (a outra mão pode ficar à vista) e, em até 5 s, o sinal de COMEÇAR. O painel mostra "agora faça COMEÇAR" enquanto a janela estiver aberta. Funciona no Game Over, com o jogo pausado e na tela inicial. | Sequência |
| **Acabar** | Mãos abertas, palmas para baixo, **cruzadas** em "X", que se **separam** para os lados. | Mãos cruzadas **ou juntas** e, em até 1,5 s, separadas (pulsos se afastam ≥ 1,5 tamanho de mão). Encerra a partida e mostra a pontuação. | Movimento (2 mãos) |

Uma mão aberta sozinha, uma mão fechada sozinha ou mãos paradas não acionam
nada: são posições de descanso.

## Como funciona o reconhecimento

1. **Características de cada mão** (`analisarMao`): para cada dedo soma-se a
   flexão das três articulações (menos de 60° = estendido, mais de 140° =
   dobrado, entre os dois = curvo). Também são calculadas a direção da mão e
   dos dedos (cima/baixo/horizontal), a direção do polegar e o tamanho da
   mão (pulso → base do dedo médio), que é a unidade de todas as distâncias.
   Assim o reconhecimento não depende da distância até a câmera.
2. **Classificação do frame** (`classificarFrame`), em ordem de prioridade:
   punho sobre punho → polegar para cima sobre palma → "pernas" sobre palma →
   "V" invertido → mãos cruzadas → mãos espalmadas lado a lado → polegar para baixo.
3. **Filtro temporal** (`criarReconhecedor`):
   - sinais estáticos disparam uma única vez por gesto; falhas de até 250 ms
     da detecção não zeram a contagem;
   - sinais de movimento comparam a posição das mãos dentro de uma janela de tempo;
   - cada comando tem um tempo mínimo entre disparos (cooldown).

### O que os vídeos mostraram (e por que as regras são assim)

- No **Pular**, a mão em "V" aponta para a câmera e aparece encurtada: o
  MediaPipe às vezes vê os dedos esticados, às vezes curvados. Por isso a
  regra usa o **movimento relativo à mão de apoio**, que é bem nítido.
- No **Abaixar**, os dedos das mãos espalmadas aparecem levemente curvados;
  a regra aceita dedos esticados ou curvos, desde que na horizontal.
- No **Começar**, a mão de cima é vista de lado e os dedos parecem dobrados,
  mas o **polegar para cima** é sempre claro — é ele que a regra usa.
- No **Acabar**, quando as mãos se sobrepõem no "X" o MediaPipe às vezes
  perde uma delas ou lê os dedos errado. Por isso mãos juntas (pulsos a até
  1,2 tamanho de mão) também contam como início do sinal.

## Integração

```js
// Evento enviado para o index.js (Pessoa 6)
window.dispatchEvent(new CustomEvent('comando-libras', {
  detail: { acao: 'PULAR', confianca: 1, sinal: 'PULAR', origem: 'reconhecimento-sinais' }
}));
```

| Sinal reconhecido | `acao` enviada |
|---|---|
| PULAR | `PULAR` |
| ABAIXAR / soltar | `ABAIXAR` (a cada frame) / `NEUTRO` |
| COMEÇAR | `INICIAR` |
| RECOMEÇAR | `REINICIAR` |
| PAUSAR | `PAUSAR` (alterna pausa/continuar) |
| ACABAR | `ACABAR` |

## Ajustes e testes

Com o jogo aberto, os parâmetros podem ser ajustados pelo console do navegador:

```js
ReconhecimentoSinais.config.tempoSegurarMs = 600;    // segurar mais tempo
ReconhecimentoSinais.config.pularSubidaMin = 0.4;    // pulo mais sensível
ReconhecimentoSinais.config.abaixarDescidaMin = 0.8; // abaixar mais sensível
ReconhecimentoSinais.config.log = false;             // desliga os logs
```

Um painel na parte de baixo da janela da câmera mostra o sinal que está
sendo lido e o progresso (%) dos sinais que precisam ser segurados.

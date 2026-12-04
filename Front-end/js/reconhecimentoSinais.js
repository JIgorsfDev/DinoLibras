/*
 * Pessoa 5 — Reconhecimento dos sinais e comandos
 *
 * Entrada : evento "maos-detectadas" (disparado por handDetection.js — Pessoa 4)
 *           detail = [{ mao, confianca, landmarks: [{ id, x, y, z }, ...21] }]
 * Saída   : evento "comando-libras" (consumido por index.js — Pessoa 6)
 *           detail = { acao, confianca, sinal, origem }
 *
 * O MediaPipe só entrega a posição de 21 pontos de cada mão. Aqui cada sinal
 * é descrito por regras geométricas (quais dedos estão estendidos, para onde
 * a mão aponta, se as mãos se tocam) e, nos sinais com movimento, por uma
 * janela de tempo que observa o deslocamento das mãos.
 *
 * Sinais (conforme os vídeos de referência — detalhes em docs/sinais-libras.md):
 *   PULAR     — mão em "V" invertido (indicador e médio = pernas) que salta para cima,
 *               normalmente sobre a palma da outra mão
 *   ABAIXAR   — duas mãos abertas, palmas para baixo, que descem (da cabeça ao peito);
 *               o dino fica abaixado enquanto as mãos ficarem embaixo
 *   COMEÇAR   — mão aberta com o polegar para cima apoiada sobre a palma da outra mão
 *   PAUSAR    — mão fechada sobre a outra mão fechada
 *   RECOMEÇAR — polegar para baixo seguido do sinal de COMEÇAR
 *   ACABAR    — duas mãos abertas, palmas para baixo, cruzadas, que se separam para os lados
 */
(function (global) {
    'use strict';

    // ==================================================
    // 1. CONFIGURAÇÃO (pode ser ajustada pelo console:
    //    ReconhecimentoSinais.config.tempoSegurarMs = 600)
    // ==================================================

    const config = {
        // Classificação dos dedos pela soma das flexões das 3 articulações (graus)
        flexaoMaxEstendido: 60,   // abaixo disso o dedo está estendido
        flexaoMinDobrado: 140,    // acima disso o dedo está dobrado (fechado)

        // Sinais estáticos (COMEÇAR, PAUSAR) precisam ser mantidos por este tempo
        tempoSegurarMs: 400,
        toleranciaEstaticoMs: 250,     // falhas curtas da detecção não zeram a contagem

        // Distância máxima (em tamanhos de mão) para considerar que as mãos se tocam
        distanciaToque: 0.7,

        // PULAR
        pularExigeMovimento: true,     // false = basta fazer o "V para baixo"
        pularJanelaMs: 400,
        pularSubidaMin: 0.6,           // subida mínima da mão, em tamanhos de mão
        pularSegurarSemMovimentoMs: 150,

        // ABAIXAR
        abaixarJanelaMs: 900,
        abaixarDescidaMin: 1.0,        // descida mínima das duas mãos, em tamanhos de mão
        abaixarSubidaCancela: 1.0,     // se as mãos subirem isso, o dino levanta
        abaixarToleranciaMs: 250,      // tolera falhas curtas da detecção

        // RECOMEÇAR: tempo máximo entre o polegar para baixo e o COMEÇAR
        recomecarJanelaMs: 5000,

        // ACABAR
        acabarJanelaMs: 1500,
        acabarAfastamentoMin: 1.5,     // aumento da distância entre os pulsos, em tamanhos de mão
        acabarDistanciaInicialMax: 1.2, // pulsos a esta distância (ou menos) contam como "mãos juntas"

        // Tempo mínimo entre dois disparos do mesmo comando
        cooldownMs: {
            PULAR: 350,
            COMECAR: 1500,                 // vale também para RECOMEÇAR
            PAUSAR: 1200,
            ACABAR: 1500
        },

        mostrarPainel: true,
        log: true
    };

    // Comando reconhecido -> ação esperada pelo index.js (Pessoa 6)
    const ACAO_DO_COMANDO = {
        PULAR: 'PULAR',
        ABAIXAR: 'ABAIXAR',
        NEUTRO: 'NEUTRO',
        COMECAR: 'INICIAR',
        RECOMECAR: 'REINICIAR',
        PAUSAR: 'PAUSAR',
        ACABAR: 'ACABAR'
    };

    const ROTULO = {
        PULAR: 'Pular',
        ABAIXAR: 'Abaixar',
        COMECAR: 'Começar',
        RECOMECAR: 'Recomeçar',
        PAUSAR: 'Pausar',
        ACABAR: 'Acabar',
        V_BAIXO: 'Pular (salte a mão para cima)',
        DUAS_ABERTAS: 'Abaixar (desça as mãos)',
        CRUZADAS: 'Acabar (agora separe as mãos)',
        POLEGAR_BAIXO: 'Recomeçar (agora faça COMEÇAR)'
    };

    // ==================================================
    // 2. GEOMETRIA DA MÃO
    // ==================================================

    // Índices dos landmarks do MediaPipe
    const PULSO = 0;
    const DEDOS = {
        indicador: [5, 6, 7, 8],
        medio: [9, 10, 11, 12],
        anelar: [13, 14, 15, 16],
        minimo: [17, 18, 19, 20]
    };
    const BASES_DOS_DEDOS = [5, 9, 13, 17];

    const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
    const soma = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
    const norma = (v) => Math.hypot(v.x, v.y, v.z);
    const dist = (a, b) => norma(sub(a, b));
    const dist2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    // Ângulo (graus) entre dois vetores
    function anguloEntre(u, v) {
        const nu = norma(u), nv = norma(v);
        if (nu === 0 || nv === 0) return 0;
        const cos = (u.x * v.x + u.y * v.y + u.z * v.z) / (nu * nv);
        return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
    }

    // Flexão na articulação b do segmento a-b-c (0° = reto)
    const flexao = (a, b, c) => anguloEntre(sub(b, a), sub(c, b));

    // Converte x para a mesma escala de y (a imagem não é quadrada)
    function corrigirProporcao(landmarks, proporcao) {
        return landmarks.map((p) => ({
            x: p.x * proporcao,
            y: p.y,
            z: (p.z || 0) * proporcao
        }));
    }

    // Direção predominante de um vetor na imagem (y cresce para baixo)
    function direcao(v) {
        if (Math.abs(v.y) >= Math.abs(v.x)) return v.y < 0 ? 'cima' : 'baixo';
        return 'horizontal';
    }

    function estadoDoDedo(p, indices) {
        const [mcp, pip, dip, ponta] = indices.map((i) => p[i]);
        const flexaoTotal =
            flexao(p[PULSO], mcp, pip) + flexao(mcp, pip, dip) + flexao(pip, dip, ponta);

        let estado = 'curvo';
        if (flexaoTotal < config.flexaoMaxEstendido) estado = 'estendido';
        else if (flexaoTotal > config.flexaoMinDobrado) estado = 'dobrado';

        return { estado, flexaoTotal };
    }

    // Extrai as características de uma mão usadas pelas regras
    function analisarMao(landmarksBrutos, proporcao) {
        const p = corrigirProporcao(landmarksBrutos, proporcao);
        const tamanho = dist(p[PULSO], p[9]) || 1e-6;

        const dedos = {};
        for (const nome in DEDOS) dedos[nome] = estadoDoDedo(p, DEDOS[nome]);

        const estendidos = Object.values(dedos).filter((d) => d.estado === 'estendido').length;

        // Polegar: direção da base (2) até a ponta (4), em tamanhos de mão
        const vPolegar = sub(p[4], p[2]);
        const polegar = {
            dx: vPolegar.x / tamanho,
            dy: vPolegar.y / tamanho,
            afastado: dist(p[4], p[5]) / tamanho > 0.5
        };

        const centro = {
            x: (p[0].x + p[5].x + p[9].x + p[13].x + p[17].x) / 5,
            y: (p[0].y + p[5].y + p[9].y + p[13].y + p[17].y) / 5
        };

        return {
            p,
            tamanho,
            dedos,
            estendidos,
            polegar,
            centro,
            direcaoMao: direcao(sub(p[9], p[PULSO])),
            direcaoDedos: direcao(soma(sub(p[8], p[5]), sub(p[12], p[9]))),
            pulso: p[PULSO]
        };
    }

    // ==================================================
    // 3. FORMAS DE MÃO (configurações) USADAS NOS SINAIS
    // ==================================================

    const est = (m, dedo) => m.dedos[dedo].estado === 'estendido';
    const naoEst = (m, dedo) => m.dedos[dedo].estado !== 'estendido';

    const contar = (m, estado) => Object.values(m.dedos).filter((d) => d.estado === estado).length;

    // Mão aberta (palma para cima ou para baixo), dedos esticados
    const ehAberta = (m) => m.estendidos >= 3;

    // Mão espalmada: dedos esticados ou levemente curvados (como no ABAIXAR)
    const ehEspalmada = (m) => contar(m, 'dobrado') <= 1 && m.direcaoDedos !== 'baixo';

    // Mão fechada (punho)
    const ehFechada = (m) => m.estendidos === 0 && contar(m, 'dobrado') >= 3;

    // Polegar apontando para cima (mão de cima do COMEÇAR)
    const polegarParaCima = (m) => m.polegar.dy <= -0.5 && -m.polegar.dy > Math.abs(m.polegar.dx);

    // Mão que faz as "pernas" do PULAR vista pela câmera: dedos para baixo
    // ou encolhidos (a câmera vê a mão de frente e encurta os dedos)
    const ehMaoPernas = (m) => !ehFechada(m) && (m.direcaoDedos === 'baixo' || m.estendidos <= 1);

    // "V" invertido: indicador e médio estendidos apontando para baixo (as pernas)
    function ehVParaBaixo(m) {
        return est(m, 'indicador') && est(m, 'medio') &&
            naoEst(m, 'anelar') && naoEst(m, 'minimo') &&
            m.direcaoDedos === 'baixo';
    }

    // Polegar para baixo com os outros dedos fechados (início do RECOMEÇAR)
    function ehPolegarParaBaixo(m) {
        if (m.estendidos > 0) return false;
        const { dx, dy } = m.polegar;
        if (dy < 0.4 || dy < Math.abs(dx) * 0.8) return false;
        // a ponta do polegar fica abaixo da base de todos os dedos
        const pontaY = m.p[4].y;
        return BASES_DOS_DEDOS.every((i) => pontaY > m.p[i].y + 0.1 * m.tamanho);
    }

    // Menor distância entre quaisquer pontos das duas mãos (em tamanhos de mão)
    function distanciaEntreMaos(a, b) {
        let menor = Infinity;
        for (const pa of a.p) {
            for (const pb of b.p) {
                const d = dist2D(pa, pb);
                if (d < menor) menor = d;
            }
        }
        return menor / ((a.tamanho + b.tamanho) / 2);
    }

    // Mãos cruzadas ("X"): a ordem horizontal dos pulsos é oposta à das pontas dos dedos
    function estaoCruzadas(a, b) {
        const tamanho = (a.tamanho + b.tamanho) / 2;
        const ordemPulsos = a.pulso.x - b.pulso.x;
        const ordemPontas = a.p[12].x - b.p[12].x;
        return ordemPulsos * ordemPontas < 0 && Math.abs(ordemPontas) / tamanho > 0.5;
    }

    /*
     * Classifica UM frame. Retorna { pose, maos, medidas }.
     * pose: PAUSAR | COMECAR | PULAR_APOIO | V_BAIXO | CRUZADAS | DUAS_ABERTAS | POLEGAR_BAIXO | null
     */
    function classificarFrame(maosDetectadas, proporcao = 4 / 3) {
        const maos = (maosDetectadas || [])
            .filter((m) => m && Array.isArray(m.landmarks) && m.landmarks.length === 21)
            .map((m) => analisarMao(m.landmarks, proporcao));

        const vazio = { pose: null, maos, medidas: {} };
        if (maos.length === 0) return vazio;

        if (maos.length >= 2) {
            const [a, b] = maos;
            const tamanho = (a.tamanho + b.tamanho) / 2;
            const tocam = distanciaEntreMaos(a, b) < config.distanciaToque;

            // PAUSAR: mão fechada em cima da outra mão fechada
            if (ehFechada(a) && ehFechada(b) && tocam &&
                Math.abs(a.centro.y - b.centro.y) > 0.3 * tamanho) {
                return { pose: 'PAUSAR', maos, medidas: {} };
            }

            for (const [cima, apoio] of [[a, b], [b, a]]) {
                if (!ehAberta(apoio) || cima.centro.y >= apoio.centro.y) continue;
                const acima = (apoio.centro.y - cima.centro.y) / apoio.tamanho;
                const deLado = Math.abs(apoio.centro.x - cima.centro.x) / apoio.tamanho;

                // COMEÇAR: polegar para cima apoiado sobre a palma da outra mão
                if (polegarParaCima(cima) && tocam && acima > 0.2) {
                    return { pose: 'COMECAR', maos, medidas: {} };
                }

                // PULAR: "pernas" sobre a palma da mão de apoio
                if (ehMaoPernas(cima) && acima > 0.3 && deLado < 2.5) {
                    return {
                        pose: 'PULAR_APOIO',
                        maos,
                        medidas: { y: cima.centro.y - apoio.centro.y, tamanho: apoio.tamanho }
                    };
                }
            }
        }

        // PULAR sem a mão de apoio: "V" invertido
        for (const m of maos) {
            if (ehVParaBaixo(m)) {
                return { pose: 'V_BAIXO', maos, medidas: { y: m.centro.y, tamanho: m.tamanho } };
            }
        }

        if (maos.length >= 2) {
            const [a, b] = maos;
            const tamanho = (a.tamanho + b.tamanho) / 2;
            const medidas = {
                distanciaPulsos: dist2D(a.pulso, b.pulso) / tamanho,
                yMedio: (a.centro.y + b.centro.y) / 2,
                // No ABAIXAR as palmas ficam para baixo, com os dedos na horizontal
                dedosHorizontais: a.direcaoDedos === 'horizontal' && b.direcaoDedos === 'horizontal',
                tamanho
            };
            if (ehEspalmada(a) && ehEspalmada(b)) {
                // Início do ACABAR: mãos cruzadas ou juntas. Quando as mãos se
                // sobrepõem o MediaPipe nem sempre enxerga o "X"; mãos juntas
                // (pulsos próximos) também valem como início.
                if (estaoCruzadas(a, b) || medidas.distanciaPulsos <= config.acabarDistanciaInicialMax) {
                    return { pose: 'CRUZADAS', maos, medidas };
                }
                // ABAIXAR (e fim do ACABAR): mãos espalmadas lado a lado
                return { pose: 'DUAS_ABERTAS', maos, medidas };
            }
        }

        // Início do RECOMEÇAR: polegar para baixo (a outra mão pode estar à vista)
        for (const m of maos) {
            if (ehPolegarParaBaixo(m)) return { pose: 'POLEGAR_BAIXO', maos, medidas: {} };
        }

        return vazio;
    }

    // ==================================================
    // 4. RECONHECEDOR TEMPORAL (estabilidade, movimento e cooldown)
    // ==================================================

    function criarReconhecedor(emitir) {
        let poseAtual = null;
        let poseDesde = 0;
        let poseJaDisparou = false;
        const ultimoDisparo = {};

        let historicoPular = [];
        let historicoAbaixar = [];
        let abaixado = false;
        let abaixadoYMax = 0;
        let abaixadoVistoEm = 0;
        let cruzadasEm = -Infinity;
        let cruzadasDistancia = 0;
        let polegarBaixoEm = -Infinity;
        let estatico = { pose: null, desde: 0, vistoEm: -Infinity, disparou: false };

        // COMEÇAR e RECOMEÇAR compartilham o mesmo cooldown
        const grupoCooldown = (comando) => (comando === 'RECOMECAR' ? 'COMECAR' : comando);

        function disparar(comando, agora) {
            const grupo = grupoCooldown(comando);
            const cooldown = config.cooldownMs[grupo] || 0;
            if (agora - (ultimoDisparo[grupo] ?? -Infinity) < cooldown) return false;
            ultimoDisparo[grupo] = agora;
            emitir(comando);
            return true;
        }

        const podar = (historico, agora, janela) =>
            historico.filter((h) => agora - h.t <= janela);

        function processar(maosDetectadas, agora, proporcao) {
            const leitura = classificarFrame(maosDetectadas, proporcao);
            const { pose, medidas } = leitura;

            if (pose !== poseAtual) {
                poseAtual = pose;
                poseDesde = agora;
                poseJaDisparou = false;
            }
            const tempoNaPose = agora - poseDesde;

            // --- PULAR: "pernas" (com ou sem apoio) + salto da mão para cima ---
            historicoPular = podar(historicoPular, agora, config.pularJanelaMs)
                .filter((h) => h.pose === pose);  // não mistura alturas relativas e absolutas
            if (pose === 'PULAR_APOIO' || pose === 'V_BAIXO') {
                historicoPular.push({ t: agora, y: medidas.y, pose });
                if (config.pularExigeMovimento) {
                    const maisBaixo = Math.max(...historicoPular.map((h) => h.y));
                    if ((maisBaixo - medidas.y) / medidas.tamanho >= config.pularSubidaMin) {
                        if (disparar('PULAR', agora)) historicoPular = [];
                    }
                } else if (!poseJaDisparou && tempoNaPose >= config.pularSegurarSemMovimentoMs) {
                    poseJaDisparou = disparar('PULAR', agora);
                }
            }

            // --- ACABAR: mãos cruzadas que se separam ---
            if (pose === 'CRUZADAS') {
                // guarda a menor distância enquanto as mãos continuam juntas
                cruzadasDistancia = agora - cruzadasEm <= 300
                    ? Math.min(cruzadasDistancia, medidas.distanciaPulsos)
                    : medidas.distanciaPulsos;
                cruzadasEm = agora;
            } else if (pose === 'DUAS_ABERTAS' && agora - cruzadasEm <= config.acabarJanelaMs &&
                medidas.distanciaPulsos - cruzadasDistancia >= config.acabarAfastamentoMin) {
                if (disparar('ACABAR', agora)) {
                    cruzadasEm = -Infinity;
                    historicoAbaixar = [];
                }
            }

            // --- ABAIXAR: duas mãos abertas que descem; mantém enquanto ficarem embaixo ---
            historicoAbaixar = podar(historicoAbaixar, agora, config.abaixarJanelaMs);
            if (pose === 'DUAS_ABERTAS') {
                const recemCruzadas = agora - cruzadasEm <= config.acabarJanelaMs;
                if (medidas.dedosHorizontais) historicoAbaixar.push({ t: agora, y: medidas.yMedio });

                if (abaixado) {
                    abaixadoVistoEm = agora;
                    abaixadoYMax = Math.max(abaixadoYMax, medidas.yMedio);
                    if ((abaixadoYMax - medidas.yMedio) / medidas.tamanho >= config.abaixarSubidaCancela) {
                        abaixado = false;
                        historicoAbaixar = [];
                        emitir('NEUTRO');
                    } else {
                        emitir('ABAIXAR');
                    }
                } else if (!recemCruzadas && medidas.dedosHorizontais && historicoAbaixar.length) {
                    const maisAlto = Math.min(...historicoAbaixar.map((h) => h.y));
                    if ((medidas.yMedio - maisAlto) / medidas.tamanho >= config.abaixarDescidaMin) {
                        abaixado = true;
                        abaixadoVistoEm = agora;
                        abaixadoYMax = medidas.yMedio;
                        emitir('ABAIXAR');
                    }
                }
            } else if (abaixado && agora - abaixadoVistoEm > config.abaixarToleranciaMs) {
                abaixado = false;
                historicoAbaixar = [];
                emitir('NEUTRO');
            }

            // --- RECOMEÇAR (parte 1): memoriza o polegar para baixo ---
            if (pose === 'POLEGAR_BAIXO') polegarBaixoEm = agora;

            // --- Sinais estáticos: COMEÇAR / RECOMEÇAR e PAUSAR ---
            // Falhas curtas da detecção (até toleranciaEstaticoMs) não zeram a contagem.
            let progresso = null;
            const ehEstatico = pose === 'COMECAR' || pose === 'PAUSAR';
            if (ehEstatico) {
                if (pose !== estatico.pose || agora - estatico.vistoEm > config.toleranciaEstaticoMs) {
                    estatico = { pose, desde: agora, vistoEm: agora, disparou: false };
                }
                estatico.vistoEm = agora;
                const segurando = agora - estatico.desde;
                progresso = Math.min(1, segurando / config.tempoSegurarMs);

                if (!estatico.disparou && segurando >= config.tempoSegurarMs) {
                    // Dispara uma vez por gesto: é preciso desfazer a pose para repetir
                    estatico.disparou = true;
                    if (pose === 'COMECAR' && agora - polegarBaixoEm <= config.recomecarJanelaMs) {
                        disparar('RECOMECAR', agora);
                        polegarBaixoEm = -Infinity;
                    } else {
                        disparar(pose, agora);
                    }
                }
            }

            let rotulo = pose;
            if (pose === 'COMECAR' && agora - polegarBaixoEm <= config.recomecarJanelaMs) {
                rotulo = 'RECOMECAR';
            }
            if (pose === 'PULAR_APOIO') rotulo = 'V_BAIXO';
            // Mantém o aviso "agora faça COMEÇAR" enquanto a janela do RECOMEÇAR estiver aberta
            if (pose === null && agora - polegarBaixoEm <= config.recomecarJanelaMs) {
                rotulo = 'POLEGAR_BAIXO';
            }
            if (pose === 'DUAS_ABERTAS' && abaixado) rotulo = 'ABAIXAR';

            const disparou = ehEstatico ? estatico.disparou : poseJaDisparou;
            return { pose, rotulo, progresso, disparou, leitura };
        }

        function reiniciar() {
            poseAtual = null;
            poseJaDisparou = false;
            historicoPular = [];
            historicoAbaixar = [];
            abaixado = false;
            cruzadasEm = -Infinity;
            polegarBaixoEm = -Infinity;
            estatico = { pose: null, desde: 0, vistoEm: -Infinity, disparou: false };
        }

        return { processar, reiniciar };
    }

    // ==================================================
    // 5. INTEGRAÇÃO COM O NAVEGADOR
    // ==================================================

    const api = {
        config,
        ACAO_DO_COMANDO,
        analisarMao,
        classificarFrame,
        criarReconhecedor
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }

    if (typeof window === 'undefined') return;

    let painel = null;
    let painelTimer = null;

    function criarPainel() {
        const container = document.getElementById('camera-container');
        if (!container || painel) return;

        painel = document.createElement('div');
        painel.id = 'painel-sinal';
        Object.assign(painel.style, {
            position: 'absolute',
            left: '0',
            right: '0',
            bottom: '0',
            padding: '4px 8px',
            background: 'rgba(0, 0, 0, 0.6)',
            color: '#fff',
            font: '13px sans-serif',
            pointerEvents: 'none',
            zIndex: '1'
        });
        painel.textContent = 'Sinal: —';
        container.appendChild(painel);
    }

    function atualizarPainel(resultado) {
        if (!config.mostrarPainel) return;
        if (!painel) criarPainel();
        if (!painel || painelTimer) return;

        let texto = 'Sinal: —';
        if (resultado.rotulo) {
            texto = 'Sinal: ' + (ROTULO[resultado.rotulo] || resultado.rotulo);
            if (resultado.progresso !== null && !resultado.disparou) {
                texto += ' ' + Math.round(resultado.progresso * 100) + '%';
            }
        }
        painel.textContent = texto;
    }

    function destacarNoPainel(comando) {
        if (!config.mostrarPainel || !painel || comando === 'ABAIXAR' || comando === 'NEUTRO') return;
        painel.textContent = '✔ ' + (ROTULO[comando] || comando);
        painel.style.background = 'rgba(46, 204, 113, 0.85)';
        clearTimeout(painelTimer);
        painelTimer = setTimeout(() => {
            painelTimer = null;
            painel.style.background = 'rgba(0, 0, 0, 0.6)';
        }, 700);
    }

    let ultimoLogAbaixar = false;

    function emitirComando(comando) {
        const acao = ACAO_DO_COMANDO[comando];
        if (!acao) return;

        if (config.log && !(comando === 'ABAIXAR' && ultimoLogAbaixar)) {
            console.log('[Libras] comando reconhecido:', comando);
        }
        ultimoLogAbaixar = comando === 'ABAIXAR';
        destacarNoPainel(comando);

        window.dispatchEvent(new CustomEvent('comando-libras', {
            detail: { acao, confianca: 1, sinal: comando, origem: 'reconhecimento-sinais' }
        }));
    }

    const reconhecedor = criarReconhecedor(emitirComando);
    const video = document.getElementById('camera');

    window.addEventListener('maos-detectadas', (evento) => {
        const proporcao = video && video.videoWidth && video.videoHeight
            ? video.videoWidth / video.videoHeight
            : 4 / 3;
        const resultado = reconhecedor.processar(evento.detail, performance.now(), proporcao);
        atualizarPainel(resultado);
    });

    api.reconhecedor = reconhecedor;
    global.ReconhecimentoSinais = api;
})(typeof window !== 'undefined' ? window : globalThis);


(function (global) {
    'use strict';

    const config = {
        flexaoMaxEstendido: 60,
        flexaoMinDobrado: 140,

        tempoSegurarMs: 400,
        toleranciaEstaticoMs: 250,

        distanciaToque: 0.7,

        pularExigeMovimento: true,
        pularJanelaMs: 400,
        pularSubidaMin: 0.6,
        pularSegurarSemMovimentoMs: 150,

        abaixarJanelaMs: 900,
        abaixarDescidaMin: 1.0,
        abaixarSubidaCancela: 1.0,
        abaixarToleranciaMs: 250,

        recomecarJanelaMs: 5000,

        acabarJanelaMs: 1500,
        acabarAfastamentoMin: 1.5,
        acabarDistanciaInicialMax: 1.2,

        cooldownMs: {
            PULAR: 350,
            COMECAR: 1500,
            PAUSAR: 1200,
            ACABAR: 1500
        },

        mostrarPainel: true,
        log: true
    };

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

    const PULSO = 0;

    const DEDOS = {
        indicador: [5, 6, 7, 8],
        medio: [9, 10, 11, 12],
        anelar: [13, 14, 15, 16],
        minimo: [17, 18, 19, 20]
    };

    const BASES_DOS_DEDOS = [5, 9, 13, 17];

    const sub = (a, b) => ({
        x: a.x - b.x,
        y: a.y - b.y,
        z: a.z - b.z
    });

    const soma = (a, b) => ({
        x: a.x + b.x,
        y: a.y + b.y,
        z: a.z + b.z
    });

    const norma = (v) => Math.hypot(v.x, v.y, v.z);
    const dist = (a, b) => norma(sub(a, b));
    const dist2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    function anguloEntre(u, v) {
        const nu = norma(u);
        const nv = norma(v);

        if (nu === 0 || nv === 0) return 0;

        const cos = (u.x * v.x + u.y * v.y + u.z * v.z) / (nu * nv);

        return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
    }

    const flexao = (a, b, c) =>
        anguloEntre(sub(b, a), sub(c, b));

    function corrigirProporcao(landmarks, proporcao) {
        return landmarks.map((p) => ({
            x: p.x * proporcao,
            y: p.y,
            z: (p.z || 0) * proporcao
        }));
    }

    function direcao(v) {
        if (Math.abs(v.y) >= Math.abs(v.x)) {
            return v.y < 0 ? 'cima' : 'baixo';
        }

        return 'horizontal';
    }

    function estadoDoDedo(p, indices) {
        const [mcp, pip, dip, ponta] = indices.map((i) => p[i]);

        const flexaoTotal =
            flexao(p[PULSO], mcp, pip) +
            flexao(mcp, pip, dip) +
            flexao(pip, dip, ponta);

        let estado = 'curvo';

        if (flexaoTotal < config.flexaoMaxEstendido) {
            estado = 'estendido';
        } else if (flexaoTotal > config.flexaoMinDobrado) {
            estado = 'dobrado';
        }

        return { estado, flexaoTotal };
    }

    function analisarMao(landmarksBrutos, proporcao) {
        const p = corrigirProporcao(landmarksBrutos, proporcao);
        const tamanho = dist(p[PULSO], p[9]) || 1e-6;

        const dedos = {};

        for (const nome in DEDOS) {
            dedos[nome] = estadoDoDedo(p, DEDOS[nome]);
        }

        const estendidos = Object.values(dedos)
            .filter((d) => d.estado === 'estendido').length;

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
            direcaoDedos: direcao(
                soma(sub(p[8], p[5]), sub(p[12], p[9]))
            ),
            pulso: p[PULSO]
        };
    }

    const est = (m, dedo) =>
        m.dedos[dedo].estado === 'estendido';

    const naoEst = (m, dedo) =>
        m.dedos[dedo].estado !== 'estendido';

    const contar = (m, estado) =>
        Object.values(m.dedos).filter((d) => d.estado === estado).length;

    const ehAberta = (m) => m.estendidos >= 3;

    const ehEspalmada = (m) =>
        contar(m, 'dobrado') <= 1 && m.direcaoDedos !== 'baixo';

    const ehFechada = (m) =>
        m.estendidos === 0 && contar(m, 'dobrado') >= 3;

    const polegarParaCima = (m) =>
        m.polegar.dy <= -0.5 &&
        -m.polegar.dy > Math.abs(m.polegar.dx);

    const ehMaoPernas = (m) =>
        !ehFechada(m) &&
        (m.direcaoDedos === 'baixo' || m.estendidos <= 1);

    function ehVParaBaixo(m) {
        return est(m, 'indicador') &&
            est(m, 'medio') &&
            naoEst(m, 'anelar') &&
            naoEst(m, 'minimo') &&
            m.direcaoDedos === 'baixo';
    }

    function ehPolegarParaBaixo(m) {
        if (m.estendidos > 0) return false;

        const { dx, dy } = m.polegar;

        if (dy < 0.4 || dy < Math.abs(dx) * 0.8) {
            return false;
        }

        const pontaY = m.p[4].y;

        return BASES_DOS_DEDOS.every(
            (i) => pontaY > m.p[i].y + 0.1 * m.tamanho
        );
    }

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

    function estaoCruzadas(a, b) {
        const tamanho = (a.tamanho + b.tamanho) / 2;
        const ordemPulsos = a.pulso.x - b.pulso.x;
        const ordemPontas = a.p[12].x - b.p[12].x;

        return ordemPulsos * ordemPontas < 0 &&
            Math.abs(ordemPontas) / tamanho > 0.5;
    }

    function classificarFrame(maosDetectadas, proporcao = 4 / 3) {
        const maos = (maosDetectadas || [])
            .filter((m) =>
                m &&
                Array.isArray(m.landmarks) &&
                m.landmarks.length === 21
            )
            .map((m) => analisarMao(m.landmarks, proporcao));

        const vazio = {
            pose: null,
            maos,
            medidas: {}
        };

        if (maos.length === 0) return vazio;

        if (maos.length >= 2) {
            const [a, b] = maos;
            const tamanho = (a.tamanho + b.tamanho) / 2;
            const tocam = distanciaEntreMaos(a, b) < config.distanciaToque;

            if (
                ehFechada(a) &&
                ehFechada(b) &&
                tocam &&
                Math.abs(a.centro.y - b.centro.y) > 0.3 * tamanho
            ) {
                return { pose: 'PAUSAR', maos, medidas: {} };
            }

            for (const [cima, apoio] of [[a, b], [b, a]]) {
                if (!ehAberta(apoio) || cima.centro.y >= apoio.centro.y) {
                    continue;
                }

                const acima = (apoio.centro.y - cima.centro.y) / apoio.tamanho;
                const deLado = Math.abs(apoio.centro.x - cima.centro.x) / apoio.tamanho;

                if (polegarParaCima(cima) && tocam && acima > 0.2) {
                    return { pose: 'COMECAR', maos, medidas: {} };
                }

                if (ehMaoPernas(cima) && acima > 0.3 && deLado < 2.5) {
                    return {
                        pose: 'PULAR_APOIO',
                        maos,
                        medidas: {
                            y: cima.centro.y - apoio.centro.y,
                            tamanho: apoio.tamanho
                        }
                    };
                }
            }
        }

        for (const m of maos) {
            if (ehVParaBaixo(m)) {
                return {
                    pose: 'V_BAIXO',
                    maos,
                    medidas: {
                        y: m.centro.y,
                        tamanho: m.tamanho
                    }
                };
            }
        }

        if (maos.length >= 2) {
            const [a, b] = maos;
            const tamanho = (a.tamanho + b.tamanho) / 2;

            const medidas = {
                distanciaPulsos: dist2D(a.pulso, b.pulso) / tamanho,
                yMedio: (a.centro.y + b.centro.y) / 2,
                dedosHorizontais:
                    a.direcaoDedos === 'horizontal' &&
                    b.direcaoDedos === 'horizontal',
                tamanho
            };

            if (ehEspalmada(a) && ehEspalmada(b)) {
                if (
                    estaoCruzadas(a, b) ||
                    medidas.distanciaPulsos <= config.acabarDistanciaInicialMax
                ) {
                    return { pose: 'CRUZADAS', maos, medidas };
                }

                return { pose: 'DUAS_ABERTAS', maos, medidas };
            }
        }

        for (const m of maos) {
            if (ehPolegarParaBaixo(m)) {
                return { pose: 'POLEGAR_BAIXO', maos, medidas: {} };
            }
        }

        return vazio;
    }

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

        let estatico = {
            pose: null,
            desde: 0,
            vistoEm: -Infinity,
            disparou: false
        };

        const grupoCooldown = (comando) =>
            comando === 'RECOMECAR' ? 'COMECAR' : comando;

        function disparar(comando, agora) {
            const grupo = grupoCooldown(comando);
            const cooldown = config.cooldownMs[grupo] || 0;

            if (agora - (ultimoDisparo[grupo] ?? -Infinity) < cooldown) {
                return false;
            }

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

            historicoPular = podar(
                historicoPular,
                agora,
                config.pularJanelaMs
            ).filter((h) => h.pose === pose);

            if (pose === 'PULAR_APOIO' || pose === 'V_BAIXO') {
                historicoPular.push({
                    t: agora,
                    y: medidas.y,
                    pose
                });

                if (config.pularExigeMovimento) {
                    const maisBaixo = Math.max(
                        ...historicoPular.map((h) => h.y)
                    );

                    if (
                        (maisBaixo - medidas.y) / medidas.tamanho >=
                        config.pularSubidaMin
                    ) {
                        if (disparar('PULAR', agora)) {
                            historicoPular = [];
                        }
                    }
                } else if (
                    !poseJaDisparou &&
                    tempoNaPose >= config.pularSegurarSemMovimentoMs
                ) {
                    poseJaDisparou = disparar('PULAR', agora);
                }
            }

            if (pose === 'CRUZADAS') {
                cruzadasDistancia = agora - cruzadasEm <= 300
                    ? Math.min(cruzadasDistancia, medidas.distanciaPulsos)
                    : medidas.distanciaPulsos;

                cruzadasEm = agora;
            } else if (
                pose === 'DUAS_ABERTAS' &&
                agora - cruzadasEm <= config.acabarJanelaMs &&
                medidas.distanciaPulsos - cruzadasDistancia >=
                config.acabarAfastamentoMin
            ) {
                if (disparar('ACABAR', agora)) {
                    cruzadasEm = -Infinity;
                    historicoAbaixar = [];
                }
            }

            historicoAbaixar = podar(
                historicoAbaixar,
                agora,
                config.abaixarJanelaMs
            );

            if (pose === 'DUAS_ABERTAS') {
                const recemCruzadas =
                    agora - cruzadasEm <= config.acabarJanelaMs;

                if (medidas.dedosHorizontais) {
                    historicoAbaixar.push({
                        t: agora,
                        y: medidas.yMedio
                    });
                }

                if (abaixado) {
                    abaixadoVistoEm = agora;
                    abaixadoYMax = Math.max(
                        abaixadoYMax,
                        medidas.yMedio
                    );

                    if (
                        (abaixadoYMax - medidas.yMedio) / medidas.tamanho >=
                        config.abaixarSubidaCancela
                    ) {
                        abaixado = false;
                        historicoAbaixar = [];
                        emitir('NEUTRO');
                    } else {
                        emitir('ABAIXAR');
                    }
                } else if (
                    !recemCruzadas &&
                    medidas.dedosHorizontais &&
                    historicoAbaixar.length
                ) {
                    const maisAlto = Math.min(
                        ...historicoAbaixar.map((h) => h.y)
                    );

                    if (
                        (medidas.yMedio - maisAlto) / medidas.tamanho >=
                        config.abaixarDescidaMin
                    ) {
                        abaixado = true;
                        abaixadoVistoEm = agora;
                        abaixadoYMax = medidas.yMedio;
                        emitir('ABAIXAR');
                    }
                }
            } else if (
                abaixado &&
                agora - abaixadoVistoEm > config.abaixarToleranciaMs
            ) {
                abaixado = false;
                historicoAbaixar = [];
                emitir('NEUTRO');
            }

            if (pose === 'POLEGAR_BAIXO') {
                polegarBaixoEm = agora;
            }

            let progresso = null;

            const ehEstatico =
                pose === 'COMECAR' || pose === 'PAUSAR';

            if (ehEstatico) {
                if (
                    pose !== estatico.pose ||
                    agora - estatico.vistoEm > config.toleranciaEstaticoMs
                ) {
                    estatico = {
                        pose,
                        desde: agora,
                        vistoEm: agora,
                        disparou: false
                    };
                }

                estatico.vistoEm = agora;

                const segurando = agora - estatico.desde;

                progresso = Math.min(
                    1,
                    segurando / config.tempoSegurarMs
                );

                if (
                    !estatico.disparou &&
                    segurando >= config.tempoSegurarMs
                ) {
                    estatico.disparou = true;

                    if (
                        pose === 'COMECAR' &&
                        agora - polegarBaixoEm <= config.recomecarJanelaMs
                    ) {
                        disparar('RECOMECAR', agora);
                        polegarBaixoEm = -Infinity;
                    } else {
                        disparar(pose, agora);
                    }
                }
            }

            let rotulo = pose;

            if (
                pose === 'COMECAR' &&
                agora - polegarBaixoEm <= config.recomecarJanelaMs
            ) {
                rotulo = 'RECOMECAR';
            }

            if (pose === 'PULAR_APOIO') {
                rotulo = 'V_BAIXO';
            }

            if (
                pose === null &&
                agora - polegarBaixoEm <= config.recomecarJanelaMs
            ) {
                rotulo = 'POLEGAR_BAIXO';
            }

            if (pose === 'DUAS_ABERTAS' && abaixado) {
                rotulo = 'ABAIXAR';
            }

            const disparou = ehEstatico
                ? estatico.disparou
                : poseJaDisparou;

            return {
                pose,
                rotulo,
                progresso,
                disparou,
                leitura
            };
        }

        function reiniciar() {
            poseAtual = null;
            poseJaDisparou = false;
            historicoPular = [];
            historicoAbaixar = [];
            abaixado = false;
            cruzadasEm = -Infinity;
            polegarBaixoEm = -Infinity;

            estatico = {
                pose: null,
                desde: 0,
                vistoEm: -Infinity,
                disparou: false
            };
        }

        return { processar, reiniciar };
    }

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
            top: 'auto',
            left: '0',
            right: '0',
            bottom: '0',
            maxWidth: 'none',
            padding: '4px 8px',
            border: 'none',
            borderRadius: '0',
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
            texto = 'Sinal: ' +
                (ROTULO[resultado.rotulo] || resultado.rotulo);

            if (
                resultado.progresso !== null &&
                !resultado.disparou
            ) {
                texto += ' ' +
                    Math.round(resultado.progresso * 100) + '%';
            }
        }

        painel.textContent = texto;
    }

    function destacarNoPainel(comando) {
        if (
            !config.mostrarPainel ||
            !painel ||
            comando === 'ABAIXAR' ||
            comando === 'NEUTRO'
        ) {
            return;
        }

        painel.textContent = '✔ ' +
            (ROTULO[comando] || comando);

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

        if (
            config.log &&
            !(comando === 'ABAIXAR' && ultimoLogAbaixar)
        ) {
            console.log('[Libras] comando reconhecido:', comando);
        }

        ultimoLogAbaixar = comando === 'ABAIXAR';

        destacarNoPainel(comando);

        window.dispatchEvent(
            new CustomEvent('comando-libras', {
                detail: {
                    acao,
                    confianca: 1,
                    sinal: comando,
                    origem: 'reconhecimento-sinais'
                }
            })
        );
    }

    const reconhecedor = criarReconhecedor(emitirComando);
    const videoReconhecimento = document.getElementById('camera');

    window.addEventListener('maos-detectadas', (evento) => {
        const proporcao =
            videoReconhecimento &&
            videoReconhecimento.videoWidth &&
            videoReconhecimento.videoHeight
                ? videoReconhecimento.videoWidth /
                    videoReconhecimento.videoHeight
                : 4 / 3;

        const resultado = reconhecedor.processar(
            evento.detail,
            performance.now(),
            proporcao
        );

        atualizarPainel(resultado);
    });

    api.reconhecedor = reconhecedor;
    global.ReconhecimentoSinais = api;

})(typeof window !== 'undefined' ? window : globalThis);

if (typeof document !== 'undefined') {
    const video = document.getElementById("camera");
    const canvas = document.getElementById("hand-canvas");
    const ctx = canvas ? canvas.getContext("2d") : null;

    const CONEXOES = [
        [0, 1], [1, 2], [2, 3], [3, 4],
        [0, 5], [5, 6], [6, 7], [7, 8],
        [5, 9], [9, 10], [10, 11], [11, 12],
        [9, 13], [13, 14], [14, 15], [15, 16],
        [13, 17], [17, 18], [18, 19], [19, 20],
        [0, 17]
    ];

    let detector = null;
    let inicializando = false;
    let ultimoVideoTime = -1;
    let ultimoTimestamp = -1;

    function atualizarStatusPainelDetector(texto) {
        const painelSinal = document.getElementById("painel-sinal");
        if (painelSinal) {
            painelSinal.textContent = texto;
        }
    }

    async function criarHandLandmarker(HandLandmarker, vision, delegate) {
        return HandLandmarker.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath:
                    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
                delegate
            },
            runningMode: "VIDEO",
            numHands: 2,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5
        });
    }

    async function inicializarDetector() {
        if (detector || inicializando) return;

        inicializando = true;
        atualizarStatusPainelDetector("Sinal: carregando IA...");

        try {
            const {
                FilesetResolver,
                HandLandmarker
            } = await import(
                "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs"
            );

            const vision = await FilesetResolver.forVisionTasks(
                "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm"
            );

            try {
                detector = await criarHandLandmarker(HandLandmarker, vision, "GPU");
            } catch (erroGpu) {
                console.warn("Falha ao inicializar MediaPipe com GPU, tentando CPU:", erroGpu);
                detector = await criarHandLandmarker(HandLandmarker, vision, "CPU");
            }

            console.log("MediaPipe Hand Landmarker inicializado!");
            atualizarStatusPainelDetector("Sinal: —");
        } catch (error) {
            console.error("Erro ao inicializar o detector:", error);
            atualizarStatusPainelDetector("Erro ao carregar reconhecimento");
        } finally {
            inicializando = false;
        }
    }

    function ajustarCanvas() {
        if (
            canvas.width !== video.videoWidth ||
            canvas.height !== video.videoHeight
        ) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
        }
    }

    function desenharMaos(landmarks) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        for (const mao of landmarks) {
            ctx.strokeStyle = "#00FF88";
            ctx.lineWidth = 4;

            for (const [inicio, fim] of CONEXOES) {
                const p1 = mao[inicio];
                const p2 = mao[fim];

                ctx.beginPath();
                ctx.moveTo(
                    p1.x * canvas.width,
                    p1.y * canvas.height
                );
                ctx.lineTo(
                    p2.x * canvas.width,
                    p2.y * canvas.height
                );
                ctx.stroke();
            }

            for (const ponto of mao) {
                ctx.beginPath();

                ctx.arc(
                    ponto.x * canvas.width,
                    ponto.y * canvas.height,
                    5,
                    0,
                    2 * Math.PI
                );

                ctx.fillStyle = "#FF3333";
                ctx.fill();
            }
        }
    }

    function disponibilizarDados(resultado) {
        const maosDetectadas = (resultado.landmarks || []).map(
            (landmarks, indice) => {
                const classificacao =
                    resultado.handednesses?.[indice]?.[0] ??
                    resultado.handedness?.[indice]?.[0];

                return {
                    mao: classificacao?.categoryName ?? "desconhecida",
                    confianca: classificacao?.score ?? 0,

                    landmarks: landmarks.map((ponto, id) => ({
                        id,
                        x: ponto.x,
                        y: ponto.y,
                        z: ponto.z
                    }))
                };
            }
        );

        window.dispatchEvent(
            new CustomEvent("maos-detectadas", {
                detail: maosDetectadas
            })
        );
    }

    function detectarFrame() {
        requestAnimationFrame(detectarFrame);

        if (!detector || !video || !canvas || !ctx) return;

        if (
            video.readyState < 2 ||
            video.videoWidth === 0 ||
            video.videoHeight === 0 ||
            video.paused
        ) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            return;
        }

        if (video.currentTime === ultimoVideoTime) return;

        ultimoVideoTime = video.currentTime;

        ajustarCanvas();

        const agora = Math.max(performance.now(), ultimoTimestamp + 1);
        ultimoTimestamp = agora;

        try {
            const resultado = detector.detectForVideo(video, agora);
            desenharMaos(resultado.landmarks || []);
            disponibilizarDados(resultado);
        } catch (error) {
            console.error("Erro na detecção de mãos:", error);
        }
    }

    async function iniciarDeteccao() {
        await inicializarDetector();

        if (detector) {
            detectarFrame();
        }
    }

    iniciarDeteccao();
}

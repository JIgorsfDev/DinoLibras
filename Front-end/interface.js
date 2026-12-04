
const ESTADOS = {
    INICIO: 'INICIO',
    JOGANDO: 'JOGANDO',
    PAUSADO: 'PAUSADO',
    GAME_OVER: 'GAME_OVER'
};

let estadoAtual = ESTADOS.INICIO;
let cenaFluxo = null;

class FluxoScene extends Phaser.Scene {
    constructor() {
        super({ key: 'FluxoScene' });
    }

    create() {
        cenaFluxo = this;

        this.textoSinal = this.add.text(15, 15, 'Sinal: nenhum', {
            fontSize: '16px',
            fill: '#2c3e50'
        });

        this.overlayFundo = this.add.rectangle(400, 150, 800, 300, 0x000000, 0.55);
        this.overlayTitulo = this.add.text(400, 120, '', {
            fontSize: '34px',
            fontStyle: 'bold',
            fill: '#ffffff'
        }).setOrigin(0.5);

        this.overlaySubtitulo = this.add.text(400, 170, '', {
            fontSize: '18px',
            fill: '#ecf0f1',
            align: 'center'
        }).setOrigin(0.5);

        this.input.keyboard.on('keyup-SPACE', () => {
            if (estadoAtual === ESTADOS.INICIO) {
                iniciarJogo();
            } else if (estadoAtual === ESTADOS.GAME_OVER) {
                reiniciarJogo();
            }
        });

        this.input.keyboard.on('keydown-P', alternarPausa);
        this.input.keyboard.on('keydown-ESC', alternarPausa);
        this.input.keyboard.on('keydown-R', () => {
            if (estadoAtual === ESTADOS.GAME_OVER || estadoAtual === ESTADOS.PAUSADO) {
                reiniciarJogo();
            }
        });

        mudarEstado(ESTADOS.INICIO);
    }

    update() {
        if (estadoAtual === ESTADOS.JOGANDO && typeof perdeu !== 'undefined' && perdeu) {
            mudarEstado(ESTADOS.GAME_OVER);
        }
    }

    mostrarOverlay(titulo, subtitulo) {
        this.overlayFundo.setVisible(true);
        this.overlayTitulo.setText(titulo).setVisible(true);
        this.overlaySubtitulo.setText(subtitulo).setVisible(true);
    }

    esconderOverlay() {
        this.overlayFundo.setVisible(false);
        this.overlayTitulo.setVisible(false);
        this.overlaySubtitulo.setVisible(false);
    }

    atualizarTextoSinal(nomeSinal) {
        if (this.textoSinal) {
            this.textoSinal.setText('Sinal: ' + nomeSinal);
        }
    }
}

if (typeof game !== 'undefined') {
    game.scene.add('FluxoScene', FluxoScene, true);
}

function mudarEstado(novoEstado, veioDeReinicio = false) {
    estadoAtual = novoEstado;
    if (!cenaFluxo) return;

    switch (novoEstado) {
        case ESTADOS.INICIO:
            cenaFluxo.scene.pause('default');
            if (typeof pontos !== 'undefined') pontos = 0;
            if (typeof textoPontos !== 'undefined' && textoPontos) {
                textoPontos.setText('Pontos: 0');
            }
            cenaFluxo.mostrarOverlay(
                'DINOLIBRAS',
                'Pressione ESPAÇO ou faça o sinal de COMEÇAR'
            );
            break;

        case ESTADOS.JOGANDO:
            cenaFluxo.esconderOverlay();
            if (!veioDeReinicio) {
                cenaFluxo.scene.resume('default');
            }
            break;

        case ESTADOS.PAUSADO:
            clearTimeout(timerLevantar);
            if (typeof abaixar === 'function') abaixar(false);
            cenaFluxo.scene.pause('default');
            cenaFluxo.mostrarOverlay(
                'JOGO PAUSADO',
                'Pressione P ou faça o sinal de PAUSAR / COMEÇAR para voltar\nPressione R ou faça o sinal de RECOMEÇAR para reiniciar'
            );
            break;

        case ESTADOS.GAME_OVER:
            clearTimeout(timerLevantar);
            if (typeof abaixar === 'function') abaixar(false);
            cenaFluxo.scene.pause('default');
            const pontuacaoFinal = typeof pontos !== 'undefined' ? Math.floor(pontos) : 0;
            cenaFluxo.mostrarOverlay(
                'GAME OVER',
                `Pontuação: ${pontuacaoFinal}\nPressione ESPAÇO, R ou faça o sinal de RECOMEÇAR`
            );
            break;
    }

    window.dispatchEvent(new CustomEvent('estado-jogo-alterado', {
        detail: { estado: estadoAtual }
    }));
}

function iniciarJogo() {
    if (estadoAtual === ESTADOS.INICIO || estadoAtual === ESTADOS.PAUSADO) {
        mudarEstado(ESTADOS.JOGANDO);
    } else if (estadoAtual === ESTADOS.GAME_OVER) {
        reiniciarJogo();
    }
}

function pausarJogo() {
    if (estadoAtual === ESTADOS.JOGANDO) {
        mudarEstado(ESTADOS.PAUSADO);
    }
}

function retomarJogo() {
    if (estadoAtual === ESTADOS.PAUSADO) {
        mudarEstado(ESTADOS.JOGANDO);
    }
}

function alternarPausa() {
    if (estadoAtual === ESTADOS.JOGANDO) {
        pausarJogo();
    } else if (estadoAtual === ESTADOS.PAUSADO) {
        retomarJogo();
    }
}

function reiniciarJogo() {
    if (!cenaFluxo) return;

    clearTimeout(timerLevantar);
    cenaFluxo.atualizarTextoSinal('nenhum');
    window.ReconhecimentoSinais?.reconhecedor?.reiniciar?.();

    pontos = 0;
    velocidade = 350;
    perdeu = false;
    abaixadoCamera = false;
    estaAbaixado = false;

    const cenaJogo = cenaFluxo.scene.get('default');

    cenaJogo.events.once('create', () => {
        cenaJogo.physics.resume();
    });

    cenaJogo.scene.restart();
    cenaFluxo.scene.bringToTop('FluxoScene');

    mudarEstado(ESTADOS.JOGANDO, true);
}

const COOLDOWN_MS = {
    PULAR: 300,
    PAUSAR: 1000,
    CONTINUAR: 1000,
    INICIAR: 1000,
    REINICIAR: 1000,
    ACABAR: 1000
};

const TIMEOUT_ABAIXAR_MS = 400;
const ultimoDisparo = {};
let timerLevantar = null;

const MAPA_COMANDOS = {
    'PULAR': 'PULAR',
    'JUMP': 'PULAR',
    'CIMA': 'PULAR',

    'ABAIXAR': 'ABAIXAR',
    'AGACHAR': 'ABAIXAR',
    'BAIXO': 'ABAIXAR',

    'LEVANTAR': 'NEUTRO',
    'NEUTRO': 'NEUTRO',
    'NENHUM': 'NEUTRO',

    'INICIAR': 'INICIAR',
    'START': 'INICIAR',
    'JOGAR': 'INICIAR',
    'COMECAR': 'INICIAR',
    'COMEÇAR': 'INICIAR',

    'PAUSAR': 'PAUSAR',
    'PAUSE': 'PAUSAR',
    'PARAR': 'PAUSAR',

    'CONTINUAR': 'CONTINUAR',
    'RETOMAR': 'CONTINUAR',

    'REINICIAR': 'REINICIAR',
    'RESTART': 'REINICIAR',
    'RECOMECAR': 'REINICIAR',
    'RECOMEÇAR': 'REINICIAR',

    'ACABAR': 'ACABAR',
    'ENCERRAR': 'ACABAR',
    'TERMINAR': 'ACABAR'
};

function podeExecutar(comando) {
    const cooldown = COOLDOWN_MS[comando] || 0;
    if (cooldown === 0) return true;

    const agora = Date.now();
    const ultimo = ultimoDisparo[comando] || 0;

    if (agora - ultimo < cooldown) return false;

    ultimoDisparo[comando] = agora;
    return true;
}

function processarComandoLibras(acaoBruta, confianca = 1) {
    if (!acaoBruta || confianca < 0.6) return;

    const chave = String(acaoBruta).trim().toUpperCase();
    const comando = MAPA_COMANDOS[chave];
    if (!comando) return;

    if (cenaFluxo) {
        cenaFluxo.atualizarTextoSinal(comando);
    }

    if (comando === 'ABAIXAR') {
        if (estadoAtual === ESTADOS.JOGANDO && typeof abaixar === 'function') {
            abaixar(true);
            clearTimeout(timerLevantar);
            timerLevantar = setTimeout(() => abaixar(false), TIMEOUT_ABAIXAR_MS);
        }
        return;
    }

    if (comando === 'NEUTRO') {
        clearTimeout(timerLevantar);
        if (typeof abaixar === 'function') abaixar(false);
        return;
    }

    if (!podeExecutar(comando)) return;

    switch (comando) {
        case 'PULAR':
            if (estadoAtual === ESTADOS.INICIO) {
                iniciarJogo();
            } else if (estadoAtual === ESTADOS.JOGANDO) {
                clearTimeout(timerLevantar);
                const estavaAbaixado = typeof estaAbaixado !== 'undefined' && estaAbaixado;
                if (typeof abaixar === 'function') abaixar(false);

                if (typeof pular === 'function') {
                    if (estavaAbaixado) {
                        const cenaJogo = cenaFluxo?.scene.get('default');
                        if (cenaJogo) {
                            cenaJogo.events.once('postupdate', () => {
                                if (estadoAtual === ESTADOS.JOGANDO) pular();
                            });
                        } else {
                            requestAnimationFrame(() => {
                                if (estadoAtual === ESTADOS.JOGANDO) pular();
                            });
                        }
                    } else {
                        pular();
                    }
                }
            }
            break;

        case 'INICIAR':
            if (estadoAtual === ESTADOS.INICIO || estadoAtual === ESTADOS.PAUSADO) {
                iniciarJogo();
            }
            break;

        case 'PAUSAR':
            alternarPausa();
            break;

        case 'CONTINUAR':
            retomarJogo();
            break;

        case 'REINICIAR':
            if (estadoAtual === ESTADOS.GAME_OVER || estadoAtual === ESTADOS.PAUSADO) {
                reiniciarJogo();
            } else if (estadoAtual === ESTADOS.INICIO) {
                iniciarJogo();
            }
            break;

        case 'ACABAR':
            if (estadoAtual === ESTADOS.JOGANDO || estadoAtual === ESTADOS.PAUSADO) {
                perdeu = true;
                mudarEstado(ESTADOS.GAME_OVER);
            }
            break;
    }
}

window.addEventListener('comando-libras', (evento) => {
    const detalhe = evento.detail;

    if (typeof detalhe === 'string') {
        processarComandoLibras(detalhe);
    } else if (detalhe && detalhe.acao) {
        processarComandoLibras(detalhe.acao, detalhe.confianca ?? 1);
    }
});

window.addEventListener('maos-detectadas', (evento) => {
    const maos = evento.detail;
    if ((!maos || maos.length === 0) && typeof abaixar === 'function') {
        clearTimeout(timerLevantar);
        abaixar(false);
    }
});

window.JogoLibras = {
    ESTADOS,
    getEstado: () => estadoAtual,
    iniciar: iniciarJogo,
    pausar: pausarJogo,
    retomar: retomarJogo,
    alternarPausa,
    reiniciar: reiniciarJogo
};

window.enviarComandoLibras = processarComandoLibras;

const menu = document.getElementById("menu");
const tutorial = document.getElementById("tutorial");
const jogo = document.getElementById("jogo");

const numeroComando = document.getElementById("numero-comando");
const nomeComando = document.getElementById("nome-comando");
const descricaoComando = document.getElementById("descricao-comando");

const botaoAnterior = document.getElementById("botao-anterior");
const botaoProximo = document.getElementById("botao-proximo");
const pontosTutorial = document.querySelectorAll(".ponto");

const comandos = [
    {
        nome: "COMEÇAR",
        descricao: "Faça o sinal de COMEÇAR para iniciar sua aventura e colocar nosso calanguinho para correr!"
    },
    {
        nome: "PULAR",
        descricao: "Faça o sinal de PULAR para que o calanguinho salte e consiga desviar dos obstáculos pelo caminho!"
    },
    {
        nome: "ABAIXAR",
        descricao: "Faça o sinal de ABAIXAR para que o calanguinho se abaixe e consiga escapar dos obstáculos!"
    },
    {
        nome: "PAUSAR",
        descricao: "Faça o sinal de PAUSAR para interromper temporariamente a partida."
    },
    {
        nome: "RECOMEÇAR",
        descricao: "Faça o sinal de RECOMEÇAR para iniciar uma nova partida."
    },
    {
        nome: "ACABAR",
        descricao: "Faça o sinal de ACABAR para encerrar a partida."
    }
];

let etapaAtual = 0;

function mostrarTelaJogo() {
    menu.classList.add("escondido");
    tutorial.classList.add("escondido");
    jogo.classList.remove("escondido");
}

function iniciarInterface() {
    mostrarTelaJogo();
    window.JogoLibras.iniciar();
}

function abrirTutorial() {
    menu.classList.add("escondido");
    tutorial.classList.remove("escondido");

    atualizarTutorial();
}

function voltarMenu() {
    tutorial.classList.add("escondido");
    menu.classList.remove("escondido");
}

function atualizarTutorial() {
    const comando = comandos[etapaAtual];

    numeroComando.textContent = `${String(etapaAtual + 1).padStart(2, "0")} / 06`;
    nomeComando.textContent = comando.nome;
    descricaoComando.textContent = comando.descricao;

    botaoAnterior.hidden = etapaAtual === 0;

    if (etapaAtual === comandos.length - 1) {
        botaoProximo.textContent = "AVANÇAR PARA O JOGO →";
    } else {
        botaoProximo.textContent = "PRÓXIMO →";
    }

    pontosTutorial.forEach((ponto, indice) => {
        ponto.classList.toggle("ativo", indice === etapaAtual);
    });
}

function proximoTutorial() {
    if (etapaAtual < comandos.length - 1) {
        etapaAtual++;
        atualizarTutorial();
    } else {
        iniciarInterface();
    }
}

function anteriorTutorial() {
    if (etapaAtual > 0) {
        etapaAtual--;
        atualizarTutorial();
    }
}

function irParaEtapa(indice) {
    etapaAtual = indice;
    atualizarTutorial();
}

window.addEventListener('estado-jogo-alterado', (evento) => {
    const estado = evento.detail?.estado;

    if (
        estado === ESTADOS.JOGANDO ||
        estado === ESTADOS.PAUSADO ||
        estado === ESTADOS.GAME_OVER
    ) {
        mostrarTelaJogo();
    }
});

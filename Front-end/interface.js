
const ESTADOS = {
    INICIO: 'INICIO',
    JOGANDO: 'JOGANDO',
    PAUSADO: 'PAUSADO',
    GAME_OVER: 'GAME_OVER'
};

const CHAVE_CENA_FLUXO = 'FluxoScene';
const CHAVE_CENA_JOGO = 'GameScene';

const COOLDOWN_MS = {
    PULAR: 300,
    PAUSAR: 1000,
    CONTINUAR: 1000,
    INICIAR: 1000,
    REINICIAR: 1000,
    ACABAR: 1000
};

const MAPA_COMANDOS = {
    PULAR: 'PULAR',
    JUMP: 'PULAR',
    CIMA: 'PULAR',

    ABAIXAR: 'ABAIXAR',
    AGACHAR: 'ABAIXAR',
    BAIXO: 'ABAIXAR',

    LEVANTAR: 'NEUTRO',
    NEUTRO: 'NEUTRO',
    NENHUM: 'NEUTRO',

    INICIAR: 'INICIAR',
    START: 'INICIAR',
    JOGAR: 'INICIAR',
    COMECAR: 'INICIAR',

    PAUSAR: 'PAUSAR',
    PAUSE: 'PAUSAR',
    PARAR: 'PAUSAR',

    CONTINUAR: 'CONTINUAR',
    RETOMAR: 'CONTINUAR',

    REINICIAR: 'REINICIAR',
    RESTART: 'REINICIAR',
    RECOMECAR: 'REINICIAR',

    ACABAR: 'ACABAR',
    ENCERRAR: 'ACABAR',
    TERMINAR: 'ACABAR'
};

let estadoAtual = ESTADOS.INICIO;
let cenaFluxo = null;
let ultimoDisparo = {};
let modalObrigatorio = false;
let partidaAutorizada = false;

const menu = document.getElementById('menu');
const tutorial = document.getElementById('tutorial');
const jogo = document.getElementById('jogo');

const modalCamera = document.getElementById('modal-camera');
const statusCamera = document.getElementById('status-camera');
const mensagemCamera = document.getElementById('mensagem-camera');
const botaoContinuarCamera = document.getElementById('botao-continuar-camera');
const botaoDesligarCamera = document.getElementById('botao-desligar-camera');

const numeroComando = document.getElementById('numero-comando');
const nomeComando = document.getElementById('nome-comando');
const descricaoComando = document.getElementById('descricao-comando');

const botaoAnterior = document.getElementById('botao-anterior');
const botaoProximo = document.getElementById('botao-proximo');

const pontosTutorial = document.querySelectorAll('.ponto');

function obterCenaJogo() {
    if (!window.game) return null;

    try {
        return window.game.scene.getScene(CHAVE_CENA_JOGO);
    } catch (erro) {
        return null;
    }
}

function controlarCenaJogo(acao) {
    const cenaJogo = obterCenaJogo();

    if (!cenaJogo) return false;

    try {
        if (acao === 'pausar') {
            if (cenaJogo.sys.isActive()) {
                cenaJogo.scene.pause();
            } else if (!cenaJogo.sys.isPaused()) {
                cenaJogo.events.once(Phaser.Scenes.Events.CREATE, () => {
                    setTimeout(() => {
                        if (
                            (estadoAtual === ESTADOS.INICIO || estadoAtual === ESTADOS.PAUSADO) &&
                            cenaJogo.sys.isActive()
                        ) {
                            cenaJogo.scene.pause();
                        }
                    }, 0);
                });
            }
        } else if (acao === 'retomar') {
            if (cenaJogo.sys.isPaused()) {
                cenaJogo.scene.resume();
            }
        } else if (acao === 'reiniciar') {
            cenaJogo.scene.restart();
        }

        return true;
    } catch (erro) {
        console.error('Erro ao controlar a cena do jogo:', erro);
        return false;
    }
}

class FluxoScene extends Phaser.Scene {
    constructor() {
        super({ key: CHAVE_CENA_FLUXO });
    }

    create() {
        cenaFluxo = this;

        const largura = this.scale.width;
        const altura = this.scale.height;

        this.textoSinal = this.add.text(15, 15, 'Sinal: nenhum', {
            fontSize: '16px',
            fill: '#2c3e50'
        });

        this.overlayFundo = this.add.rectangle(
            largura / 2,
            altura / 2,
            Math.min(largura - 40, 800),
            Math.min(altura - 40, 300),
            0x000000,
            0.65
        );

        this.overlayTitulo = this.add.text(
            largura / 2,
            altura / 2 - 30,
            '',
            {
                fontSize: '34px',
                fontStyle: 'bold',
                fill: '#ffffff',
                align: 'center'
            }
        ).setOrigin(0.5);

        this.overlaySubtitulo = this.add.text(
            largura / 2,
            altura / 2 + 30,
            '',
            {
                fontSize: '18px',
                fill: '#ecf0f1',
                align: 'center',
                wordWrap: {
                    width: largura - 80
                }
            }
        ).setOrigin(0.5);

        this.input.keyboard.on('keyup-SPACE', () => {
            if (estadoAtual === ESTADOS.INICIO) {
                iniciarJogo();
            }
        });

        this.input.keyboard.on('keydown-P', alternarPausa);
        this.input.keyboard.on('keydown-ESC', alternarPausa);

        this.input.keyboard.on('keydown-R', () => {
            if (
                estadoAtual === ESTADOS.GAME_OVER ||
                estadoAtual === ESTADOS.PAUSADO
            ) {
                reiniciarJogo();
            }
        });

        controlarCenaJogo('pausar');
        mudarEstado(ESTADOS.INICIO);
    }

    update() {
        if (
            estadoAtual === ESTADOS.JOGANDO &&
            window.perdeu
        ) {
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

function registrarCenaFluxo() {
    if (!window.game || !window.game.scene) {
        console.error(
            'A instância do Phaser não foi encontrada. Verifique o carregamento de game.js.'
        );
        return;
    }

    try {
        const cenaExistente = window.game.scene.getScene(CHAVE_CENA_FLUXO);

        if (cenaExistente) {
            return;
        }
    } catch (erro) {
        // A cena ainda não foi registrada.
    }

    try {
        window.game.scene.add(CHAVE_CENA_FLUXO, FluxoScene, true);
    } catch (erro) {
        console.error('Erro ao registrar a cena de fluxo:', erro);
    }
}

registrarCenaFluxo();

function mudarEstado(novoEstado, veioDeReinicio = false) {
    estadoAtual = novoEstado;

    if (cenaFluxo) {
        switch (novoEstado) {
            case ESTADOS.INICIO:
                controlarCenaJogo('pausar');
                window.pontos = 0;

                cenaFluxo.mostrarOverlay(
                    'DINOLIBRAS',
                    'Faça o sinal de COMEÇAR para iniciar'
                );
                break;

            case ESTADOS.JOGANDO:
                cenaFluxo.esconderOverlay();

                if (!veioDeReinicio) {
                    controlarCenaJogo('retomar');
                }
                break;

            case ESTADOS.PAUSADO:
                window.abaixar(false);
                controlarCenaJogo('pausar');

                cenaFluxo.mostrarOverlay(
                    'JOGO PAUSADO',
                    'Pressione P ou faça o sinal de PAUSAR / CONTINUAR para voltar\nPressione R ou faça o sinal de RECOMEÇAR para reiniciar'
                );
                break;

            case ESTADOS.GAME_OVER:
                window.abaixar(false);
                controlarCenaJogo('pausar');

                const pontuacaoFinal = Math.floor(window.pontos);

                cenaFluxo.mostrarOverlay(
                    'GAME OVER',
                    `Pontuação: ${pontuacaoFinal}\nPressione R ou faça o sinal de RECOMEÇAR`
                );
                break;
        }
    }

    window.dispatchEvent(new CustomEvent('estado-jogo-alterado', {
        detail: {
            estado: estadoAtual
        }
    }));
}

function mostrarTelaJogo() {
    menu?.classList.add('escondido');
    tutorial?.classList.add('escondido');
    jogo?.classList.remove('escondido');
}

function atualizarStatusCamera(ligada, mensagem = '') {
    if (statusCamera) {
        statusCamera.textContent = ligada
            ? 'Câmera ligada'
            : 'Câmera desligada';

        statusCamera.classList.toggle('camera-ativa', ligada);
        statusCamera.classList.toggle('camera-inativa', !ligada);
    }

    if (mensagemCamera) {
        mensagemCamera.textContent = mensagem || (
            ligada
                ? 'Câmera funcionando. Você já pode continuar.'
                : 'Ligue a câmera para continuar.'
        );
    }

    if (botaoContinuarCamera) {
        botaoContinuarCamera.disabled = !ligada;
    }

    if (botaoDesligarCamera) {
        botaoDesligarCamera.disabled = !ligada;
    }
}

function abrirModalNovaPartida() {
    mostrarTelaJogo();

    modalObrigatorio = true;
    partidaAutorizada = false;

    modalCamera?.classList.remove('escondido');

    const ligada = window.cameraEstaLigada?.() === true;

    atualizarStatusCamera(ligada);
}

function abrirOpcoesCamera() {
    if (modalCamera && !modalCamera.classList.contains('escondido')) {
        return;
    }

    modalObrigatorio = false;

    if (estadoAtual === ESTADOS.JOGANDO) {
        controlarCenaJogo('pausar');
    }

    modalCamera?.classList.remove('escondido');

    const ligada = window.cameraEstaLigada?.() === true;

    atualizarStatusCamera(ligada);
}

function fecharOpcoesCamera() {
    if (modalObrigatorio) {
        if (window.cameraEstaLigada?.()) {
            continuarComCamera();
        } else {
            atualizarStatusCamera(
                false,
                'É necessário ligar a câmera para iniciar a partida.'
            );
        }

        return;
    }

    modalCamera?.classList.add('escondido');

    if (estadoAtual === ESTADOS.JOGANDO) {
        controlarCenaJogo('retomar');
    }
}

async function iniciarCameraPeloModal() {
    atualizarStatusCamera(
        false,
        'Solicitando acesso à câmera...'
    );

    try {
        const sucesso = await window.iniciarCamera?.();

        if (!sucesso) {
            atualizarStatusCamera(
                false,
                mensagemCamera?.textContent || 'Não foi possível ligar a câmera.'
            );
        }
    } catch (erro) {
        console.error('Erro ao iniciar a câmera:', erro);

        atualizarStatusCamera(
            false,
            'Não foi possível acessar a câmera.'
        );
    }
}

function continuarComCamera() {
    if (!window.cameraEstaLigada?.()) {
        atualizarStatusCamera(
            false,
            'É necessário ligar a câmera para iniciar a partida.'
        );

        return;
    }

    partidaAutorizada = true;

    modalCamera?.classList.add('escondido');

    atualizarStatusCamera(true);

    if (estadoAtual === ESTADOS.INICIO && cenaFluxo) {
        cenaFluxo.mostrarOverlay(
            'DINOLIBRAS',
            'Faça o sinal de COMEÇAR ou pressione ESPAÇO'
        );
    } else if (estadoAtual === ESTADOS.JOGANDO) {
        controlarCenaJogo('retomar');
    } else if (estadoAtual === ESTADOS.PAUSADO) {
        retomarJogo();
    }
}

function iniciarJogo() {
    if (!cenaFluxo || !obterCenaJogo()) return false;

    if (
        estadoAtual === ESTADOS.INICIO &&
        partidaAutorizada &&
        modalCamera?.classList.contains('escondido') &&
        window.cameraEstaLigada?.()
    ) {
        mudarEstado(ESTADOS.JOGANDO);
        return true;
    }

    if (estadoAtual === ESTADOS.PAUSADO) {
        retomarJogo();
        return true;
    }

    return false;
}

function pausarJogo() {
    if (estadoAtual === ESTADOS.JOGANDO) {
        mudarEstado(ESTADOS.PAUSADO);
        return true;
    }

    return false;
}

function retomarJogo() {
    if (
        estadoAtual === ESTADOS.PAUSADO &&
        window.cameraEstaLigada?.()
    ) {
        mudarEstado(ESTADOS.JOGANDO);
        return true;
    }

    return false;
}

function alternarPausa() {
    if (estadoAtual === ESTADOS.JOGANDO) {
        pausarJogo();
    } else if (estadoAtual === ESTADOS.PAUSADO) {
        retomarJogo();
    }
}

function reiniciarJogo() {
    if (
        !cenaFluxo ||
        !obterCenaJogo() ||
        (
            estadoAtual !== ESTADOS.GAME_OVER &&
            estadoAtual !== ESTADOS.PAUSADO
        )
    ) {
        return false;
    }

    window.ReconhecimentoSinais?.reconhecedor?.reiniciar?.();

    window.pontos = 0;
    window.velocidade = 350;
    window.perdeu = false;
    window.abaixadoCamera = false;
    window.estaAbaixado = false;

    if (!controlarCenaJogo('reiniciar')) {
        return false;
    }

    controlarCenaJogo('pausar');

    const cameraLigada = window.cameraEstaLigada?.() === true;

    cenaFluxo.atualizarTextoSinal('nenhum');

    if (cameraLigada) {
        partidaAutorizada = true;
        modalObrigatorio = false;
        modalCamera?.classList.add('escondido');

        mudarEstado(ESTADOS.INICIO, true);
        cenaFluxo.mostrarOverlay(
            'DINOLIBRAS',
            'Faça o sinal de COMEÇAR ou pressione ESPAÇO'
        );
    } else {
        partidaAutorizada = false;

        mudarEstado(ESTADOS.INICIO, true);

        abrirModalNovaPartida();
    }

    return true;
}

function podeExecutar(comando) {
    const cooldown = COOLDOWN_MS[comando] || 0;

    if (cooldown === 0) return true;

    const agora = Date.now();
    const ultimo = ultimoDisparo[comando] || 0;

    if (agora - ultimo < cooldown) return false;

    ultimoDisparo[comando] = agora;

    return true;
}

function normalizarComando(acaoBruta) {
    return String(acaoBruta)
        .trim()
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function comandoPermitido(comando) {
    switch (comando) {
        case 'PULAR':
        case 'ABAIXAR':
        case 'NEUTRO':
            return estadoAtual === ESTADOS.JOGANDO;

        case 'INICIAR':
            return estadoAtual === ESTADOS.INICIO &&
                partidaAutorizada &&
                modalCamera?.classList.contains('escondido') &&
                window.cameraEstaLigada?.();

        case 'PAUSAR':
            return estadoAtual === ESTADOS.JOGANDO ||
                (estadoAtual === ESTADOS.PAUSADO && window.cameraEstaLigada?.());

        case 'CONTINUAR':
            return estadoAtual === ESTADOS.PAUSADO &&
                window.cameraEstaLigada?.();

        case 'REINICIAR':
            return estadoAtual === ESTADOS.GAME_OVER ||
                estadoAtual === ESTADOS.PAUSADO;

        case 'ACABAR':
            return estadoAtual === ESTADOS.JOGANDO ||
                estadoAtual === ESTADOS.PAUSADO;

        default:
            return false;
    }
}

function processarComandoLibras(acaoBruta, confianca = 1) {
    if (!acaoBruta || Number(confianca) < 0.6) return;

    const chave = normalizarComando(acaoBruta);
    const comando = MAPA_COMANDOS[chave];

    if (!comando) return;

    if (cenaFluxo) {
        cenaFluxo.atualizarTextoSinal(comando);
    }

    if (comando === 'ABAIXAR') {
        if (estadoAtual === ESTADOS.JOGANDO) {
            window.abaixar(true);
        }

        return;
    }

    if (comando === 'NEUTRO') {
        if (estadoAtual === ESTADOS.JOGANDO) {
            window.abaixar(false);
        }

        return;
    }

    if (!comandoPermitido(comando)) return;
    if (!podeExecutar(comando)) return;

    switch (comando) {
        case 'PULAR': {
            const estavaAbaixado = window.estaAbaixado;

            window.abaixar(false);

            if (estavaAbaixado) {
                const cenaJogo = obterCenaJogo();

                if (cenaJogo) {
                    cenaJogo.events.once('postupdate', () => {
                        if (estadoAtual === ESTADOS.JOGANDO) {
                            window.pular();
                        }
                    });
                }
            } else {
                window.pular();
            }

            break;
        }

        case 'INICIAR':
            iniciarJogo();
            break;

        case 'PAUSAR':
            alternarPausa();
            break;

        case 'CONTINUAR':
            retomarJogo();
            break;

        case 'REINICIAR':
            reiniciarJogo();
            break;

        case 'ACABAR':
            window.perdeu = true;
            mudarEstado(ESTADOS.GAME_OVER);
            break;
    }
}

window.addEventListener('comando-libras', (evento) => {
    const detalhe = evento.detail;

    if (typeof detalhe === 'string') {
        processarComandoLibras(detalhe);
    } else if (detalhe && detalhe.acao) {
        processarComandoLibras(
            detalhe.acao,
            detalhe.confianca ?? 1
        );
    }
});

window.addEventListener('camera-ligada', () => {
    atualizarStatusCamera(true);
});

window.addEventListener('camera-desligada', () => {
    atualizarStatusCamera(false);

    window.abaixar(false);
    window.ReconhecimentoSinais?.reconhecedor?.reiniciar?.();

    if (estadoAtual === ESTADOS.JOGANDO) {
        pausarJogo();
    }
});

window.addEventListener('camera-erro', (evento) => {
    atualizarStatusCamera(
        false,
        evento.detail || 'Não foi possível iniciar a câmera.'
    );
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

const comandos = [
    {
        nome: 'COMEÇAR',
        descricao: 'Faça o sinal de COMEÇAR para iniciar sua aventura e colocar nosso calanguinho para correr!'
    },
    {
        nome: 'PULAR',
        descricao: 'Faça o sinal de PULAR para que o calanguinho salte e consiga desviar dos obstáculos pelo caminho!'
    },
    {
        nome: 'ABAIXAR',
        descricao: 'Faça o sinal de ABAIXAR para que o calanguinho se abaixe e consiga escapar dos obstáculos!'
    },
    {
        nome: 'PAUSAR',
        descricao: 'Faça o sinal de PAUSAR para interromper temporariamente a partida.'
    },
    {
        nome: 'RECOMEÇAR',
        descricao: 'Faça o sinal de RECOMEÇAR para iniciar uma nova partida.'
    },
    {
        nome: 'ACABAR',
        descricao: 'Faça o sinal de ACABAR para encerrar a partida.'
    }
];

let etapaAtual = 0;

function iniciarInterface() {
    abrirModalNovaPartida();
}

function abrirTutorial() {
    menu?.classList.add('escondido');
    tutorial?.classList.remove('escondido');

    atualizarTutorial();
}

function voltarMenu() {
    tutorial?.classList.add('escondido');
    menu?.classList.remove('escondido');
}

function atualizarTutorial() {
    const comando = comandos[etapaAtual];

    if (!comando) return;

    if (numeroComando) {
        numeroComando.textContent =
            `${String(etapaAtual + 1).padStart(2, '0')} / 06`;
    }

    if (nomeComando) {
        nomeComando.textContent = comando.nome;
    }

    if (descricaoComando) {
        descricaoComando.textContent = comando.descricao;
    }

    if (botaoAnterior) {
        botaoAnterior.hidden = etapaAtual === 0;
    }

    if (botaoProximo) {
        botaoProximo.textContent =
            etapaAtual === comandos.length - 1
                ? 'AVANÇAR PARA O JOGO →'
                : 'PRÓXIMO →';
    }

    pontosTutorial.forEach((ponto, indice) => {
        ponto.classList.toggle('ativo', indice === etapaAtual);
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
    if (
        !Number.isInteger(indice) ||
        indice < 0 ||
        indice >= comandos.length
    ) {
        return;
    }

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

window.iniciarInterface = iniciarInterface;
window.abrirTutorial = abrirTutorial;
window.voltarMenu = voltarMenu;
window.proximoTutorial = proximoTutorial;
window.anteriorTutorial = anteriorTutorial;
window.irParaEtapa = irParaEtapa;
window.abrirOpcoesCamera = abrirOpcoesCamera;
window.iniciarCameraPeloModal = iniciarCameraPeloModal;
window.continuarComCamera = continuarComCamera;
window.fecharOpcoesCamera = fecharOpcoesCamera;

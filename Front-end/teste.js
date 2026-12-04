
const menu = document.getElementById("menu");
const tutorial = document.getElementById("tutorial");
const jogo = document.getElementById("jogo");

const areaObstaculos = document.getElementById("obstaculos");
const calango = document.getElementById("calango");

const numeroComando = document.getElementById("numero-comando");
const nomeComando = document.getElementById("nome-comando");
const descricaoComando = document.getElementById("descricao-comando");

const botaoAnterior = document.getElementById("botao-anterior");
const botaoProximo = document.getElementById("botao-proximo");
const pontos = document.querySelectorAll(".ponto");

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
let jogoAtivo = false;
let temporizadorObstaculos = null;
let temporizadorCalango = null;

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

    pontos.forEach((ponto, indice) => {
        ponto.classList.toggle("ativo", indice === etapaAtual);
    });
}

function proximoTutorial() {
    if (etapaAtual < comandos.length - 1) {
        etapaAtual++;
        atualizarTutorial();
    } else {
        iniciarJogo();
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

function iniciarJogo() {
    menu.classList.add("escondido");
    tutorial.classList.add("escondido");
    jogo.classList.remove("escondido");

    if (jogoAtivo) {
        return;
    }

    jogoAtivo = true;

    animarCalango();
    iniciarGeracao();
}

function animarCalango() {
    let peDireito = true;

    clearInterval(temporizadorCalango);

    temporizadorCalango = setInterval(() => {
        if (!jogoAtivo) {
            clearInterval(temporizadorCalango);
            return;
        }

        calango.src = peDireito ? "assets/PE.png" : "assets/PD.png";

        peDireito = !peDireito;
    }, 150);
}

function gerarObstaculo() {
    const obstaculo = document.createElement("img");
    const sorteio = Math.random();

    if (sorteio < 0.5) {
        obstaculo.src = "assets/Cacto.png";
        obstaculo.classList.add("cacto");
    } else {
        obstaculo.src = "assets/Carcará.png";
        obstaculo.classList.add("carcara");
    }

    obstaculo.classList.add("obstaculo");

    areaObstaculos.appendChild(obstaculo);

    moverObstaculo(obstaculo);
}

function moverObstaculo(obstaculo) {
    let posicao = areaObstaculos.clientWidth;

    function animar() {
        if (!jogoAtivo) {
            return;
        }

        posicao -= 5;
        obstaculo.style.left = posicao + "px";

        if (posicao > -100) {
            requestAnimationFrame(animar);
        } else {
            obstaculo.remove();
        }
    }

    animar();
}

function iniciarGeracao() {
    function proximoObstaculo() {
        if (!jogoAtivo) {
            return;
        }

        gerarObstaculo();

        const intervalo = Math.random() * 1500 + 1000;

        temporizadorObstaculos = setTimeout(
            proximoObstaculo,
            intervalo
        );
    }

    clearTimeout(temporizadorObstaculos);

    proximoObstaculo();
}

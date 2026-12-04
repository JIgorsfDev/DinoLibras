const config = {
    type: Phaser.AUTO,
    width: 800,
    height: 300,
    backgroundColor: '#87CEEB',
    parent: 'game-container',
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 1200 }
        }
    },
    scene: {
        key: 'GameScene',
        preload: preload,
        create: create,
        update: update
    }
};

window.game = new Phaser.Game(config);

const CHAO_Y = 270;
const DINO_X = 80;
const DINO_ESCALA = 0.24;
const PADDING_INFERIOR_DINO = {
    'dino-parado': 22,
    'dino-pd': 12,
    'dino-pe': 12,
    'dino-pulo': 6,
    'dino-abaixar': 13
};

let cenario;
let dino;
let dinoSprite;
let chao;
let obstaculos;
let teclas;
let textoPontos;
let pontos = 0;
let velocidade = 350;
let perdeu = false;
let abaixadoCamera = false;
let estaAbaixado = false;

function preload() {
    this.load.image('cenario', encodeURI('assets/Cenário.png'));
    this.load.image('dino-parado', 'assets/pad.png');
    this.load.image('dino-pd', 'assets/pd.png');
    this.load.image('dino-pe', 'assets/pe.png');
    this.load.image('dino-pulo', 'assets/pulo.png');
    this.load.image('dino-abaixar', 'assets/aga.png');
    this.load.image('cacto', 'assets/Cacto.png');
    this.load.image('carcara', encodeURI('assets/Carcará.png'));
}

function sincronizarSpriteDino() {
    if (!dino || !dino.body || !dinoSprite) return;

    const pad = PADDING_INFERIOR_DINO[dinoSprite.texture.key] ?? 12;
    dinoSprite.x = dino.x;
    dinoSprite.y = dino.body.bottom + pad * DINO_ESCALA;
}

function create() {
    estaAbaixado = false;

    cenario = this.add.tileSprite(400, 150, 800, 300, 'cenario');
    const escalaCenario = 300 / 1080;
    cenario.setTileScale(escalaCenario, escalaCenario);

    chao = this.add.rectangle(400, 285, 800, 30, 0x000000, 0);
    this.physics.add.existing(chao, true);

    if (!this.anims.exists('dino-correr')) {
        this.anims.create({
            key: 'dino-correr',
            frames: [
                { key: 'dino-pd' },
                { key: 'dino-pe' }
            ],
            frameRate: 9,
            repeat: -1
        });
    }

    dino = this.add.rectangle(DINO_X, 245, 40, 50, 0x000000, 0);
    this.physics.add.existing(dino);
    this.physics.add.collider(dino, chao);

    dinoSprite = this.add.sprite(DINO_X, CHAO_Y, 'dino-parado');
    dinoSprite.setOrigin(0.5, 1);
    dinoSprite.setScale(DINO_ESCALA);
    sincronizarSpriteDino();

    obstaculos = this.physics.add.group({ allowGravity: false });
    this.physics.add.overlap(dino, obstaculos, baterNoObstaculo, null, this);

    textoPontos = this.add.text(640, 20, 'Pontos: 0', {
        fontFamily: '"Pixelify Sans", sans-serif',
        fontSize: '22px',
        fontStyle: 'bold',
        fill: '#ffffff',
        stroke: '#26372D',
        strokeThickness: 4
    });

    teclas = this.input.keyboard.createCursorKeys();

    this.time.addEvent({
        delay: 1800,
        callback: criarObstaculo,
        callbackScope: this,
        loop: true
    });
}

function update(time, delta) {
    if (perdeu) return;

    if (cenario) {
        cenario.tilePositionX += (velocidade * 0.35 * (delta / 1000)) / cenario.tileScaleX;
    }

    if ((teclas.up.isDown || teclas.space.isDown) && dino.body.touching.down) {
        pular();
    }

    const deveAbaixar = teclas.down.isDown || abaixadoCamera;

    if (deveAbaixar && !estaAbaixado) {
        estaAbaixado = true;
        dino.setSize(45, 25);
        dino.body.setSize(45, 25);
        dino.y = 257;
    } else if (!deveAbaixar && estaAbaixado) {
        estaAbaixado = false;
        dino.setSize(40, 50);
        dino.body.setSize(40, 50);
        dino.y = 245;
    }

    if (estaAbaixado) {
        dinoSprite.anims.stop();
        if (dinoSprite.texture.key !== 'dino-abaixar') {
            dinoSprite.setTexture('dino-abaixar');
        }
    } else if (!dino.body.touching.down) {
        dinoSprite.anims.stop();
        if (dinoSprite.texture.key !== 'dino-pulo') {
            dinoSprite.setTexture('dino-pulo');
        }
    } else {
        dinoSprite.anims.play('dino-correr', true);
    }

    sincronizarSpriteDino();

    obstaculos.getChildren().forEach((obs) => {
        if (obs.x < -80) {
            obs.destroy();
        }
    });

    pontos += delta * 0.01;
    textoPontos.setText('Pontos: ' + Math.floor(pontos));
}

function pular() {
    if (dino && dino.body && dino.body.touching.down && !estaAbaixado && !perdeu) {
        dino.body.setVelocityY(-500);
        if (dinoSprite) {
            dinoSprite.anims.stop();
            dinoSprite.setTexture('dino-pulo');
        }
    }
}

function abaixar(ativo) {
    abaixadoCamera = Boolean(ativo);
}

function criarObstaculo() {
    if (perdeu) return;

    const tipo = Phaser.Math.Between(0, 1);
    let obs;

    if (tipo === 0) {
        obs = this.add.sprite(840, 273, 'cacto');
        obs.setOrigin(0.5, 1);
        obs.setScale(0.058);
        obstaculos.add(obs);
        obs.body.setSize(420, 760, false);
        obs.body.setOffset(330, 140);
    } else {
        obs = this.add.sprite(840, 214, 'carcara');
        obs.setOrigin(0.5, 0.5);
        obs.setScale(0.06);
        obstaculos.add(obs);
        obs.body.setSize(680, 400, false);
        obs.body.setOffset(230, 240);
    }

    obs.body.setVelocityX(-velocidade);
    velocidade += 5;
}

function baterNoObstaculo() {
    perdeu = true;
    dinoSprite?.anims?.stop();
    this.physics.pause();
}

window.pular = pular;
window.abaixar = abaixar;

Object.defineProperties(window, {
    pontos: {
        get: () => pontos,
        set: (valor) => { pontos = valor; }
    },
    velocidade: {
        get: () => velocidade,
        set: (valor) => { velocidade = valor; }
    },
    perdeu: {
        get: () => perdeu,
        set: (valor) => { perdeu = valor; }
    },
    abaixadoCamera: {
        get: () => abaixadoCamera,
        set: (valor) => { abaixadoCamera = valor; }
    },
    estaAbaixado: {
        get: () => estaAbaixado,
        set: (valor) => { estaAbaixado = valor; }
    }
});

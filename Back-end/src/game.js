const config = {
    type: Phaser.AUTO,
    width: 800,
    height: 300,
    backgroundColor: '#f7f7f7',
    parent: 'game-container',
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 1200 }
        }
    },
    scene: {
        create: create,
        update: update
    }
};

const game = new Phaser.Game(config);

let dino;
let chao;
let obstaculos;
let teclas;
let textoPontos;
let pontos = 0;
let velocidade = 350;
let perdeu = false;
let abaixadoCamera = false;
let estaAbaixado = false;

function create() {
    chao = this.add.rectangle(400, 285, 800, 30, 0x555555);
    this.physics.add.existing(chao, true);

    dino = this.add.rectangle(80, 245, 40, 50, 0x2ecc71);
    this.physics.add.existing(dino);
    this.physics.add.collider(dino, chao);

    obstaculos = this.physics.add.group({ allowGravity: false });
    this.physics.add.overlap(dino, obstaculos, baterNoObstaculo, null, this);

    textoPontos = this.add.text(650, 20, 'Pontos: 0', { fontSize: '20px', fill: '#000' });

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

    obstaculos.getChildren().forEach((obs) => {
        if (obs.x < -50) {
            obs.destroy();
        }
    });

    pontos += delta * 0.01;
    textoPontos.setText('Pontos: ' + Math.floor(pontos));
}

function pular() {
    if (dino.body.touching.down && !estaAbaixado) {
        dino.body.setVelocityY(-500);
    }
}

function abaixar(ativo) {
    abaixadoCamera = ativo;
}

function criarObstaculo() {
    if (perdeu) return;

    const tipo = Phaser.Math.Between(0, 1);
    let obs;

    if (tipo === 0) {
        obs = this.add.rectangle(830, 250, 25, 40, 0xe74c3c); // Cacto (vermelho)
    } else {
        obs = this.add.rectangle(830, 225, 40, 25, 0xe67e22); // Pássaro (laranja)
    }

    obstaculos.add(obs);
    obs.body.setVelocityX(-velocidade);
    velocidade += 5;
}

function baterNoObstaculo() {
    perdeu = true;
    this.physics.pause();
}
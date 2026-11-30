
import {
    FilesetResolver,
    HandLandmarker
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs";

// Elementos da interface
const video = document.getElementById("camera");
const canvas = document.getElementById("hand-canvas");
const ctx = canvas.getContext("2d");

// Conexões entre os 21 landmarks da mão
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

// Inicializa o MediaPipe
async function inicializarDetector() {
    if (detector || inicializando) return;

    inicializando = true;

    try {
        const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm"
        );

        detector = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath:
                    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
                delegate: "GPU"
            },
            runningMode: "VIDEO",
            numHands: 2,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        console.log("MediaPipe Hand Landmarker inicializado!");

    } catch (error) {
        console.error("Erro ao inicializar o detector:", error);
    } finally {
        inicializando = false;
    }
}

// Ajusta a resolução do canvas ao vídeo
function ajustarCanvas() {
    if (
        canvas.width !== video.videoWidth ||
        canvas.height !== video.videoHeight
    ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
    }
}

// Desenha os pontos e as conexões
function desenharMaos(landmarks) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const mao of landmarks) {

        // Desenha conexões
        ctx.strokeStyle = "#00FF88";
        ctx.lineWidth = 4;

        for (const [inicio, fim] of CONEXOES) {
            const p1 = mao[inicio];
            const p2 = mao[fim];

            ctx.beginPath();
            ctx.moveTo(p1.x * canvas.width, p1.y * canvas.height);
            ctx.lineTo(p2.x * canvas.width, p2.y * canvas.height);
            ctx.stroke();
        }

        // Desenha landmarks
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

// Extrai e disponibiliza os dados para outros módulos
function disponibilizarDados(resultado) {
    const maosDetectadas = resultado.landmarks.map((landmarks, indice) => {

        const classificacao =
            resultado.handednesses?.[indice]?.[0];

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
    });

    // Evento para integração com o reconhecimento de sinais
    window.dispatchEvent(
        new CustomEvent("maos-detectadas", {
            detail: maosDetectadas
        })
    );
}

// Loop de detecção
function detectarFrame() {
    requestAnimationFrame(detectarFrame);

    if (!detector) return;

    if (
        video.readyState < 2 ||
        video.videoWidth === 0 ||
        video.videoHeight === 0 ||
        video.paused
    ) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
    }

    // Evita processar repetidamente o mesmo frame
    if (video.currentTime === ultimoVideoTime) return;

    ultimoVideoTime = video.currentTime;

    ajustarCanvas();

    const resultado = detector.detectForVideo(
        video,
        performance.now()
    );

    desenharMaos(resultado.landmarks);
    disponibilizarDados(resultado);
}

// Inicialização
async function iniciarDeteccao() {
    await inicializarDetector();

    if (detector) {
        detectarFrame();
    }
}

iniciarDeteccao();

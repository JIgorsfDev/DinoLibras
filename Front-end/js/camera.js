
const video = document.querySelector("#camera");
const cameraContainer = document.querySelector("#camera-container");

let localMediaStream = null;
let solicitacaoCamera = null;

async function iniciarCamera() {
    if (localMediaStream?.active) {
        window.dispatchEvent(new CustomEvent("camera-ligada"));
        return true;
    }

    if (solicitacaoCamera) {
        return solicitacaoCamera;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
        window.dispatchEvent(new CustomEvent("camera-erro", {
            detail: "Seu navegador não oferece suporte ao acesso à câmera ou a página não está em um contexto seguro."
        }));

        return false;
    }

    solicitacaoCamera = (async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: false
            });

            localMediaStream = stream;
            video.srcObject = stream;

            await video.play();

            cameraContainer.style.display = "block";

            stream.getVideoTracks().forEach(track => {
                track.addEventListener("ended", () => {
                    if (localMediaStream === stream) {
                        desligarCamera();
                    }
                });
            });

            window.dispatchEvent(new CustomEvent("camera-ligada"));

            return true;
        } catch (error) {
            console.error("Erro ao acessar câmera:", error);

            if (localMediaStream) {
                localMediaStream.getTracks().forEach(track => track.stop());
            }

            localMediaStream = null;
            video.srcObject = null;
            cameraContainer.style.display = "none";

            window.dispatchEvent(new CustomEvent("camera-erro", {
                detail: error.name === "NotAllowedError"
                    ? "A permissão para acessar a câmera foi negada."
                    : "Não foi possível iniciar a câmera."
            }));

            return false;
        } finally {
            solicitacaoCamera = null;
        }
    })();

    return solicitacaoCamera;
}

function desligarCamera() {
    if (localMediaStream) {
        localMediaStream.getTracks().forEach(track => track.stop());
        localMediaStream = null;
    }

    video.pause();
    video.srcObject = null;
    cameraContainer.style.display = "none";

    window.dispatchEvent(new CustomEvent("maos-detectadas", {
        detail: []
    }));

    window.dispatchEvent(new CustomEvent("camera-desligada"));
}

function cameraEstaLigada() {
    return Boolean(
        localMediaStream &&
        localMediaStream.active &&
        localMediaStream.getVideoTracks().some(track => track.readyState === "live")
    );
}

window.iniciarCamera = iniciarCamera;
window.desligarCamera = desligarCamera;
window.cameraEstaLigada = cameraEstaLigada;

let arrastando = false;
let offsetX = 0;
let offsetY = 0;

cameraContainer.addEventListener("mousedown", function(e) {
    const rect = cameraContainer.getBoundingClientRect();

    const resizeArea =
        e.clientX > rect.right - 20 &&
        e.clientY > rect.bottom - 20;

    if (resizeArea) return;

    arrastando = true;

    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
});

document.addEventListener("mousemove", function(e) {
    if (!arrastando) return;

    cameraContainer.style.left = (e.clientX - offsetX) + "px";
    cameraContainer.style.top = (e.clientY - offsetY) + "px";
    cameraContainer.style.right = "auto";
    cameraContainer.style.transform = "none";
});

document.addEventListener("mouseup", function() {
    arrastando = false;
});

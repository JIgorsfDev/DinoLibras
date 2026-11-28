/*

 - iniciarCamera(): inicia a captura da webcam.
 - desligarCamera(): encerra a captura da webcam. 
 
 */



const video = document.querySelector("#camera");
const cameraContainer = document.querySelector("#camera-container");

let localMediaStream = null;

function iniciarCamera() {
    navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
    })
    .then(stream => {
        localMediaStream = stream;
        video.srcObject = stream;

        cameraContainer.style.display = "block";
    })
    .catch(error => {
        console.error("Erro ao acessar câmera:", error);
    });
}

function desligarCamera() {
    if (localMediaStream) {
        localMediaStream.getTracks().forEach(track => track.stop());

        localMediaStream = null;
        video.srcObject = null;

        cameraContainer.style.display = "none";
    }
}

// MOVIMENTAR A JANELA DA CÂMERA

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
});

document.addEventListener("mouseup", function() {
    arrastando = false;
});

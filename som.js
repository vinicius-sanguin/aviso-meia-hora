// Sino feito com Web Audio, sem arquivo de áudio.
// Hora cheia: três notas. Meia hora: duas notas.

let contexto = null;

export function prepararSom() {
    if (!contexto) {
        const Contexto = window.AudioContext || window.webkitAudioContext;
        if (!Contexto) {
            return Promise.resolve(false);
        }
        contexto = new Contexto();
    }
    if (contexto.state === 'running') {
        return Promise.resolve(true);
    }
    return contexto.resume()
        .then(() => contexto.state === 'running')
        .catch(() => false);
}

export function somLiberado() {
    return Boolean(contexto) && contexto.state === 'running';
}

export function tocarSino(cheia, volume) {
    if (!contexto) {
        return false;
    }
    if (contexto.state !== 'running') {
        contexto.resume().catch(() => {});
    }
    const notas = cheia ? [880, 659.25, 523.25] : [659.25, 523.25];
    const inicio = contexto.currentTime + 0.05;
    notas.forEach((frequencia, indice) => {
        tocarNota(frequencia, inicio + indice * 0.6, volume);
    });
    return true;
}

function tocarNota(frequencia, instante, volume) {
    const ganho = contexto.createGain();
    const pico = Math.max(volume, 0.001);
    ganho.gain.setValueAtTime(0.0001, instante);
    ganho.gain.exponentialRampToValueAtTime(pico, instante + 0.01);
    ganho.gain.exponentialRampToValueAtTime(0.0001, instante + 1.8);
    ganho.connect(contexto.destination);

    // Fundamental e um harmônico leve dão o timbre de sino.
    [[1, 1], [2.01, 0.25], [3.02, 0.08]].forEach(([multiplo, intensidade]) => {
        const oscilador = contexto.createOscillator();
        const mistura = contexto.createGain();
        oscilador.type = 'sine';
        oscilador.frequency.value = frequencia * multiplo;
        mistura.gain.value = intensidade;
        oscilador.connect(mistura).connect(ganho);
        oscilador.start(instante);
        oscilador.stop(instante + 1.9);
    });
}

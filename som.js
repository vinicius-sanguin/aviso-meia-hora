// Sons feitos com Web Audio, sem arquivo de áudio.
// Alarme: bipes agudos em grupos (4 grupos na hora cheia, 2 na meia hora).
// Sino: notas descendentes tocadas duas vezes (3 notas na hora cheia, 2 na meia hora).

let contexto = null;
let saida = null;

function criarSaida() {
    // Limitador no fim da cadeia: deixa o som no máximo sem distorcer.
    const limitador = contexto.createDynamicsCompressor();
    limitador.threshold.value = -6;
    limitador.knee.value = 0;
    limitador.ratio.value = 20;
    limitador.attack.value = 0.001;
    limitador.release.value = 0.1;
    limitador.connect(contexto.destination);
    saida = limitador;
}

export function prepararSom() {
    if (!contexto) {
        const Contexto = window.AudioContext || window.webkitAudioContext;
        if (!Contexto) {
            return Promise.resolve(false);
        }
        contexto = new Contexto();
        criarSaida();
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

export function tocarAviso(cheia, volume, tipo) {
    if (!contexto) {
        return false;
    }
    if (contexto.state !== 'running') {
        contexto.resume().catch(() => {});
    }
    const inicio = contexto.currentTime + 0.05;
    if (tipo === 'sino') {
        tocarSinos(cheia, volume, inicio);
    } else {
        tocarAlarme(cheia, volume, inicio);
    }
    return true;
}

function tocarAlarme(cheia, volume, inicio) {
    const grupos = cheia ? 4 : 2;
    for (let grupo = 0; grupo < grupos; grupo += 1) {
        for (let bipe = 0; bipe < 4; bipe += 1) {
            tocarBipe(2300, inicio + grupo * 0.9 + bipe * 0.13, 0.08, volume);
        }
    }
}

function tocarBipe(frequencia, instante, duracao, volume) {
    const ganho = contexto.createGain();
    const pico = 0.8 * volume;
    ganho.gain.setValueAtTime(0, instante);
    ganho.gain.linearRampToValueAtTime(pico, instante + 0.004);
    ganho.gain.setValueAtTime(pico, instante + duracao - 0.004);
    ganho.gain.linearRampToValueAtTime(0, instante + duracao);
    ganho.connect(saida);

    const oscilador = contexto.createOscillator();
    oscilador.type = 'square';
    oscilador.frequency.value = frequencia;
    oscilador.connect(ganho);
    oscilador.start(instante);
    oscilador.stop(instante + duracao + 0.01);
}

function tocarSinos(cheia, volume, inicio) {
    const notas = cheia ? [1318.5, 987.77, 783.99] : [1318.5, 987.77];
    const passo = 0.45;
    const rodada = notas.length * passo + 0.5;
    for (let repeticao = 0; repeticao < 2; repeticao += 1) {
        notas.forEach((frequencia, indice) => {
            tocarNota(frequencia, inicio + repeticao * rodada + indice * passo, volume);
        });
    }
}

function tocarNota(frequencia, instante, volume) {
    const ganho = contexto.createGain();
    const pico = Math.max(0.9 * volume, 0.001);
    ganho.gain.setValueAtTime(0.0001, instante);
    ganho.gain.exponentialRampToValueAtTime(pico, instante + 0.005);
    ganho.gain.exponentialRampToValueAtTime(pico * 0.4, instante + 0.4);
    ganho.gain.exponentialRampToValueAtTime(0.0001, instante + 2.2);
    ganho.connect(saida);

    // Onda triangular com harmônicos dá um sino mais brilhante e audível.
    [['triangle', 1, 1], ['sine', 2.01, 0.35], ['sine', 3.02, 0.15]].forEach(([forma, multiplo, intensidade]) => {
        const oscilador = contexto.createOscillator();
        const mistura = contexto.createGain();
        oscilador.type = forma;
        oscilador.frequency.value = frequencia * multiplo;
        mistura.gain.value = intensidade;
        oscilador.connect(mistura).connect(ganho);
        oscilador.start(instante);
        oscilador.stop(instante + 2.3);
    });
}

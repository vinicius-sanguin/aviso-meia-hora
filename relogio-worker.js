// Trabalhador do relógio. Fica fora da página porque o navegador
// atrasa bem menos os temporizadores de um worker quando a aba está
// em segundo plano.

import { avisoPendente, marcoAtual } from './horario.js';

let ultimoMarco = null;
let intervalo = null;

function verificar() {
    const pendente = avisoPendente(Date.now(), ultimoMarco);
    if (!pendente) {
        return;
    }
    ultimoMarco = pendente.marco;
    if (pendente.emTempo) {
        postMessage({ tipo: 'aviso', marco: pendente.marco });
    }
}

onmessage = (evento) => {
    if (evento.data === 'iniciar') {
        ultimoMarco = marcoAtual(Date.now());
        clearInterval(intervalo);
        intervalo = setInterval(verificar, 1000);
    } else if (evento.data === 'parar') {
        clearInterval(intervalo);
        intervalo = null;
    }
};

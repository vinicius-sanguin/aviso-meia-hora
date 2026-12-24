import { descreverMarco, marcoAtual, proximoMarco } from './horario.js';
import { prepararSom, somLiberado, tocarAviso } from './som.js';
import { VERSAO, aplicarAtualizacao, versaoPublicada } from './atualizacao.js';
import { cancelarPush, inscreverPush, pushDisponivel, testarPush } from './push.js';

const CHAVE_ATIVO = 'aviso-meia-hora:ativo';
// Chave nova: quem já tinha o volume antigo (0,6) passa a começar no máximo.
const CHAVE_VOLUME = 'aviso-meia-hora:volume-forte';
const CHAVE_SOM = 'aviso-meia-hora:som';
const CHAVE_TELA = 'aviso-meia-hora:tela-acesa';

const elementos = {
    relogio: document.getElementById('relogio'),
    proximo: document.getElementById('proximo'),
    alternar: document.getElementById('alternar'),
    testar: document.getElementById('testar'),
    estado: document.getElementById('estado'),
    volume: document.getElementById('volume'),
    som: document.getElementById('som'),
    telaAcesa: document.getElementById('telaAcesa'),
    novaVersao: document.getElementById('novaVersao'),
    atualizar: document.getElementById('atualizar'),
    versao: document.getElementById('versao'),
};

const trabalhador = new Worker('relogio-worker.js', { type: 'module' });

let ativo = false;
let pushAtivo = false;
let registro = null;
let travaDaTela = null;

function mostrarEstado(texto) {
    elementos.estado.textContent = texto;
}

function atualizarRelogio() {
    const agora = Date.now();
    elementos.relogio.textContent = textoDaHora(agora);
    elementos.proximo.textContent = ativo
        ? `Próximo aviso às ${descreverMarco(proximoMarco(agora)).texto}`
        : 'Avisos desligados';
}

function textoDaHora(instante) {
    const data = new Date(instante);
    const hora = String(data.getHours()).padStart(2, '0');
    const minuto = String(data.getMinutes()).padStart(2, '0');
    return `${hora}:${minuto}`;
}

function atualizarBotao() {
    elementos.alternar.textContent = ativo ? 'Avisos ligados · desligar' : 'Ativar avisos';
    elementos.alternar.classList.toggle('ligado', ativo);
    atualizarRelogio();
}

async function registrarServiceWorker() {
    if (!('serviceWorker' in navigator)) {
        return null;
    }
    try {
        await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
        return await navigator.serviceWorker.ready;
    } catch {
        return null;
    }
}

async function verificarAtualizacao(avisarSemNovidade = false) {
    try {
        const publicada = await versaoPublicada();
        const temNova = publicada !== VERSAO;
        elementos.novaVersao.hidden = !temNova;
        if (!temNova && avisarSemNovidade) {
            mostrarEstado(`Você já está na versão mais nova (${VERSAO}).`);
        }
    } catch {
        if (avisarSemNovidade) {
            mostrarEstado('Sem internet para verificar atualização.');
        }
    }
}

function tocarSomEscolhido(cheia) {
    tocarAviso(cheia, Number(elementos.volume.value), elementos.som.value);
}

// Inscreve o aparelho no servidor. Sem push, os avisos dependem da página aberta.
async function ligarPush() {
    if (!pushDisponivel(registro)) {
        pushAtivo = false;
        return;
    }
    try {
        await inscreverPush(registro);
        pushAtivo = true;
    } catch (erro) {
        pushAtivo = false;
        mostrarEstado(`Aviso com o app fechado indisponível: ${erro.message}`);
    }
}

function animarRelogio() {
    elementos.relogio.classList.remove('tocando');
    void elementos.relogio.offsetWidth;
    elementos.relogio.classList.add('tocando');
}

async function notificar(marco) {
    const { texto, cheia } = descreverMarco(marco);
    tocarSomEscolhido(cheia);
    animarRelogio();

    // Com push ligado, a notificação vem do servidor; aqui só toca o som.
    if (pushAtivo || !('Notification' in window) || Notification.permission !== 'granted') {
        return;
    }
    const opcoes = {
        body: cheia ? 'Hora cheia' : 'Meia hora',
        icon: 'icone-192.png',
        badge: 'icone-192.png',
        tag: 'aviso-meia-hora',
        renotify: true,
        silent: false,
        timestamp: marco,
    };
    try {
        if (registro) {
            await registro.showNotification(texto, { ...opcoes, vibrate: [200, 100, 200] });
        } else {
            new Notification(texto, opcoes);
        }
    } catch (erro) {
        mostrarEstado(`Não consegui mostrar a notificação: ${erro.message}`);
    }
}

async function ligar() {
    // O som precisa ser liberado ainda dentro do toque, antes de qualquer await.
    const somPronto = prepararSom();

    if (!('Notification' in window)) {
        mostrarEstado('Este navegador não mostra notificações. Só o som vai tocar.');
    } else if (Notification.permission === 'default') {
        await Notification.requestPermission();
    }

    if ('Notification' in window && Notification.permission === 'denied') {
        mostrarEstado('As notificações estão bloqueadas. Libere-as nas permissões do site.');
        return;
    }

    await somPronto;
    ativo = true;
    localStorage.setItem(CHAVE_ATIVO, '1');
    trabalhador.postMessage('iniciar');
    atualizarBotao();

    await ligarPush();
    if (pushAtivo) {
        mostrarEstado('Pronto. Os avisos chegam mesmo com o app fechado.');
    } else if (!pushDisponivel(registro)) {
        mostrarEstado('Pronto. Os avisos tocam enquanto esta página estiver aberta.');
    }
}

function desligar() {
    ativo = false;
    localStorage.setItem(CHAVE_ATIVO, '0');
    trabalhador.postMessage('parar');
    if (pushDisponivel(registro)) {
        cancelarPush(registro).catch(() => {});
    }
    pushAtivo = false;
    mostrarEstado('Avisos desligados.');
    atualizarBotao();
}

async function aplicarTelaAcesa() {
    const querTela = elementos.telaAcesa.checked;
    localStorage.setItem(CHAVE_TELA, querTela ? '1' : '0');

    if (!querTela) {
        await travaDaTela?.release();
        travaDaTela = null;
        return;
    }
    if (!('wakeLock' in navigator)) {
        mostrarEstado('Este navegador não consegue manter a tela acesa.');
        return;
    }
    if (document.visibilityState !== 'visible' || travaDaTela) {
        return;
    }
    try {
        travaDaTela = await navigator.wakeLock.request('screen');
        travaDaTela.addEventListener('release', () => {
            travaDaTela = null;
        });
    } catch (erro) {
        mostrarEstado(`Não consegui manter a tela acesa: ${erro.message}`);
    }
}

function liberarSomNoProximoToque() {
    const liberar = () => {
        prepararSom().then((pronto) => {
            if (pronto) {
                mostrarEstado('Som liberado. Avisos ligados.');
            }
        });
    };
    document.addEventListener('pointerdown', liberar, { once: true });
    document.addEventListener('keydown', liberar, { once: true });
}

async function iniciar() {
    trabalhador.addEventListener('message', (evento) => {
        if (evento.data?.tipo === 'aviso' && ativo) {
            notificar(evento.data.marco);
        }
    });

    elementos.alternar.addEventListener('click', () => {
        if (ativo) {
            desligar();
        } else {
            ligar();
        }
    });

    elementos.testar.addEventListener('click', async () => {
        await prepararSom();
        if (!pushAtivo) {
            notificar(marcoAtual(Date.now()));
            return;
        }
        tocarSomEscolhido(false);
        animarRelogio();
        mostrarEstado('Pedindo ao servidor um aviso de teste…');
        try {
            await testarPush(registro);
            mostrarEstado('Teste enviado pelo servidor. A notificação deve chegar em segundos.');
        } catch (erro) {
            mostrarEstado(`O servidor não conseguiu enviar o teste: ${erro.message}`);
        }
    });

    elementos.volume.value = localStorage.getItem(CHAVE_VOLUME) ?? elementos.volume.value;
    elementos.volume.addEventListener('change', () => {
        localStorage.setItem(CHAVE_VOLUME, elementos.volume.value);
        prepararSom().then(() => tocarSomEscolhido(false));
    });

    elementos.som.value = localStorage.getItem(CHAVE_SOM) ?? elementos.som.value;
    elementos.som.addEventListener('change', () => {
        localStorage.setItem(CHAVE_SOM, elementos.som.value);
        prepararSom().then(() => tocarSomEscolhido(false));
    });

    elementos.telaAcesa.checked = localStorage.getItem(CHAVE_TELA) === '1';
    elementos.telaAcesa.addEventListener('change', aplicarTelaAcesa);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') {
            return;
        }
        if (elementos.telaAcesa.checked) {
            aplicarTelaAcesa();
        }
        verificarAtualizacao();
    });

    elementos.versao.textContent = `Versão ${VERSAO} · verificar atualização`;
    elementos.versao.addEventListener('click', () => verificarAtualizacao(true));
    elementos.atualizar.addEventListener('click', () => {
        elementos.atualizar.disabled = true;
        elementos.atualizar.textContent = 'Atualizando…';
        aplicarAtualizacao();
    });

    atualizarRelogio();
    setInterval(atualizarRelogio, 1000);

    registro = await registrarServiceWorker();
    verificarAtualizacao();

    // Retoma sozinho se os avisos estavam ligados na última visita.
    // Nada aqui expira: os avisos só desligam pelo botão. Se o aparelho
    // retirou a permissão de notificação, a página avisa em vez de calar.
    const permitido = !('Notification' in window) || Notification.permission === 'granted';
    const estavaLigado = localStorage.getItem(CHAVE_ATIVO) === '1';
    if (estavaLigado && !permitido) {
        mostrarEstado(
            'Os avisos estavam ligados, mas o aparelho retirou a permissão de notificação. '
            + 'Toque em Ativar avisos para ligar de novo.',
        );
    }
    if (estavaLigado && permitido) {
        ativo = true;
        trabalhador.postMessage('iniciar');
        ligarPush();
        prepararSom();
        if (!somLiberado()) {
            mostrarEstado('Avisos ligados. Toque na página uma vez para liberar o som.');
            liberarSomNoProximoToque();
        }
    }
    if (elementos.telaAcesa.checked) {
        aplicarTelaAcesa();
    }
    atualizarBotao();
}

iniciar();

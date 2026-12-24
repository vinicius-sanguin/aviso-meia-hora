// Service worker: guarda a página para abrir sem internet e
// traz a janela para a frente quando a notificação é tocada.

// Repetidos aqui, sem importar config-push.js, porque o Safari pode recusar importar
// scripts quando reabre o service worker para entregar um push.
const SERVIDOR_PUSH = 'https://aviso-meia-hora.aviso-meia-hora-servidor.workers.dev';
const CHAVE_PUBLICA_PUSH = 'BBcuGwahWnrkvIOOaiboth1nJ7D05UGu-f-hipvidA8Ul2Je7B_CvmosLypZfDF7dwaRsz-f3Rcpr6P9B5MqH24';

const VERSAO = 'aviso-meia-hora-v6';
const ARQUIVOS = [
    './',
    './index.html',
    './estilo.css',
    './app.js',
    './horario.js',
    './som.js',
    './relogio-worker.js',
    './atualizacao.js',
    './push.js',
    './config-push.js',
    './manifest.webmanifest',
    './icone.svg',
    './icone-192.png',
    './icone-512.png',
];

self.addEventListener('install', (evento) => {
    evento.waitUntil(
        caches.open(VERSAO)
            .then((cache) => cache.addAll(ARQUIVOS))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', (evento) => {
    evento.waitUntil(
        caches.keys()
            .then((nomes) => Promise.all(
                nomes.filter((nome) => nome !== VERSAO).map((nome) => caches.delete(nome)),
            ))
            .then(() => self.clients.claim()),
    );
});

// Rede primeiro, para receber atualizações; cache quando estiver sem internet.
// "no-cache" faz o navegador confirmar com o servidor em vez de usar a cópia
// de até 10 minutos que o GitHub Pages permite guardar.
self.addEventListener('fetch', (evento) => {
    const url = new URL(evento.request.url);
    if (evento.request.method !== 'GET' || url.origin !== self.location.origin) {
        return;
    }
    if (url.pathname.endsWith('/versao.json')) {
        return;
    }
    evento.respondWith(
        fetch(evento.request.url, { cache: 'no-cache' })
            .then((resposta) => {
                if (resposta.ok) {
                    const copia = resposta.clone();
                    caches.open(VERSAO).then((cache) => cache.put(evento.request, copia));
                }
                return resposta;
            })
            .catch(() => caches.match(evento.request)),
    );
});

// Aviso mandado pelo servidor às :00 e às :30 (ou um teste).
self.addEventListener('push', (evento) => {
    let dados = {};
    try {
        dados = evento.data ? evento.data.json() : {};
    } catch {
        dados = {};
    }
    const meiaHora = 30 * 60 * 1000;
    const marco = dados.marco ?? Math.round(Date.now() / meiaHora) * meiaHora;
    const data = new Date(marco);
    let texto = `${String(data.getHours()).padStart(2, '0')}:${String(data.getMinutes()).padStart(2, '0')}`;
    let corpo = data.getMinutes() === 0 ? 'Hora cheia' : 'Meia hora';
    if (dados.notification?.title) {
        texto = dados.notification.title;
        corpo = dados.notification.body ?? corpo;
    } else if (dados.teste) {
        corpo = 'Teste do aviso com o app fechado';
    }
    evento.waitUntil(self.registration.showNotification(texto, {
        body: corpo,
        icon: 'icone-192.png',
        badge: 'icone-192.png',
        tag: 'aviso-meia-hora',
        renotify: true,
        silent: false,
        timestamp: marco,
        vibrate: [200, 100, 200],
    }));
});

// O navegador trocou a inscrição: avisa o servidor da nova.
self.addEventListener('pushsubscriptionchange', (evento) => {
    const base64 = CHAVE_PUBLICA_PUSH.replace(/-/g, '+').replace(/_/g, '/');
    const chave = Uint8Array.from(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)), (c) => c.charCodeAt(0));
    evento.waitUntil(
        self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave })
            .then((inscricao) => fetch(`${SERVIDOR_PUSH}/inscrever`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(inscricao.toJSON()),
            })),
    );
});

self.addEventListener('notificationclick', (evento) => {
    evento.notification.close();
    evento.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((janelas) => {
                const aberta = janelas.find((janela) => 'focus' in janela);
                if (aberta) {
                    return aberta.focus();
                }
                return self.clients.openWindow('./');
            }),
    );
});

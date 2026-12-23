// Service worker: guarda a página para abrir sem internet e
// traz a janela para a frente quando a notificação é tocada.

const VERSAO = 'aviso-meia-hora-v3';
const ARQUIVOS = [
    './',
    './index.html',
    './estilo.css',
    './app.js',
    './horario.js',
    './som.js',
    './relogio-worker.js',
    './atualizacao.js',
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

// Service worker: guarda a página para abrir sem internet e
// traz a janela para a frente quando a notificação é tocada.

const VERSAO = 'aviso-meia-hora-v2';
const ARQUIVOS = [
    './',
    './index.html',
    './estilo.css',
    './app.js',
    './horario.js',
    './som.js',
    './relogio-worker.js',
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
self.addEventListener('fetch', (evento) => {
    if (evento.request.method !== 'GET') {
        return;
    }
    evento.respondWith(
        fetch(evento.request)
            .then((resposta) => {
                const copia = resposta.clone();
                caches.open(VERSAO).then((cache) => cache.put(evento.request, copia));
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

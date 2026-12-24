// Servidor do aviso de meia hora (Cloudflare Workers).
// Guarda as inscrições de push e, às :00 e às :30, manda um push para cada
// aparelho. É o que faz o aviso chegar no iPhone com o app fechado.

import { enviarPush } from './webpush.js';

const ORIGENS_PERMITIDAS = [
    'https://vinicius-sanguin.github.io',
    'http://localhost:4360',
];
const CHAVE_KV = 'inscricoes';
const LIMITE_DE_INSCRICOES = 20;
const MEIA_HORA_MS = 30 * 60 * 1000;
const ENDERECO_DO_APP = 'https://vinicius-sanguin.github.io/aviso-meia-hora/';
const FUSO = 'America/Sao_Paulo';

// Mensagem no formato de push declarativo da Apple (iOS 18.4 ou mais novo):
// o próprio iPhone monta e mostra a notificação, sem depender do service
// worker. Os outros navegadores entregam o mesmo JSON ao service worker.
export function mensagemDoAviso(marco, teste = false) {
    const partes = new Intl.DateTimeFormat('pt-BR', {
        timeZone: FUSO,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(new Date(marco));
    const hora = partes.find((parte) => parte.type === 'hour').value;
    const minuto = partes.find((parte) => parte.type === 'minute').value;
    let corpo = minuto === '00' ? 'Hora cheia' : 'Meia hora';
    if (teste) {
        corpo = 'Teste do aviso com o app fechado';
    }
    return JSON.stringify({
        web_push: 8030,
        notification: {
            title: `${hora}:${minuto}`,
            body: corpo,
            navigate: ENDERECO_DO_APP,
            lang: 'pt-BR',
            silent: false,
        },
        mutable: false,
        marco,
        teste,
    });
}

function cabecalhosCors(origem) {
    if (!ORIGENS_PERMITIDAS.includes(origem)) {
        return {};
    }
    return {
        'Access-Control-Allow-Origin': origem,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
    };
}

function responder(corpo, status, origem) {
    return new Response(JSON.stringify(corpo), {
        status,
        headers: { 'Content-Type': 'application/json', ...cabecalhosCors(origem) },
    });
}

function inscricaoValida(inscricao) {
    try {
        return new URL(inscricao.endpoint).protocol === 'https:'
            && typeof inscricao.keys?.p256dh === 'string'
            && typeof inscricao.keys?.auth === 'string';
    } catch {
        return false;
    }
}

async function lerInscricoes(env) {
    return (await env.INSCRICOES.get(CHAVE_KV, 'json')) ?? [];
}

async function gravarInscricoes(env, inscricoes) {
    await env.INSCRICOES.put(CHAVE_KV, JSON.stringify(inscricoes));
}

function dadosVapid(env) {
    return {
        publica: env.VAPID_PUBLICA,
        privadaJwk: JSON.parse(env.VAPID_PRIVADA),
        assunto: env.VAPID_ASSUNTO,
    };
}

async function inscrever(env, inscricao) {
    const atuais = await lerInscricoes(env);
    const outras = atuais.filter((atual) => atual.endpoint !== inscricao.endpoint);
    const novas = [
        ...outras,
        { endpoint: inscricao.endpoint, keys: { p256dh: inscricao.keys.p256dh, auth: inscricao.keys.auth } },
    ].slice(-LIMITE_DE_INSCRICOES);
    await gravarInscricoes(env, novas);
}

async function cancelar(env, endpoint) {
    const atuais = await lerInscricoes(env);
    await gravarInscricoes(env, atuais.filter((atual) => atual.endpoint !== endpoint));
}

// Manda o aviso do marco para todos e esquece quem não existe mais.
export async function avisarTodos(env, instante) {
    const marco = Math.round(instante / MEIA_HORA_MS) * MEIA_HORA_MS;
    const mensagem = mensagemDoAviso(marco);
    const vapid = dadosVapid(env);
    const inscricoes = await lerInscricoes(env);
    const resultados = await Promise.all(inscricoes.map(async (inscricao) => {
        try {
            const resposta = await enviarPush(inscricao, mensagem, vapid);
            return { inscricao, status: resposta.status };
        } catch (erro) {
            return { inscricao, status: 0, erro: erro.message };
        }
    }));
    const vencidas = resultados.filter(({ status }) => status === 404 || status === 410);
    if (vencidas.length) {
        await gravarInscricoes(env, inscricoes.filter(
            (inscricao) => !vencidas.some((vencida) => vencida.inscricao.endpoint === inscricao.endpoint),
        ));
    }
    return resultados.map(({ status, erro }) => ({ status, erro }));
}

export default {
    async fetch(pedido, env) {
        const origem = pedido.headers.get('Origin') ?? '';
        const { pathname } = new URL(pedido.url);

        if (pedido.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: cabecalhosCors(origem) });
        }
        if (pedido.method === 'GET' && pathname === '/') {
            return responder({ ok: true, servico: 'aviso-meia-hora' }, 200, origem);
        }
        if (pedido.method !== 'POST') {
            return responder({ erro: 'método não aceito' }, 405, origem);
        }
        if (!ORIGENS_PERMITIDAS.includes(origem)) {
            return responder({ erro: 'origem não permitida' }, 403, origem);
        }

        let corpo;
        try {
            corpo = await pedido.json();
        } catch {
            return responder({ erro: 'corpo inválido' }, 400, origem);
        }

        if (pathname === '/inscrever') {
            if (!inscricaoValida(corpo)) {
                return responder({ erro: 'inscrição inválida' }, 400, origem);
            }
            await inscrever(env, corpo);
            return responder({ ok: true }, 200, origem);
        }

        if (pathname === '/cancelar') {
            await cancelar(env, String(corpo.endpoint ?? ''));
            return responder({ ok: true }, 200, origem);
        }

        // Manda um push de teste só para quem pediu.
        if (pathname === '/testar') {
            const inscricao = (await lerInscricoes(env)).find((item) => item.endpoint === corpo.endpoint);
            if (!inscricao) {
                return responder({ erro: 'aparelho não inscrito' }, 404, origem);
            }
            const mensagem = mensagemDoAviso(Date.now(), true);
            const resposta = await enviarPush(inscricao, mensagem, dadosVapid(env));
            return responder({ ok: resposta.ok, status: resposta.status }, resposta.ok ? 200 : 502, origem);
        }

        return responder({ erro: 'caminho desconhecido' }, 404, origem);
    },

    async scheduled(evento, env, contexto) {
        contexto.waitUntil(
            avisarTodos(env, evento.scheduledTime)
                .then((resultados) => console.log('avisos enviados', JSON.stringify(resultados))),
        );
    },
};

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    base64urlParaBytes,
    bytesParaBase64url,
    cifrar,
    criarTokenVapid,
} from '../servidor/webpush.js';

const codificador = new TextEncoder();

async function hkdf(sal, material, informacao, tamanho) {
    const chave = await crypto.subtle.importKey('raw', material, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits(
        { name: 'HKDF', hash: 'SHA-256', salt: sal, info: informacao },
        chave,
        tamanho * 8,
    ));
}

// Faz o papel do aparelho: decifra como manda a RFC 8291.
async function decifrarComoAparelho(corpo, parDoAparelho, segredo) {
    const sal = corpo.slice(0, 16);
    const tamanhoDaChave = corpo[20];
    const publicaDoServidor = corpo.slice(21, 21 + tamanhoDaChave);
    const cifrado = corpo.slice(21 + tamanhoDaChave);

    const publicaDoAparelho = new Uint8Array(await crypto.subtle.exportKey('raw', parDoAparelho.publicKey));
    const chaveDoServidor = await crypto.subtle.importKey(
        'raw', publicaDoServidor, { name: 'ECDH', namedCurve: 'P-256' }, false, [],
    );
    const compartilhado = new Uint8Array(await crypto.subtle.deriveBits(
        { name: 'ECDH', public: chaveDoServidor }, parDoAparelho.privateKey, 256,
    ));
    const informacao = new Uint8Array([
        ...codificador.encode('WebPush: info\0'), ...publicaDoAparelho, ...publicaDoServidor,
    ]);
    const material = await hkdf(segredo, compartilhado, informacao, 32);
    const chave = await hkdf(sal, material, codificador.encode('Content-Encoding: aes128gcm\0'), 16);
    const nonce = await hkdf(sal, material, codificador.encode('Content-Encoding: nonce\0'), 12);
    const chaveAes = await crypto.subtle.importKey('raw', chave, 'AES-GCM', false, ['decrypt']);
    const aberto = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, chaveAes, cifrado));
    assert.equal(aberto.at(-1), 2, 'falta o delimitador de último registro');
    return new TextDecoder().decode(aberto.slice(0, -1));
}

test('base64url vai e volta', () => {
    const bytes = crypto.getRandomValues(new Uint8Array(65));
    assert.deepEqual(base64urlParaBytes(bytesParaBase64url(bytes)), bytes);
});

test('o aparelho consegue decifrar a mensagem cifrada pelo servidor', async () => {
    const parDoAparelho = await crypto.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'],
    );
    const segredo = crypto.getRandomValues(new Uint8Array(16));
    const inscricao = {
        endpoint: 'https://push.exemplo/abc',
        keys: {
            p256dh: bytesParaBase64url(await crypto.subtle.exportKey('raw', parDoAparelho.publicKey)),
            auth: bytesParaBase64url(segredo),
        },
    };
    const mensagem = JSON.stringify({ marco: 1798030800000 });
    const corpo = await cifrar(inscricao, mensagem);

    assert.equal(new DataView(corpo.buffer).getUint32(16), 4096);
    assert.equal(corpo[20], 65);
    assert.equal(await decifrarComoAparelho(corpo, parDoAparelho, segredo), mensagem);
});

test('o token VAPID é assinado pela chave do servidor', async () => {
    const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const privadaJwk = await crypto.subtle.exportKey('jwk', par.privateKey);
    const agora = Date.UTC(2026, 11, 23, 12, 0);
    const token = await criarTokenVapid('https://web.push.apple.com/QGx/abc', privadaJwk, 'https://exemplo/', agora);

    const [cabecalho, conteudo, assinatura] = token.split('.');
    const dados = JSON.parse(new TextDecoder().decode(base64urlParaBytes(conteudo)));
    assert.deepEqual(dados, {
        aud: 'https://web.push.apple.com',
        exp: agora / 1000 + 12 * 60 * 60,
        sub: 'https://exemplo/',
    });
    const valido = await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        par.publicKey,
        base64urlParaBytes(assinatura),
        codificador.encode(`${cabecalho}.${conteudo}`),
    );
    assert.ok(valido);
});

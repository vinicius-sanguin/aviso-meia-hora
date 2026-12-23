// Envio de Web Push sem bibliotecas, só com WebCrypto.
// Roda no Cloudflare Workers e no Node (testes).
// VAPID: RFC 8292. Criptografia do conteúdo: RFC 8291 (aes128gcm).

const codificador = new TextEncoder();

export function base64urlParaBytes(texto) {
    const base64 = texto.replace(/-/g, '+').replace(/_/g, '/');
    const completo = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binario = atob(completo);
    return Uint8Array.from(binario, (caractere) => caractere.charCodeAt(0));
}

export function bytesParaBase64url(bytes) {
    let binario = '';
    for (const byte of new Uint8Array(bytes)) {
        binario += String.fromCharCode(byte);
    }
    return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function juntar(...partes) {
    const tamanho = partes.reduce((soma, parte) => soma + parte.length, 0);
    const resultado = new Uint8Array(tamanho);
    let posicao = 0;
    for (const parte of partes) {
        resultado.set(parte, posicao);
        posicao += parte.length;
    }
    return resultado;
}

async function hkdf(sal, material, informacao, tamanho) {
    const chave = await crypto.subtle.importKey('raw', material, 'HKDF', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
        { name: 'HKDF', hash: 'SHA-256', salt: sal, info: informacao },
        chave,
        tamanho * 8,
    );
    return new Uint8Array(bits);
}

// Token VAPID assinado com a chave privada do servidor (ES256).
export async function criarTokenVapid(endpoint, privadaJwk, assunto, agora = Date.now()) {
    const cabecalho = { typ: 'JWT', alg: 'ES256' };
    const conteudo = {
        aud: new URL(endpoint).origin,
        exp: Math.floor(agora / 1000) + 12 * 60 * 60,
        sub: assunto,
    };
    const naoAssinado = [cabecalho, conteudo]
        .map((parte) => bytesParaBase64url(codificador.encode(JSON.stringify(parte))))
        .join('.');
    const chave = await crypto.subtle.importKey(
        'jwk',
        { ...privadaJwk, ext: true },
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign'],
    );
    const assinatura = await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        chave,
        codificador.encode(naoAssinado),
    );
    return `${naoAssinado}.${bytesParaBase64url(assinatura)}`;
}

// Cifra a mensagem para a inscrição (um único registro aes128gcm).
// "efemera" e "sal" só são passados pelos testes.
export async function cifrar(inscricao, mensagem, { efemera, sal } = {}) {
    const publicaDoAparelho = base64urlParaBytes(inscricao.keys.p256dh);
    const segredoDoAparelho = base64urlParaBytes(inscricao.keys.auth);

    const parDoServidor = efemera ?? await crypto.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveBits'],
    );
    const publicaDoServidor = new Uint8Array(
        await crypto.subtle.exportKey('raw', parDoServidor.publicKey),
    );
    const chaveDoAparelho = await crypto.subtle.importKey(
        'raw',
        publicaDoAparelho,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        [],
    );
    const segredoCompartilhado = new Uint8Array(await crypto.subtle.deriveBits(
        { name: 'ECDH', public: chaveDoAparelho },
        parDoServidor.privateKey,
        256,
    ));

    const informacaoDaChave = juntar(
        codificador.encode('WebPush: info\0'),
        publicaDoAparelho,
        publicaDoServidor,
    );
    const materialInicial = await hkdf(segredoDoAparelho, segredoCompartilhado, informacaoDaChave, 32);

    const salDoConteudo = sal ?? crypto.getRandomValues(new Uint8Array(16));
    const chaveDoConteudo = await hkdf(
        salDoConteudo,
        materialInicial,
        codificador.encode('Content-Encoding: aes128gcm\0'),
        16,
    );
    const nonce = await hkdf(
        salDoConteudo,
        materialInicial,
        codificador.encode('Content-Encoding: nonce\0'),
        12,
    );

    // 0x02 marca o último (e único) registro.
    const texto = juntar(codificador.encode(mensagem), new Uint8Array([2]));
    const chaveAes = await crypto.subtle.importKey('raw', chaveDoConteudo, 'AES-GCM', false, ['encrypt']);
    const cifrado = new Uint8Array(
        await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, chaveAes, texto),
    );

    const tamanhoDoRegistro = new Uint8Array(4);
    new DataView(tamanhoDoRegistro.buffer).setUint32(0, 4096);
    const cabecalho = juntar(
        salDoConteudo,
        tamanhoDoRegistro,
        new Uint8Array([publicaDoServidor.length]),
        publicaDoServidor,
    );
    return juntar(cabecalho, cifrado);
}

// Envia uma mensagem. Devolve a resposta do serviço de push do aparelho
// (201 = aceito; 404 ou 410 = inscrição que não existe mais).
export async function enviarPush(inscricao, mensagem, vapid, opcoes = {}) {
    const corpo = await cifrar(inscricao, mensagem);
    const token = await criarTokenVapid(inscricao.endpoint, vapid.privadaJwk, vapid.assunto);
    return fetch(inscricao.endpoint, {
        method: 'POST',
        headers: {
            Authorization: `vapid t=${token}, k=${vapid.publica}`,
            'Content-Encoding': 'aes128gcm',
            'Content-Type': 'application/octet-stream',
            TTL: String(opcoes.ttl ?? 600),
            Urgency: 'high',
        },
        body: corpo,
    });
}

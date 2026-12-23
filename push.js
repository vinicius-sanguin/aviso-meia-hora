// Inscrição do aparelho no servidor de push. Com ela, o aviso chega
// mesmo com o app fechado (o iPhone congela o app fora da tela).

const config = self.CONFIG_PUSH ?? {};

export function pushDisponivel(registro) {
    return Boolean(
        registro
        && 'PushManager' in window
        && config.servidor
        && config.chavePublica,
    );
}

function chaveEmBytes(texto) {
    const base64 = texto.replace(/-/g, '+').replace(/_/g, '/');
    const completo = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return Uint8Array.from(atob(completo), (caractere) => caractere.charCodeAt(0));
}

async function chamarServidor(caminho, corpo) {
    const resposta = await fetch(`${config.servidor}${caminho}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
    });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
        throw new Error(dados.erro ?? `servidor respondeu ${resposta.status}`);
    }
    return dados;
}

export async function inscreverPush(registro) {
    let inscricao = await registro.pushManager.getSubscription();
    if (!inscricao) {
        inscricao = await registro.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: chaveEmBytes(config.chavePublica),
        });
    }
    await chamarServidor('/inscrever', inscricao.toJSON());
    return inscricao;
}

export async function cancelarPush(registro) {
    const inscricao = await registro.pushManager.getSubscription();
    if (!inscricao) {
        return;
    }
    await chamarServidor('/cancelar', { endpoint: inscricao.endpoint }).catch(() => {});
    await inscricao.unsubscribe();
}

export async function testarPush(registro) {
    const inscricao = await registro.pushManager.getSubscription();
    if (!inscricao) {
        throw new Error('este aparelho não está inscrito');
    }
    return chamarServidor('/testar', { endpoint: inscricao.endpoint });
}

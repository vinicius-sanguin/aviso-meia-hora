// Atualização dentro do app. No iPhone, o app instalado na Tela de Início
// não tem botão de recarregar e volta da memória sem buscar nada novo.
// Por isso a página compara a própria versão com versao.json no servidor
// sempre que é aberta ou volta para a frente.

// Ao publicar uma mudança, aumente este número, o de versao.json e o do sw.js.
export const VERSAO = '3';

export async function versaoPublicada() {
    const resposta = await fetch(`versao.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!resposta.ok) {
        throw new Error(`versao.json respondeu ${resposta.status}`);
    }
    const { versao } = await resposta.json();
    return String(versao);
}

// Descarta o que ficou guardado e abre a página de novo, já com a versão nova.
export async function aplicarAtualizacao() {
    try {
        const registro = await navigator.serviceWorker?.getRegistration();
        await registro?.update();
        const nomes = await caches.keys();
        await Promise.all(nomes.map((nome) => caches.delete(nome)));
    } catch {
        // Mesmo sem conseguir limpar, recarregar já busca a rede primeiro.
    }
    location.reload();
}

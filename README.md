# Aviso de meia hora

Webapp que toca um sino e mostra uma notificação com a hora às horas cheias
(três notas) e às meias horas (duas notas).

## Uso

1. Abra a página e toque em **Ativar avisos**. Aceite as notificações.
2. Use **Testar aviso** para ouvir o sino e ver a notificação.
3. Deixe a página aberta. No computador ela pode ficar minimizada ou atrás de
   outras janelas.

Os avisos voltam a ligar sozinhos na próxima visita. Se o navegador segurar o
som, a página pede um toque para liberá-lo.

## Limites do navegador

A página só avisa enquanto estiver aberta. Isso vale para qualquer webapp
publicado só no GitHub Pages, que não tem servidor para mandar notificações.

- **Computador (Chrome, Edge, Firefox):** funciona com a aba aberta, mesmo
  minimizada. Não funciona com o navegador fechado ou o computador suspenso.
- **Android:** funciona com a página na tela. Com a tela apagada ou outro app
  na frente, o Android pausa a página. Marque **Manter a tela acesa** se for
  deixar o celular na mesa.
- **iPhone:** instale pela opção *Adicionar à Tela de Início* do Safari para
  liberar notificações (iOS 16.4 ou mais novo). Mesmo assim, avisa só com o
  app aberto na tela.

## Avisos com o app fechado (push)

O iPhone congela o webapp fora da tela. Por isso um servidor na Cloudflare
(`servidor/`) manda uma notificação push às :00 e às :30 para cada aparelho
que ativou os avisos. Com o app fechado, toca o som padrão de notificação do
aparelho; o alarme forte só toca com o app aberto. No iPhone, o push só
funciona com o app instalado pela Tela de Início.

- Servidor: `https://aviso-meia-hora.aviso-meia-hora-servidor.workers.dev`
- Publicar mudanças no servidor: `npx wrangler deploy`, dentro de `servidor/`.
- A chave privada VAPID fica só na Cloudflare (segredo `VAPID_PRIVADA`) e numa
  cópia fora do repositório, em `aviso-meia-hora-privado/`.

## Atualizações

O app confere sozinho se há versão nova sempre que é aberto ou volta para a
frente. Quando há, aparece no topo a faixa **Há uma versão nova do app** com o
botão **Atualizar agora**. Um toque basta, sem reinstalar. O link
**Versão · verificar atualização**, no rodapé, faz a conferência na hora.

Ao publicar uma mudança, aumente o mesmo número em três lugares:
`VERSAO` em `atualizacao.js`, `versao.json` e o nome do cache em `sw.js`.
O teste `testes/versao.test.js` falha se eles ficarem diferentes.

## Publicar no GitHub Pages

```powershell
git init
git add .
git commit -m "Crie o aviso de meia hora"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/aviso-meia-hora.git
git push -u origin main
```

No repositório, abra *Settings → Pages*, escolha *Deploy from a branch*,
a branch `main` e a pasta `/ (root)`. A página fica em
`https://SEU-USUARIO.github.io/aviso-meia-hora/`.

O repositório pode ser privado só em planos pagos do GitHub. Num plano
gratuito, o Pages exige repositório público, mas o endereço não aparece em
lugar nenhum se você não divulgar.

## Testes

```powershell
node --test testes/
```

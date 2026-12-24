import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { VERSAO } from '../atualizacao.js';

const raiz = new URL('../', import.meta.url);

test('versão do app, de versao.json e do service worker andam juntas', async () => {
    const publicada = JSON.parse(await readFile(new URL('versao.json', raiz), 'utf8')).versao;
    const sw = await readFile(new URL('sw.js', raiz), 'utf8');
    const doCache = sw.match(/const VERSAO = 'aviso-meia-hora-v(\w+)';/)[1];

    assert.equal(publicada, VERSAO);
    assert.equal(doCache, VERSAO);
});

test('o service worker guarda todos os arquivos da página', async () => {
    const sw = await readFile(new URL('sw.js', raiz), 'utf8');
    const html = await readFile(new URL('index.html', raiz), 'utf8');
    const app = await readFile(new URL('app.js', raiz), 'utf8');
    const usados = [...`${html}\n${app}`.matchAll(/(?:href|src)="([\w.-]+)"|from '\.\/([\w.-]+)'|Worker\('([\w.-]+)'/g)]
        .map((m) => m[1] ?? m[2] ?? m[3]);
    for (const arquivo of usados) {
        assert.ok(sw.includes(`'./${arquivo}'`), `${arquivo} fora da lista do sw.js`);
    }
});

test('o service worker usa o mesmo servidor e a mesma chave da página', async () => {
    const sw = await readFile(new URL('sw.js', raiz), 'utf8');
    const config = await readFile(new URL('config-push.js', raiz), 'utf8');
    const servidor = config.match(/servidor: '([^']+)'/)[1];
    const chave = config.match(/chavePublica: '([^']+)'/)[1];
    assert.ok(sw.includes(`const SERVIDOR_PUSH = '${servidor}';`));
    assert.ok(sw.includes(`const CHAVE_PUBLICA_PUSH = '${chave}';`));
    assert.ok(!sw.includes('importScripts'));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mensagemDoAviso } from '../servidor/worker.js';

test('aviso no formato declarativo da Apple, no horário de Brasília', () => {
    const marco = Date.UTC(2026, 11, 24, 17, 30);
    const mensagem = JSON.parse(mensagemDoAviso(marco));
    assert.equal(mensagem.web_push, 8030);
    assert.equal(mensagem.mutable, false);
    assert.deepEqual(mensagem.notification, {
        title: '14:30',
        body: 'Meia hora',
        navigate: 'https://vinicius-sanguin.github.io/aviso-meia-hora/',
        lang: 'pt-BR',
        silent: false,
    });
    assert.equal(mensagem.marco, marco);
});

test('hora cheia, meia-noite e teste', () => {
    assert.equal(JSON.parse(mensagemDoAviso(Date.UTC(2026, 11, 24, 3, 0))).notification.title, '00:00');
    assert.equal(JSON.parse(mensagemDoAviso(Date.UTC(2026, 11, 24, 18, 0))).notification.body, 'Hora cheia');
    assert.equal(JSON.parse(mensagemDoAviso(Date.UTC(2026, 11, 24, 18, 7), true)).notification.body, 'Teste do aviso com o app fechado');
});

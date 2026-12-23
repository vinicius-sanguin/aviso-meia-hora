import assert from 'node:assert/strict';
import { test } from 'node:test';

import { avisoPendente, descreverMarco, marcoAtual, proximoMarco } from '../horario.js';

function em(hora, minuto, segundo = 0) {
    return new Date(2026, 11, 23, hora, minuto, segundo).getTime();
}

test('marco atual volta para a hora cheia ou a meia hora', () => {
    assert.equal(marcoAtual(em(14, 0, 0)), em(14, 0));
    assert.equal(marcoAtual(em(14, 29, 59)), em(14, 0));
    assert.equal(marcoAtual(em(14, 30, 0)), em(14, 30));
    assert.equal(marcoAtual(em(14, 59, 59)), em(14, 30));
});

test('próximo marco avança meia hora e vira o dia', () => {
    assert.equal(proximoMarco(em(14, 10)), em(14, 30));
    assert.equal(proximoMarco(em(14, 30)), em(15, 0));
    assert.equal(proximoMarco(em(23, 45)), new Date(2026, 11, 24, 0, 0).getTime());
});

test('avisa uma vez por marco', () => {
    const ultimo = em(14, 0);
    assert.equal(avisoPendente(em(14, 29, 59), ultimo), null);
    assert.deepEqual(avisoPendente(em(14, 30, 1), ultimo), { marco: em(14, 30), emTempo: true });
    assert.equal(avisoPendente(em(14, 30, 2), em(14, 30)), null);
});

test('pula o marco perdido com o aparelho suspenso', () => {
    const pendente = avisoPendente(em(14, 45), em(14, 0));
    assert.equal(pendente.marco, em(14, 30));
    assert.equal(pendente.emTempo, false);
});

test('descreve hora cheia e meia hora', () => {
    assert.deepEqual(descreverMarco(em(9, 0)), { texto: '09:00', cheia: true });
    assert.deepEqual(descreverMarco(em(9, 30)), { texto: '09:30', cheia: false });
});

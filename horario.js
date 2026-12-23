// Cálculo dos marcos de meia em meia hora, no fuso local do aparelho.
// Usado pela página, pelo trabalhador do relógio e pelos testes.

export const TOLERANCIA_MS = 2 * 60 * 1000;

// Último marco (hh:00 ou hh:30) que já começou no instante informado.
export function marcoAtual(instante) {
    const marco = new Date(instante);
    marco.setSeconds(0, 0);
    marco.setMinutes(marco.getMinutes() < 30 ? 0 : 30);
    return marco.getTime();
}

// Próximo marco depois do instante informado.
export function proximoMarco(instante) {
    const marco = new Date(marcoAtual(instante));
    marco.setMinutes(marco.getMinutes() + 30);
    return marco.getTime();
}

// Diz se há um aviso a dar. Um marco perdido por mais que a tolerância
// (aparelho suspenso, por exemplo) é pulado em silêncio.
export function avisoPendente(instante, ultimoMarco) {
    const marco = marcoAtual(instante);
    if (marco === ultimoMarco) {
        return null;
    }
    return {
        marco,
        emTempo: instante - marco <= TOLERANCIA_MS,
    };
}

export function descreverMarco(marco) {
    const data = new Date(marco);
    const hora = String(data.getHours()).padStart(2, '0');
    const minuto = String(data.getMinutes()).padStart(2, '0');
    return {
        texto: `${hora}:${minuto}`,
        cheia: data.getMinutes() === 0,
    };
}

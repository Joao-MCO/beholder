import { describe, expect, it } from 'vitest';
import { botsToDisable, botsToEnable, failMissing, tracingState } from './activation';

const results = {
  on: { botId: 'on', working: true, published: true },
  off: { botId: 'off', working: false, published: false },
  half: { botId: 'half', working: true, published: false },
  broken: { botId: 'broken', working: false, published: false, error: 'x' },
};
const ids = ['on', 'off', 'half', 'broken', 'unknown'];

describe('ativação', () => {
  it('classifica o estado de cada bot', () => {
    expect(ids.map((id) => tracingState(results[id as keyof typeof results]))).toEqual([
      'on',
      'off',
      'partial',
      'failed',
      'loading',
    ]);
  });

  it('ativa todos apenas os que não estão ativos nem em consulta', () => {
    expect(botsToEnable(ids, results)).toEqual(['off', 'half', 'broken']);
  });

  it('desativa todos os ativos, parciais e com falha', () => {
    expect(botsToDisable(ids, results)).toEqual(['on', 'half', 'broken']);
  });
});

describe('consulta com falha', () => {
  it('marca como falha só os bots sem resultado', () => {
    const filled = failMissing(['on', 'off'], { on: results.on }, 'sem rede');

    expect(tracingState(filled.on)).toBe('on');
    expect(filled.off).toEqual({ botId: 'off', working: false, published: false, error: 'sem rede' });
  });
});

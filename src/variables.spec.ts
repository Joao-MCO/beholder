import { describe, expect, it } from 'vitest';
import { displayValue, filterVariables, findVariable } from './variables';

const variables = [
  { name: 'userName', value: 'Ana', type: 'text/plain' },
  { name: 'cart', value: '{"items":1}', type: 'application/json' },
];

describe('variáveis', () => {
  it('filtra pelo nome sem diferenciar maiúsculas e ordena', () => {
    expect(filterVariables(variables, '').map((variable) => variable.name)).toEqual(['cart', 'userName']);
    expect(filterVariables(variables, ' USER ').map((variable) => variable.name)).toEqual(['userName']);
  });

  it('encontra a variável mesmo que o servidor mude a caixa do nome', () => {
    expect(findVariable(variables, 'username')?.value).toBe('Ana');
    expect(findVariable(variables, 'user')).toBeUndefined();
  });

  it('indenta JSON e mantém o restante como está', () => {
    expect(displayValue('{"items":1}')).toBe('{\n  "items": 1\n}');
    expect(displayValue('0012')).toBe('0012');
    expect(displayValue('{quebrado')).toBe('{quebrado');
  });
});

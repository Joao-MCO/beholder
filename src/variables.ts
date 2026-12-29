import type { ContextVariable } from '../shared/types';

export function filterVariables(variables: ContextVariable[], search: string): ContextVariable[] {
    const term = search.trim().toLowerCase();
    return variables
        .filter((variable) => variable.name.toLowerCase().includes(term))
        .sort((first, second) => first.name.localeCompare(second.name));
}

export function findVariable(variables: ContextVariable[], name: string): ContextVariable | undefined {
    const wanted = name.toLowerCase();
    return (
        variables.find((variable) => variable.name === name) ??
        variables.find((variable) => variable.name.toLowerCase() === wanted)
    );
}

export function displayValue(value: string): string {
    if (!/^\s*[[{]/.test(value)) return value;
    try {
        return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
        return value;
    }
}

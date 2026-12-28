import { getApplication, summarizeApplication } from './portal';

const SAMPLE_SIZE = 3;

const output = document.getElementById('result')!;

const print = (line: string) => {
    output.textContent += `${line}\n`;
};

async function check() {
    if (window.parent === window) return print('Abra esta página como plugin dentro do portal Blip.');
    const router = summarizeApplication(await getApplication(null));
    print(`Bot atual: ${router.shortName || '(sem nome)'} | modelo: ${router.template || '-'}`);
    print(`Chave recebida: ${router.hasAccessKey ? 'sim' : 'não'}`);
    print(`Sub-bots listados: ${router.children.length}`);
    for (const identity of router.children.slice(0, SAMPLE_SIZE)) {
        const child = summarizeApplication(await getApplication(identity));
        print(`- ${identity}: chave recebida: ${child.hasAccessKey ? 'sim' : 'não'}`);
    }
    print('Fim do diagnóstico.');
}

check().catch((error: Error) => print(`Falhou: ${error.message}`));

(() => {
  const { routerFromPath, isRouterPage, findChildren, listSources, subBotOf, uniqueChildren, activateAll, createSession } =
    globalThis.beholderProbe;
  const portal = createSession(WebSocket);
  const CALL_TIMEOUT_MS = 60000;
  const NAVIGATION_CHECK_MS = 500;
  const DECISION_CHECK_MS = 1000;

  function callBackground(message) {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => settle({ error: 'A extensão não respondeu' }), CALL_TIMEOUT_MS);
      function receive(event) {
        if (event.source !== window || event.data?.type !== 'beholder-answer' || event.data.id !== id) return;
        settle(event.data.response);
      }
      function settle(response) {
        clearTimeout(timer);
        window.removeEventListener('message', receive);
        if (!response || response.error) return reject(new Error(response?.error ?? 'A extensão não respondeu'));
        resolve(response.value);
      }
      window.addEventListener('message', receive);
      window.postMessage({ type: 'beholder-call', id, message }, location.origin);
    });
  }

  async function authorize(router, bots) {
    const id = await callBackground({ type: 'authorize', router, bots });
    let decision = 'pending';
    while (decision === 'pending') {
      await new Promise((resolve) => setTimeout(resolve, DECISION_CHECK_MS));
      decision = await callBackground({ type: 'authorization', id });
    }
    return decision === 'approved';
  }

  const app = {
    authorize,
    hasSession: () => callBackground({ type: 'session' }),
    activate: (router, bot) => callBackground({ type: 'activate', router, bot }),
  };

  async function listChildren(router) {
    for (const source of listSources(router)) {
      const answer = await portal.request(source);
      const children = findChildren(answer.resource);
      if (children.length) return uniqueChildren(children);
    }
    return [];
  }

  const LOGIN_MESSAGE = 'Entre no app Beholder neste navegador e tente de novo.';

  function summarize({ activated, noAccess, failed }) {
    const lines = [`Ativados: ${activated.length}`, `Sem acesso: ${noAccess.length}`, `Falharam: ${failed.length}`];
    const failures = failed.map(({ name, message }) => `${name}: ${message}`);
    return [...lines, ...failures].join('\n');
  }

  function createElement(tag, properties) {
    return Object.assign(document.createElement(tag), properties);
  }

  const SYMBOL_PATH =
    'M381.85 261.65L370.17 279.31L390.22 292.57C392.38 293.99 392.96 296.89 391.54 299.04L365.00 339.18L357.21 334.03L368.89 316.37L348.84 303.11C346.68 301.69 346.09 298.79 347.52 296.64L374.05 256.50ZZM365.02 287.11L357.89 297.89L374.04 308.57L381.17 297.79Z';

  const STYLES = `
    :host { all: initial; }
    [hidden] { display: none !important; }
    .panel { width: 340px; display: flex; flex-direction: column; gap: 8px; padding: 14px; box-sizing: border-box;
      font: 13px/1.45 'Cera Pro', 'Beholder Montserrat', Montserrat, system-ui, sans-serif; color: #f4f4f8; background: #121528;
      border: 1px solid #2a2b4d; border-top: 3px solid #f551b1; border-radius: 12px; box-shadow: 0 12px 32px #0007; }
    .title { display: flex; align-items: center; gap: 10px; font-size: 15px; font-weight: 700; }
    .title svg { width: 22px; height: 22px; }
    .launcher { display: grid; place-items: center; width: 48px; height: 48px; padding: 0; border-radius: 50%;
      background: #121528; border: 2px solid #f551b1; box-shadow: 0 8px 24px #0007; }
    .launcher svg { width: 28px; height: 28px; }
    .minimize { margin-left: auto; width: 28px; height: 28px; padding: 0; line-height: 1; }
    button { font: inherit; font-weight: 600; color: inherit; background: #1b1c36; border: 1px solid #6c6e92;
      border-radius: 8px; padding: 7px 10px; cursor: pointer; }
    button:hover:not(:disabled) { border-color: #f551b1; }
    button:disabled { opacity: .5; cursor: not-allowed; }
    .primary { background: #f551b1; border-color: #f551b1; color: #121528; }
    .primary:hover:not(:disabled) { background: #f56bbc; }
    :focus-visible { outline: 2px solid #faa2d5; outline-offset: 2px; }
    .list { max-height: 40vh; overflow: hidden auto; }
    .list:not(:empty) { border: 1px solid #2a2b4d; border-radius: 8px; padding: 4px; }
    label { display: flex; gap: 8px; align-items: center; padding: 4px 6px; border-radius: 6px; overflow-wrap: anywhere; }
    label:hover { background: #1b1c36; }
    input { accent-color: #f551b1; margin: 0; }
    .output { max-height: 20vh; overflow: auto; white-space: pre-line; color: #b6b8d2; }
  `;

  function createSymbol() {
    const namespace = 'http://www.w3.org/2000/svg';
    const symbol = document.createElementNS(namespace, 'svg');
    const shape = document.createElementNS(namespace, 'path');
    symbol.setAttribute('viewBox', '323.19 251.50 92.68 92.68');
    symbol.setAttribute('aria-hidden', 'true');
    shape.setAttribute('fill', '#F551B1');
    shape.setAttribute('d', SYMBOL_PATH);
    symbol.append(shape);
    return symbol;
  }

  function createIconButton(className, label, content) {
    const button = createElement('button', { className, title: label });
    button.setAttribute('aria-label', label);
    button.append(content);
    return button;
  }

  function createCollapsible(panel) {
    const launcher = createIconButton('launcher', 'Abrir Beholder', createSymbol());
    const minimizeButton = createIconButton('minimize', 'Minimizar', '–');
    const title = createElement('div', { className: 'title' });
    title.append(createSymbol(), 'Beholder', minimizeButton);
    panel.prepend(title);
    const setOpen = (isOpen) => {
      panel.hidden = !isOpen;
      launcher.hidden = isOpen;
      launcher.setAttribute('aria-expanded', String(isOpen));
    };
    launcher.addEventListener('click', () => {
      setOpen(true);
      minimizeButton.focus();
    });
    minimizeButton.addEventListener('click', () => {
      setOpen(false);
      launcher.focus();
    });
    setOpen(false);
    return [launcher, panel];
  }

  function mountPanel(elements) {
    const host = createElement('div');
    host.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483647';
    const shadow = host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    shadow.adoptedStyleSheets = [sheet];
    shadow.append(...elements);
    document.body.append(host);
    return host;
  }

  function createOption(child, index) {
    const { botId, name } = subBotOf(child);
    const label = createElement('label');
    label.append(createElement('input', { type: 'checkbox', value: String(index) }), ` ${name} (${botId})`);
    return label;
  }

  window.addEventListener('DOMContentLoaded', () => {
    const panel = createElement('div', { className: 'panel' });
    const loadButton = createElement('button', { textContent: 'Listar sub-bots' });
    const selectAllButton = createElement('button', { textContent: 'Marcar todos', hidden: true });
    const list = createElement('div', { className: 'list' });
    const activateButton = createElement('button', { textContent: 'Ativar marcados', disabled: true, className: 'primary' });
    const output = createElement('div', { className: 'output' });
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', 'Sub-bots');
    output.setAttribute('role', 'status');
    let router = '';
    let children = [];

    const checkboxes = () => [...list.querySelectorAll('input')];
    const chosenChildren = () => checkboxes().filter((box) => box.checked).map((box) => children[Number(box.value)]);
    const refreshActivateButton = () => {
      activateButton.disabled = !chosenChildren().length;
    };

    async function load() {
      router = routerFromPath(location.pathname);
      if (!router) return 'Abra a página de um roteador.';
      output.textContent = 'Buscando a lista…';
      children = await listChildren(router);
      list.replaceChildren(...children.map(createOption));
      selectAllButton.hidden = !children.length;
      return children.length ? `Sub-bots na lista: ${children.length}` : 'Lista de sub-bots: não encontrada.';
    }

    async function activateChosen() {
      const chosen = chosenChildren();
      output.textContent = 'Confirme na janela da extensão…';
      const onProgress = (done, total) => {
        output.textContent = `Ativando… ${done} de ${total}`;
      };
      const result = await activateAll({ children: chosen, router, portal, app, onProgress });
      if (result.status === 'denied') return 'Ativação cancelada.';
      return result.status === 'login' ? LOGIN_MESSAGE : summarize(result);
    }

    function onClick(button, run) {
      button.addEventListener('click', async () => {
        button.disabled = true;
        output.textContent = await run().catch((error) => error.message);
        button.disabled = false;
        refreshActivateButton();
      });
    }

    onClick(loadButton, load);
    onClick(activateButton, activateChosen);
    selectAllButton.addEventListener('click', () => {
      for (const box of checkboxes()) box.checked = true;
      refreshActivateButton();
    });
    list.addEventListener('change', refreshActivateButton);
    panel.append(loadButton, selectAllButton, list, activateButton, output);
    const host = mountPanel(createCollapsible(panel));
    const showOnlyOnRouterPage = () => {
      host.style.display = isRouterPage(location.pathname) ? 'block' : 'none';
    };
    showOnlyOnRouterPage();
    window.setInterval(showOnlyOnRouterPage, NAVIGATION_CHECK_MS);
  });
})();

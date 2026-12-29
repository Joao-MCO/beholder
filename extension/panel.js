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

  function createElement(tag, properties, style = '') {
    const element = Object.assign(document.createElement(tag), properties);
    element.style.cssText = style;
    return element;
  }

  function createOption(child, index) {
    const { botId, name } = subBotOf(child);
    const label = createElement('label', {}, 'display:block;white-space:nowrap');
    label.append(createElement('input', { type: 'checkbox', value: String(index) }), ` ${name} (${botId})`);
    return label;
  }

  window.addEventListener('DOMContentLoaded', () => {
    const panel = createElement(
      'div',
      {},
      'position:fixed;left:16px;bottom:16px;z-index:2147483647;background:#111;color:#fff;padding:12px;border-radius:8px;font:14px sans-serif;width:320px;display:flex;flex-direction:column;gap:8px',
    );
    const loadButton = createElement('button', { textContent: 'Listar sub-bots' });
    const selectAllButton = createElement('button', { textContent: 'Marcar todos', hidden: true });
    const list = createElement('div', {}, 'max-height:40vh;overflow:auto');
    const activateButton = createElement('button', { textContent: 'Ativar marcados', disabled: true });
    const output = createElement('div', {}, 'max-height:20vh;overflow:auto;white-space:pre-line');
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
    document.body.append(panel);
    const showOnlyOnRouterPage = () => {
      panel.style.display = isRouterPage(location.pathname) ? 'flex' : 'none';
    };
    showOnlyOnRouterPage();
    window.setInterval(showOnlyOnRouterPage, NAVIGATION_CHECK_MS);
  });
})();

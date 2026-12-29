(() => {
  const PORTAL = 'postmaster@portal.blip.ai';
  const TIMEOUT_MS = 8000;
  const BATCH_SIZE = 5;

  function parseJson(data) {
    try {
      return JSON.parse(data);
    } catch {
      return undefined;
    }
  }

  function authorizationKey(shortName, accessKey) {
    return `Key ${btoa(`${shortName}:${atob(accessKey)}`)}`;
  }

  function routerFromPath(pathname) {
    return /\/application\/detail\/([^/]+)/.exec(pathname)?.[1] ?? '';
  }

  function isRouterPage(pathname) {
    return /^\/application\/detail\/[^/]+\/template\/master\/?$/.test(pathname);
  }

  function findChildren(value, depth = 0) {
    if (depth > 6) return [];
    if (typeof value === 'string') return /^\s*[{[]/.test(value) ? findChildren(parseJson(value), depth + 1) : [];
    if (!value || typeof value !== 'object') return [];
    const children = Array.isArray(value.children)
      ? value.children.filter((child) => child?.shortName || child?.identity)
      : [];
    if (children.length) return children;
    for (const nested of Object.values(value)) {
      const found = findChildren(nested, depth + 1);
      if (found.length) return found;
    }
    return [];
  }

  function listSources(router) {
    return ['/configuration/caller', '/configuration'].map((path) => ({
      method: 'get',
      to: 'postmaster@configurations.msging.net',
      uri: `lime://${router}@msging.net${path}`,
    }));
  }

  function shortNameOf(child) {
    return child.shortName || String(child.identity).split('@')[0];
  }

  function applicationRequest(child) {
    return { method: 'get', uri: `/applications/${child.identity || `${child.shortName}@msging.net`}` };
  }

  function subBotOf(child) {
    const botId = shortNameOf(child);
    return { botId, name: String(child.longName || botId).slice(0, 100), tenant: child.tenantId || '' };
  }

  function needsConfirmation(child) {
    const { botId, name } = subBotOf(child);
    return /prd/i.test(`${botId} ${name}`);
  }

  function uniqueChildren(children) {
    return [...new Map(children.map((child) => [shortNameOf(child), child])).values()];
  }

  async function activateOne({ child, router, portal, app }) {
    const { name } = subBotOf(child);
    try {
      const answer = await portal.request(applicationRequest(child));
      const accessKey = answer?.resource?.accessKey;
      if (!accessKey) return { name, status: 'noAccess' };
      const bot = subBotOf(child);
      await app.activate(router, { ...bot, authorizationKey: authorizationKey(bot.botId, accessKey) });
      return { name, status: 'activated' };
    } catch (error) {
      return { name, status: 'failed', message: error.message };
    }
  }

  async function activateAll({ children, router, portal, app, onProgress }) {
    if (!(await app.hasSession())) return { status: 'login' };
    if (!(await app.authorize(router, children.map(subBotOf)))) return { status: 'denied' };
    const outcomes = [];
    for (let start = 0; start < children.length; start += BATCH_SIZE) {
      const batch = children.slice(start, start + BATCH_SIZE);
      outcomes.push(...(await Promise.all(batch.map((child) => activateOne({ child, router, portal, app })))));
      onProgress?.(outcomes.length, children.length);
    }
    const withStatus = (status) => outcomes.filter((outcome) => outcome.status === status);
    return {
      status: 'done',
      activated: withStatus('activated').map(({ name }) => name),
      noAccess: withStatus('noAccess').map(({ name }) => name),
      failed: withStatus('failed').map(({ name, message }) => ({ name, message })),
    };
  }

  function createSession(SocketClass) {
    const nativeSend = SocketClass.prototype.send;
    const pending = new Map();
    const listening = new WeakSet();
    let portalSocket;

    function settle(event) {
      const message = parseJson(event.data);
      if (!message?.status || !pending.has(message.id)) return;
      pending.get(message.id)(message);
      pending.delete(message.id);
    }

    SocketClass.prototype.send = function send(data) {
      // eslint-disable-next-line @typescript-eslint/no-this-alias -- é preciso guardar a instância interceptada
      if (parseJson(data)?.to === PORTAL) portalSocket = this;
      return nativeSend.call(this, data);
    };

    function request(command) {
      const socket = portalSocket;
      if (!socket) return Promise.reject(new Error('Conexão do portal ainda não vista. Recarregue a página.'));
      if (!listening.has(socket)) {
        listening.add(socket);
        socket.addEventListener('message', settle);
      }
      const id = crypto.randomUUID();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error('O portal não respondeu'));
        }, TIMEOUT_MS);
        pending.set(id, (message) => {
          clearTimeout(timer);
          resolve(message);
        });
        nativeSend.call(socket, JSON.stringify({ id, to: PORTAL, ...command }));
      });
    }

    return { request };
  }

  globalThis.beholderProbe = { authorizationKey, routerFromPath, isRouterPage, findChildren, listSources, shortNameOf, applicationRequest, subBotOf, needsConfirmation, uniqueChildren, activateAll, createSession };
})();

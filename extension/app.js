(() => {
  const PORTAL_HOST = /^[a-z0-9-]+\.blip\.ai$/;
  const LISTED_FIELDS = ['botId', 'name', 'tenant'];
  const BOT_FIELDS = [...LISTED_FIELDS, 'authorizationKey'];
  const MAX_LISTED_BOTS = 500;

  function createApp(fetcher, baseUrl) {
    async function call(method, path, body) {
      const response = await fetcher(`${baseUrl}/api/${path}`, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const content = await response.json().catch(() => undefined);
      return { ok: response.ok, status: response.status, content };
    }

    function assertOk({ ok, status, content }) {
      if (!ok) throw new Error(content?.error ?? `O Beholder respondeu ${status}`);
      return content;
    }

    async function hasSession() {
      const response = await call('GET', 'session');
      if (response.status === 401) return false;
      assertOk(response);
      return true;
    }

    async function listBots() {
      return assertOk(await call('GET', 'bots'));
    }

    async function register(router, bot, registeredName) {
      const registration = { ...bot, routerId: router };
      const created = await call('POST', 'bots', registration);
      if (created.status !== 409) return assertOk(created);
      if (registeredName === undefined) {
        throw new Error(`${bot.botId} já está cadastrado. Liste os sub-bots e confirme de novo`);
      }
      const update = { ...registration, name: registeredName };
      return assertOk(await call('PUT', `bots?bot=${encodeURIComponent(bot.botId)}`, update));
    }

    async function activate(router, bot, registeredName) {
      await register(router, bot, registeredName);
      const request = { enabled: true, bots: [bot.botId] };
      const [result] = assertOk(await call('POST', `tracing?router=${encodeURIComponent(router)}`, request));
      if (result.error) throw new Error(result.error);
      if (!result.working || !result.published) throw new Error('O Blip não confirmou a ativação');
    }

    return { hasSession, listBots, activate };
  }

  function isPortalSender(url) {
    if (!url) return false;
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && PORTAL_HOST.test(hostname);
  }

  const hasStringFields = (bot, fields) => fields.every((field) => typeof bot?.[field] === 'string');

  function isValidMessage(message) {
    if (message?.type === 'session') return true;
    if (message?.type === 'authorization') return typeof message.id === 'string';
    if (typeof message?.router !== 'string') return false;
    if (message.type === 'activate') return hasStringFields(message.bot, BOT_FIELDS);
    if (message.type !== 'authorize' || !Array.isArray(message.bots)) return false;
    const isWithinLimit = message.bots.length > 0 && message.bots.length <= MAX_LISTED_BOTS;
    return isWithinLimit && message.bots.every((bot) => hasStringFields(bot, LISTED_FIELDS));
  }

  globalThis.beholderApp = { createApp, isPortalSender, isValidMessage };
})();

(() => {
  const PORTAL_HOST = /^[a-z0-9-]+\.blip\.ai$/;
  const BOT_FIELDS = ['botId', 'name', 'tenant', 'authorizationKey'];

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

    async function register(router, bot) {
      const registration = { ...bot, routerId: router };
      const created = await call('POST', 'bots', registration);
      if (created.status !== 409) return assertOk(created);
      return assertOk(await call('PUT', `bots?bot=${encodeURIComponent(bot.botId)}`, registration));
    }

    async function activate(router, bot) {
      await register(router, bot);
      const request = { enabled: true, bots: [bot.botId] };
      const [result] = assertOk(await call('POST', `tracing?router=${encodeURIComponent(router)}`, request));
      if (result.error) throw new Error(result.error);
      if (!result.working || !result.published) throw new Error('O Blip não confirmou a ativação');
    }

    return { hasSession, activate };
  }

  function isPortalSender(url) {
    if (!url) return false;
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && PORTAL_HOST.test(hostname);
  }

  function isValidMessage(message) {
    if (message?.type === 'session') return true;
    if (message?.type !== 'activate') return false;
    return typeof message.router === 'string' && BOT_FIELDS.every((field) => typeof message.bot?.[field] === 'string');
  }

  globalThis.beholderApp = { createApp, isPortalSender, isValidMessage };
})();

importScripts('app.js');

const { createApp, isPortalSender, isValidMessage } = globalThis.beholderApp;
const app = createApp((url, init) => fetch(url, init), 'https://beholder-plum.vercel.app');

const APPROVAL_MS = 10 * 60_000;
const NOT_CONFIRMED = 'Ativação não confirmada';

const storage = chrome.storage.session;
const busyKeys = new Set();
const requestKey = (id) => `request:${id}`;
const approvalKey = (tabId, botId) => `approval:${tabId}:${botId}`;
const read = async (key) => (await storage.get(key))[key];

async function exclusively(key, message, run) {
  if (busyKeys.has(key)) throw new Error(message);
  busyKeys.add(key);
  try {
    return await run();
  } finally {
    busyKeys.delete(key);
  }
}

async function pendingRequests() {
  const stored = await storage.get(null);
  return Object.entries(stored).filter(([key, item]) => key.startsWith('request:') && item.decision === 'pending');
}

function authorize(tabId, { router, bots }) {
  const alreadyOpen = 'Já há uma confirmação aberta';
  return exclusively(`authorize:${tabId}`, alreadyOpen, async () => {
    const pending = await pendingRequests();
    if (pending.some(([, request]) => request.tabId === tabId)) throw new Error(alreadyOpen);
    const id = crypto.randomUUID();
    const registered = await app.listBots();
    const listed = bots.map(({ botId, name, tenant }) => {
      const current = registered.find((candidate) => candidate.botId === botId);
      if (!current) return { botId, name, tenant };
      const { name: currentName, routerId, tenant: currentTenant, environment } = current;
      const existing = { name: currentName, routerId, tenant: currentTenant, environment };
      return { botId, name, tenant, existing };
    });
    const request = { tabId, router, bots: listed, decision: 'pending' };
    await storage.set({ [requestKey(id)]: request });
    const url = chrome.runtime.getURL(`confirm.html?id=${id}`);
    const openWindow = chrome.windows.create({ url, type: 'popup', width: 480, height: 600 });
    const { id: windowId } = await openWindow.catch(async (error) => {
      await storage.remove(requestKey(id));
      throw error;
    });
    await storage.set({ [requestKey(id)]: { ...request, windowId } });
    return id;
  });
}

async function decide({ id, approved }) {
  const request = await read(requestKey(id));
  if (request?.decision !== 'pending') throw new Error('Pedido já encerrado');
  const isApproved = approved === true;
  if (isApproved) {
    const expiresAt = Date.now() + APPROVAL_MS;
    const approvals = request.bots.map(({ botId, tenant, existing }) => [
      approvalKey(request.tabId, botId),
      { router: request.router, tenant, expiresAt, registeredName: existing?.name },
    ]);
    await storage.set(Object.fromEntries(approvals));
  }
  await storage.set({ [requestKey(id)]: { ...request, decision: isApproved ? 'approved' : 'denied' } });
}

function consumeApproval(tabId, router, bot) {
  const key = approvalKey(tabId, bot.botId);
  return exclusively(key, NOT_CONFIRMED, async () => {
    const approval = await read(key);
    const isApproved = approval?.router === router && approval.tenant === bot.tenant && approval.expiresAt > Date.now();
    if (!isApproved) throw new Error(NOT_CONFIRMED);
    await storage.remove(key);
    return approval;
  });
}

async function answerPortal(message, tabId) {
  if (message.type === 'session') return { value: await app.hasSession() };
  if (message.type === 'authorize') return { value: await authorize(tabId, message) };
  if (message.type === 'authorization') {
    const request = await read(requestKey(message.id));
    return { value: request?.tabId === tabId ? request.decision : 'denied' };
  }
  const { registeredName } = await consumeApproval(tabId, message.router, message.bot);
  await app.activate(message.router, message.bot, registeredName);
  return { value: true };
}

async function answerConfirmation(message) {
  if (message.type === 'decide') {
    await decide(message);
    return { value: true };
  }
  const request = await read(requestKey(message.id));
  if (request?.decision !== 'pending') throw new Error('Pedido já encerrado');
  return { value: { router: request.router, bots: request.bots } };
}

function route(message, sender) {
  if (sender.id !== chrome.runtime.id) return undefined;
  const isConfirmationPage = sender.url?.split('?')[0] === chrome.runtime.getURL('confirm.html');
  if (isConfirmationPage) {
    return ['describe', 'decide'].includes(message?.type) ? answerConfirmation(message) : undefined;
  }
  const isFromPortal = isPortalSender(sender.url) && sender.tab && isValidMessage(message);
  return isFromPortal ? answerPortal(message, sender.tab.id) : undefined;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const answer = route(message, sender);
  if (!answer) {
    reply({ error: 'Mensagem recusada' });
    return false;
  }
  answer.then(reply, (error) => reply({ error: error.message }));
  return true;
});

chrome.windows.onRemoved.addListener(async (windowId) => {
  for (const [key, request] of await pendingRequests()) {
    if (request.windowId === windowId) await storage.set({ [key]: { ...request, decision: 'denied' } });
  }
});

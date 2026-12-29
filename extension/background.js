importScripts('app.js');

const { createApp, isPortalSender, isValidMessage } = globalThis.beholderApp;
const app = createApp((url, init) => fetch(url, init), 'https://beholder-plum.vercel.app');

async function answer(message) {
  if (message.type === 'session') return { value: await app.hasSession() };
  await app.activate(message.router, message.bot);
  return { value: true };
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const isTrusted = sender.id === chrome.runtime.id && isPortalSender(sender.url) && isValidMessage(message);
  if (!isTrusted) {
    reply({ error: 'Mensagem recusada' });
    return false;
  }
  answer(message).then(reply, (error) => reply({ error: error.message }));
  return true;
});

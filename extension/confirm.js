(async () => {
  const { needsConfirmation } = globalThis.beholderProbe;
  const id = new URLSearchParams(location.search).get('id');
  const element = (name) => document.getElementById(name);

  async function decide(approved) {
    await chrome.runtime.sendMessage({ type: 'decide', id, approved });
    window.close();
  }

  element('approve').addEventListener('click', () => decide(true));
  element('cancel').addEventListener('click', () => decide(false));

  const { value, error } = await chrome.runtime.sendMessage({ type: 'describe', id });
  if (error) {
    element('summary').textContent = error;
    return;
  }
  element('summary').textContent = `Roteador ${value.router}: ${value.bots.length} bot(s)`;
  for (const { botId, name, tenant } of value.bots) {
    const item = document.createElement('li');
    item.textContent = `${name} (${botId}${tenant ? `, ${tenant}` : ''})`;
    element('bots').append(item);
  }
  const productionCount = value.bots.filter(({ botId, name }) =>
    needsConfirmation({ shortName: botId, longName: name }),
  ).length;
  if (productionCount) {
    element('production').textContent = `${productionCount} parecem ser de produção.`;
    element('production').hidden = false;
  }
  element('approve').disabled = false;
})();

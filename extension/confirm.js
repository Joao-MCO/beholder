(async () => {
  const { needsConfirmation } = globalThis.beholderProbe;
  const id = new URLSearchParams(location.search).get('id');
  const element = (name) => document.getElementById(name);

  async function decide(approved) {
    await chrome.runtime.sendMessage({ type: 'decide', id, approved });
    window.close();
  }

  function describeUpdate({ name, tenant, existing }, router) {
    if (!existing) return '';
    const changes = ['será atualizado'];
    if (existing.name !== name) changes.push(`mantém o nome "${existing.name}"`);
    if (existing.routerId !== router) changes.push(`roteador atual: ${existing.routerId ?? 'nenhum'}`);
    if (existing.tenant !== tenant) changes.push(`tenant atual: ${existing.tenant || 'nenhum'}`);
    return `: ${changes.join(', ')}`;
  }

  function isProduction({ botId, name, existing }) {
    if (existing?.environment) return existing.environment === 'production';
    return needsConfirmation({ shortName: botId, longName: name });
  }

  element('approve').addEventListener('click', () => decide(true));
  element('cancel').addEventListener('click', () => decide(false));

  const { value, error } = await chrome.runtime.sendMessage({ type: 'describe', id });
  if (error) {
    element('summary').textContent = error;
    return;
  }
  element('summary').textContent = `Roteador ${value.router}: ${value.bots.length} bot(s)`;
  for (const bot of value.bots) {
    const { botId, name, tenant } = bot;
    const item = document.createElement('li');
    item.textContent = `${name} (${botId}${tenant ? `, ${tenant}` : ''})${describeUpdate(bot, value.router)}`;
    element('bots').append(item);
  }
  const productionCount = value.bots.filter(isProduction).length;
  if (productionCount) {
    element('production').textContent = `${productionCount} parecem ser de produção.`;
    element('production').hidden = false;
  }
  element('approve').disabled = false;
})();

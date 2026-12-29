window.addEventListener('message', (event) => {
  if (event.source !== window || event.data?.type !== 'beholder-call') return;
  const { id, message } = event.data;
  chrome.runtime.sendMessage(message, (response) => {
    window.postMessage({ type: 'beholder-answer', id, response }, location.origin);
  });
});

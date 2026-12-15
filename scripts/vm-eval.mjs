#!/usr/bin/env node
// vm-eval.mjs EXPRESSION: run JavaScript in the kiosk page of the test machine
// and print the result. It needs the debug port: ssh -L 9222:127.0.0.1:9222.
const tabs = await (await fetch('http://127.0.0.1:9222/json')).json();
const prefix = process.env.TAB_URL || 'http://127.0.0.1:8080/';
const tab = tabs.find((t) => t.url.startsWith(prefix) && t.type === 'page');
if (!tab) throw new Error('the kiosk page is not open');
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: process.argv[2], returnByValue: true, awaitPromise: true } }));
socket.onmessage = (message) => {
  const reply = JSON.parse(message.data);
  if (reply.id !== 1) return;
  const result = reply.result.exceptionDetails ? reply.result.exceptionDetails : reply.result.result.value;
  console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 1));
  socket.close();
};

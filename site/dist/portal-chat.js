// Staff chat (team and one-to-one, with photos and files) and one-to-one voice or video calls.
// Calls go directly between the two browsers (WebRTC). Their set-up messages travel through the
// same chat table, so only the two people in the conversation can read them.
import { el, button } from './supabase.js';
import { upload, fetchFile, download } from './files.js';

const BUCKET = 'staff-chat';
const MAX = 50 * 1024 * 1024; // the bucket's own limit
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
const RING_MS = 45000;

let tools = null; // { db, token(), me(), run }
let timers = [];
let call = null; // the call in progress or ringing
const seen = new Set(); // call messages already handled
let firstCheck = true;
const images = new Map(); // storage path -> object URL

const roomFor = (other) => (other ? 'dm:' + [tools.me(), other].sort().join('|') : 'team');
const peerIn = (room) => room.slice(3).split('|').find((e) => e !== tools.me());
const shortName = (email) => email.split('@')[0];
const clock = (d) => new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const parse = (text) => { try { return JSON.parse(text) || {}; } catch { return {}; } };

const post = (room, fields) => tools.db('staff_messages', {
  method: 'POST', prefer: 'return=minimal', body: { room, sender: tools.me(), ...fields },
});
const signal = (room, data) => post(room, { kind: 'call', body: JSON.stringify(data) });

/* Online status and incoming calls: run while the portal is open, whichever tab is showing. */
async function beat() {
  await tools.db('staff_presence?on_conflict=email', {
    method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: { email: tools.me(), last_seen: new Date().toISOString() },
  });
}

async function checkCalls() {
  const rows = await tools.db('staff_messages?select=id,room,sender,body,created_at&kind=eq.call&room=like.dm*&order=created_at.desc&limit=30');
  const ended = new Set(rows.map((r) => parse(r.body)).filter((d) => d.t === 'end' || d.t === 'answer').map((d) => d.id));
  for (const row of rows.reverse()) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    if (row.sender === tools.me()) continue;
    const data = parse(row.body);
    if (data.t === 'offer') {
      const old = Date.now() - new Date(row.created_at).getTime() > RING_MS;
      if (ended.has(data.id) || (firstCheck && old)) continue;
      if (call) await signal(row.room, { t: 'end', id: data.id });
      else ring(row.room, row.sender, data);
    } else if (call && data.id === call.id) {
      if (data.t === 'answer' && call.outgoing) await call.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
      if (data.t === 'end') closeCall();
    }
  }
  firstCheck = false;
}

export function startChat(options) {
  stopChat();
  tools = options;
  firstCheck = true;
  const quietly = (job) => () => job().catch(() => {});
  for (const [job, ms] of [[beat, 30000], [checkCalls, 3000]]) {
    quietly(job)();
    timers.push(setInterval(quietly(job), ms));
  }
}

export function stopChat() {
  timers.forEach(clearInterval);
  timers = [];
  if (call) hangUp();
  seen.clear();
}

/* Calls */
function callScreen(title, video) {
  const status = el('p', { role: 'status' });
  const remote = el('video', { autoplay: true, playsInline: true, className: 'call-remote' });
  const local = el('video', { autoplay: true, playsInline: true, muted: true, className: 'call-local' });
  const actions = el('div', { className: 'row call-actions' });
  const box = el('div', { className: video ? 'call-box' : 'call-box voice' }, el('h2', {}, title), status, remote, local, actions);
  const node = el('div', { className: 'call-overlay', role: 'dialog', ariaLabel: title }, box);
  document.body.append(node);
  return { node, status, remote, local, actions };
}

// Gets the microphone (and camera) and prepares the connection.
async function connect(current) {
  try {
    current.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: current.video });
  } catch {
    throw new Error(current.video ? 'Allow the camera and microphone to make a video call.' : 'Allow the microphone to make a call.');
  }
  if (call !== current) { current.stream.getTracks().forEach((t) => t.stop()); return false; }
  const pc = new RTCPeerConnection({ iceServers: ICE });
  current.pc = pc;
  current.stream.getTracks().forEach((t) => pc.addTrack(t, current.stream));
  current.ui.local.srcObject = current.stream;
  pc.ontrack = (e) => { current.ui.remote.srcObject = e.streams[0]; };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') { clearTimeout(current.timeout); current.ui.status.textContent = 'Connected'; }
    if (pc.connectionState === 'failed') current.ui.status.textContent = 'Could not connect. This network may block direct calls.';
  };
  return true;
}

// Waits until the connection details are complete, so one message carries them all.
const gathered = (pc) => new Promise((done) => {
  if (pc.iceGatheringState === 'complete') { done(); return; }
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') done(); });
  setTimeout(done, 3000);
});

function controls(current) {
  const toggle = (label, offLabel, tracks) => button(label, (e) => {
    const list = tracks();
    list.forEach((t) => { t.enabled = !t.enabled; });
    e.currentTarget.textContent = list.some((t) => !t.enabled) ? offLabel : label;
  }, 'btn ghost');
  current.ui.actions.replaceChildren(
    toggle('Mute', 'Unmute', () => current.stream?.getAudioTracks() || []),
    current.video ? toggle('Camera off', 'Camera on', () => current.stream?.getVideoTracks() || []) : '',
    button('Hang up', hangUp, 'btn danger'));
}

async function startCall(other, video) {
  if (call) return;
  const current = { id: crypto.randomUUID(), room: roomFor(other), video, outgoing: true };
  call = current;
  current.ui = callScreen(`${video ? 'Video' : 'Voice'} call with ${shortName(other)}`, video);
  current.ui.status.textContent = 'Calling…';
  controls(current);
  try {
    if (!await connect(current)) return;
    await current.pc.setLocalDescription(await current.pc.createOffer());
    await gathered(current.pc);
    if (call !== current) return;
    await signal(current.room, { t: 'offer', id: current.id, video, sdp: current.pc.localDescription.sdp });
    current.timeout = setTimeout(() => { if (call === current) { hangUp(); tools.run(async () => { throw new Error('No answer.'); }); } }, RING_MS);
  } catch (e) {
    if (call === current) closeCall();
    throw e;
  }
}

function ring(room, from, offer) {
  const current = { id: offer.id, room, video: Boolean(offer.video), outgoing: false };
  call = current;
  current.ui = callScreen(`${shortName(from)} is calling`, current.video);
  current.ui.status.textContent = current.video ? 'Incoming video call' : 'Incoming voice call';
  current.ui.actions.replaceChildren(
    button('Accept', () => tools.run(async () => {
      controls(current);
      current.ui.status.textContent = 'Connecting…';
      try {
        if (!await connect(current)) return;
        await current.pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
        await current.pc.setLocalDescription(await current.pc.createAnswer());
        await gathered(current.pc);
        if (call === current) await signal(room, { t: 'answer', id: current.id, sdp: current.pc.localDescription.sdp });
      } catch (e) {
        if (call === current) hangUp();
        throw e;
      }
    })),
    button('Decline', hangUp, 'btn danger'));
  current.timeout = setTimeout(() => { if (call === current) closeCall(); }, RING_MS);
}

function closeCall() {
  const current = call;
  if (!current) return;
  call = null;
  clearTimeout(current.timeout);
  current.stream?.getTracks().forEach((t) => t.stop());
  current.pc?.close();
  current.ui.node.remove();
}

function hangUp() {
  const current = call;
  if (!current) return;
  signal(current.room, { t: 'end', id: current.id }).catch(() => {});
  closeCall();
}

/* Messages */
function attachment(m) {
  const name = m.name || 'file';
  const save = () => tools.run(async () => download(await tools.token(), m.media, BUCKET, name));
  if (m.kind !== 'image') return button(`⬇ ${name}${m.size ? ` (${Math.max(1, Math.round(m.size / 1024))} KB)` : ''}`, save, 'textlink');
  const img = el('img', { alt: name, className: 'chat-img', title: 'Click to download', onclick: save });
  (async () => {
    if (!images.has(m.media)) images.set(m.media, URL.createObjectURL(await fetchFile(await tools.token(), m.media, BUCKET)));
    img.src = images.get(m.media);
  })().catch(() => { img.replaceWith(button('⬇ ' + name, save, 'textlink')); });
  return img;
}

function bubble(m) {
  const mine = m.sender === tools.me();
  let content = m.body;
  if (m.kind === 'call') {
    const data = parse(m.body);
    if (data.t && data.t !== 'offer') return null; // set-up messages are not shown
    content = data.video ? '📹 Video call' : '📞 Voice call';
  } else if (m.kind !== 'text') {
    content = m.media ? attachment(m) : `[${m.kind}]`;
  }
  return el('div', { className: mine ? 'msg mine' : 'msg' },
    mine ? '' : el('b', {}, shortName(m.sender)),
    el('div', { className: 'pre' }, content),
    el('small', {}, clock(m.created_at)));
}

// Draws the chat tab into box. Returns once the first messages are shown.
export async function chatView(box, onTimer) {
  const people = await tools.db('staff_presence?select=email,last_seen');
  let other = null; // null means the whole team
  let drawn = new Set();
  let version = 0;

  const list = el('aside', { className: 'chat-people', ariaLabel: 'Conversations' });
  const head = el('div', { className: 'chat-head' });
  const history = el('div', { className: 'chat-log', ariaLive: 'polite' });
  const text = el('textarea', { rows: 1, maxLength: 1000, placeholder: 'Write a message', ariaLabel: 'Message' });
  const picker = el('input', { type: 'file', hidden: true });
  const attach = button('📎 Photo or file', () => picker.click(), 'btn ghost');
  const form = el('form', { className: 'chat-send' }, attach, picker, text, el('button', { className: 'btn' }, 'Send'));

  const online = (p) => Date.now() - new Date(p.last_seen).getTime() < 90000;

  const refresh = async () => {
    const mine = version;
    const rows = await tools.db(`staff_messages?select=id,sender,body,kind,media,name,size,created_at&room=eq.${encodeURIComponent(roomFor(other))}&order=created_at.desc&limit=100`);
    if (mine !== version) return; // the conversation was changed meanwhile
    const fresh = rows.reverse().filter((m) => !drawn.has(m.id));
    if (!fresh.length && drawn.size) return;
    const atEnd = !drawn.size || history.scrollHeight - history.scrollTop - history.clientHeight < 60;
    if (!drawn.size) history.replaceChildren();
    fresh.forEach((m) => { drawn.add(m.id); const node = bubble(m); if (node) history.append(node); });
    if (!rows.length) history.replaceChildren(el('p', { className: 'chat-empty' }, 'No messages yet. Say salam.'));
    if (atEnd) history.scrollTop = history.scrollHeight;
  };

  const open = async (email) => {
    if (other !== email) text.value = '';
    other = email;
    version += 1;
    drawn = new Set();
    history.replaceChildren(el('p', { className: 'chat-empty' }, 'Loading…'));
    list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.email === (email || ''))));
    head.replaceChildren(
      el('b', {}, email ? shortName(email) : 'Whole team'),
      email ? el('span', { className: 'row' },
        button('📞 Voice call', () => tools.run(() => startCall(email, false)), 'btn ghost'),
        button('📹 Video call', () => tools.run(() => startCall(email, true)), 'btn ghost'))
        : el('span', { className: 'note' }, 'To call someone, open their name.'));
    await refresh();
  };

  const person = (email, label, dot) => {
    const b = button(label, () => tools.run(() => open(email)), 'chat-person');
    b.dataset.email = email || '';
    if (dot !== null) b.prepend(el('i', { className: dot ? 'dot on' : 'dot', title: dot ? 'Online' : 'Offline' }));
    return b;
  };
  const colleagues = people.filter((p) => p.email !== tools.me());
  list.append(person(null, 'Whole team', null),
    ...colleagues.map((p) => person(p.email, shortName(p.email), online(p))),
    colleagues.length ? '' : el('p', { className: 'note' }, 'Colleagues appear here after they sign in to the portal.'));

  const send = async () => {
    const body = text.value.trim();
    if (!body) return;
    await post(roomFor(other), { kind: 'text', body });
    text.value = '';
    history.scrollTop = history.scrollHeight;
    await refresh();
  };
  let sending = false;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    sending = true;
    await tools.run(send);
    sending = false;
  };
  text.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } };

  const sendFile = async (file) => {
    if (!file) return;
    if (file.size > MAX) throw new Error('The file must be 50 MB or smaller.');
    attach.disabled = true;
    attach.textContent = 'Uploading…';
    try {
      const ext = (file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1] || 'bin').toLowerCase();
      const path = `chat/${crypto.randomUUID()}.${ext}`;
      const room = roomFor(other);
      await upload(await tools.token(), path, file, BUCKET);
      const kind = /^image\/(jpeg|png|webp|gif)$/.test(file.type) ? 'image' : file.type.startsWith('video/') ? 'video' : 'file';
      await post(room, { kind, body: '', media: path, name: file.name.slice(0, 120), size: file.size });
      await refresh();
    } finally {
      attach.disabled = false;
      attach.textContent = '📎 Photo or file';
    }
  };
  picker.onchange = () => tools.run(async () => { const [file] = picker.files; picker.value = ''; await sendFile(file); });
  // Pasting a screenshot sends it.
  text.onpaste = (e) => { const [file] = e.clipboardData.files; if (file) { e.preventDefault(); tools.run(() => sendFile(file)); } };

  box.replaceChildren(el('div', { className: 'chat-app' }, list, el('section', { className: 'chat-main' }, head, history, form)));
  await open(null);
  if (history.isConnected) {
    history.scrollTop = history.scrollHeight;
    onTimer(setInterval(() => { if (history.isConnected) refresh().catch(() => {}); }, 4000));
  }
}

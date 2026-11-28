// Client minimal pour OBS (protocole obs-websocket 5, intégré à OBS depuis la version 28).
// Il tourne DANS LE NAVIGATEUR du streamer et parle directement à OBS sur son ordinateur :
// le mot de passe d'OBS ne passe jamais par le site ni par le serveur.
//
// Protocole : Hello (op 0) → Identify (op 1, avec la réponse au défi si OBS a un mot de passe)
// → Identified (op 2) → Request (op 6) / RequestResponse (op 7).

const OP = { HELLO: 0, IDENTIFY: 1, IDENTIFIED: 2, REQUEST: 6, RESPONSE: 7 };
const MEDIA_RESTART = 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART';
// Sources qu'on peut déclencher : « Source Média » (ffmpeg_source) et « Source VLC »
const PLAYABLE_KINDS = ['ffmpeg_source', 'vlc_source'];

// SHA-256 puis base64 (Web Crypto : disponible sur https et sur localhost)
async function sha256b64(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  let bin = '';
  new Uint8Array(digest).forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin);
}

// Réponse au défi d'OBS : secret = base64(sha256(mot de passe + salt)), puis base64(sha256(secret + challenge))
export async function obsAuthString(password, salt, challenge) {
  const secret = await sha256b64(password + salt);
  return sha256b64(secret + challenge);
}

function closeMessage(code) {
  if (code === 4009) return 'Mot de passe OBS incorrect';
  if (code === 4006 || code === 4004) return "Version d'OBS WebSocket non compatible (OBS 28 ou plus récent requis)";
  return 'OBS a fermé la connexion';
}

// Un hôte et un port sensés (évite les adresses farfelues)
export function obsUrl(host, port) {
  const h = String(host || '').trim();
  const p = Number(port);
  if (!/^([A-Za-z0-9.-]+|\[[0-9A-Fa-f:]+\])$/.test(h)) throw new Error('Adresse OBS invalide');
  if (!Number.isInteger(p) || p < 1 || p > 65535) throw new Error('Port OBS invalide');
  return `ws://${h}:${p}`;
}

export class ObsClient {
  constructor() {
    this.ws = null;
    this.pending = new Map();
    this.onClose = null;
  }

  get connected() { return !!this.ws && this.ws.readyState === 1; }

  connect({ host, port, password }) {
    const url = obsUrl(host, port);
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      const fail = (message) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { ws.close(); } catch { /* déjà fermé */ }
        reject(new Error(message));
      };
      try { ws = new WebSocket(url, 'obswebsocket.json'); }
      catch { return reject(new Error('Adresse OBS invalide')); }
      this.ws = ws;
      const timer = setTimeout(() => fail('OBS ne répond pas (délai dépassé)'), 8000);

      ws.onmessage = async (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.op === OP.HELLO) {
          const identify = { rpcVersion: 1, eventSubscriptions: 0 };   // 0 : on ne veut aucun événement d'OBS
          const auth = msg.d?.authentication;
          if (auth) {
            if (!password) return fail('OBS demande un mot de passe');
            identify.authentication = await obsAuthString(password, auth.salt, auth.challenge);
          }
          ws.send(JSON.stringify({ op: OP.IDENTIFY, d: identify }));
        } else if (msg.op === OP.IDENTIFIED) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve();
        } else if (msg.op === OP.RESPONSE) {
          const p = this.pending.get(msg.d?.requestId);
          if (!p) return;
          this.pending.delete(msg.d.requestId);
          clearTimeout(p.timer);
          const st = msg.d.requestStatus || {};
          if (st.result) p.resolve(msg.d.responseData || {});
          else p.reject(new Error(st.comment || `Erreur OBS (${st.code})`));
        }
      };
      ws.onerror = () => fail("Impossible de joindre OBS. Vérifie qu'OBS est ouvert, que le serveur WebSocket est activé et que le port est le bon. Si ton navigateur demande l'autorisation d'accéder au réseau local, accepte.");
      ws.onclose = (ev) => {
        if (!settled) fail(closeMessage(ev.code));
        this.pending.forEach(p => { clearTimeout(p.timer); p.reject(new Error('Connexion OBS fermée')); });
        this.pending.clear();
        this.ws = null;
        this.onClose?.(ev);
      };
    });
  }

  request(requestType, requestData) {
    if (!this.connected) return Promise.reject(new Error('OBS non connecté'));
    const requestId = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(requestId); reject(new Error("OBS n'a pas répondu")); }, 8000);
      this.pending.set(requestId, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ op: OP.REQUEST, d: { requestType, requestId, ...(requestData ? { requestData } : {}) } }));
    });
  }

  // Les sources d'OBS capables de jouer un son déclenché à distance (Source Média / VLC), triées par nom
  async listSoundInputs() {
    const { inputs = [] } = await this.request('GetInputList');
    return inputs
      .filter(i => PLAYABLE_KINDS.includes(i.inputKind))
      .map(i => i.inputName)
      .sort((a, b) => a.localeCompare(b));
  }

  // Relance la source depuis le début : le son se joue
  playInput(inputName) {
    return this.request('TriggerMediaInputAction', { inputName, mediaAction: MEDIA_RESTART });
  }

  close() { try { this.ws?.close(); } catch { /* déjà fermé */ } }
}

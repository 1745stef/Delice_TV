import { useCallback, useEffect, useRef, useState } from 'react';
import { pollApi } from '../lib/api';
import { prepareImage } from '../lib/images';
import { supabase } from '../lib/supabase';
import Loading from '../components/Loading';

// Sondage « Quel gage pour le toupet suprême ? »
//  • Votants (droit « Sondage — Voter ») : 4 gages choisis par la modération, un vote par personne, modifiable
//    tant que le vote est ouvert. Les résultats n'apparaissent qu'une fois le vote fermé.
//  • Modération (droit « Sondage — Gérer ») : prépare les 4 gages, ouvre / ferme / rouvre le vote, voit les
//    résultats EN DIRECT (sans savoir qui a voté quoi), remet à zéro.
// Mise à jour en temps réel : un changement d'état (ouverture, fermeture…) se voit sans recharger la page.
const STATUS_LABEL = { draft: '🛠 En préparation', open: '🟢 Vote ouvert', closed: '🏁 Vote terminé' };

export default function PollPage() {
  const [poll, setPoll]       = useState(null);
  const [error, setError]     = useState(null);
  const [busy, setBusy]       = useState(false);
  const [editing, setEditing] = useState(null);     // position du gage en cours de modification
  const [title, setTitle]     = useState('');
  const known = useRef({});
  const timer = useRef(null);

  const load = useCallback(async () => {
    try {
      const d = await pollApi.get();
      known.current = { status: d.status, round: d.round, admin: d.is_admin };
      setPoll(d);
      setTitle(d.title);
      setError(null);
    } catch (e) { setError(e.message); }
  }, []);

  useEffect(() => {
    load();
    const ch = supabase.channel('poll:state')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'delice_poll' }, (payload) => {
        const n = payload.new;
        if (!n) return;
        const k = known.current;
        // un simple vote ne concerne que la modération (résultats en direct) ; les votants ne rafraîchissent que si l'état change
        if (!(k.admin || n.status !== k.status || n.round !== k.round)) return;
        clearTimeout(timer.current);
        timer.current = setTimeout(load, 500);
      })
      .subscribe((status) => { if (status === 'SUBSCRIBED') load(); });
    return () => { clearTimeout(timer.current); supabase.removeChannel(ch); };
  }, [load]);

  const act = async (fn) => {
    setBusy(true);
    setError(null);
    try { await fn(); await load(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const vote = (position) => { if (poll?.can_vote && !busy) act(() => pollApi.vote(position)); };
  const setStatus = (status, question) => { if (!question || confirm(question)) act(() => pollApi.setStatus(status)); };

  if (!poll) return error ? <div className="panel"><div className="error-box">{error}</div></div> : <Loading />;

  const { status, options, my_vote, winners = [], is_admin, can_vote } = poll;
  const showCounts = is_admin || status === 'closed';
  const total = poll.total_votes ?? 0;
  const names = winners.map(w => options[w]?.text || `Gage ${w + 1}`);

  return (
    <div className="poll">
      <div className="poll-head">
        <h2 className="poll-title">🗳️ {poll.title}</h2>
        <span className={`poll-status ${status}`}>{STATUS_LABEL[status]}</span>
      </div>

      {error && <div className="error-box" onClick={() => setError(null)}>{error} ✕</div>}

      {is_admin && (
        <div className="panel wide poll-admin">
          <div className="row wrap">
            {status === 'draft'  && <button className="btn btn-primary" disabled={busy} onClick={() => setStatus('open')}>🟢 Ouvrir le vote</button>}
            {status === 'open'   && <button className="btn btn-primary" disabled={busy} onClick={() => setStatus('closed', 'Fermer le vote ? Plus personne ne pourra voter.')}>🏁 Fermer le vote</button>}
            {status === 'closed' && <button className="btn btn-ghost" disabled={busy} onClick={() => setStatus('open')}>↺ Rouvrir le vote</button>}
            {status !== 'draft'  && <button className="btn btn-ghost danger" disabled={busy} onClick={() => setStatus('draft', 'Remettre le sondage à zéro ? Tous les votes seront effacés (les 4 gages sont gardés).')}>Remettre à zéro</button>}
            {showCounts && <span className="muted small">{total} vote{total > 1 ? 's' : ''} — résultats en direct, sans les noms</span>}
          </div>
          {status === 'draft' && (
            <div className="field">
              <label>Question</label>
              <input className="input" maxLength={120} value={title} onChange={e => setTitle(e.target.value)}
                onBlur={() => { if (title.trim() && title.trim() !== poll.title) act(() => pollApi.saveTitle(title.trim())); }} />
              <span className="hint">Prépare les 4 gages ci-dessous, puis ouvre le vote : les votants ne voient rien tant qu'il n'est pas ouvert. Les gages ne se modifient plus une fois le vote ouvert.</span>
            </div>
          )}
        </div>
      )}

      {status === 'draft' && !is_admin && (
        <div className="panel"><p className="muted">Le sondage n'est pas encore ouvert. Reviens bientôt !</p></div>
      )}

      {status === 'closed' && winners.length > 0 && (
        <div className="notice poll-winner">
          🏆 {winners.length > 1 ? 'Égalité : ' : 'Gagnant : '}<strong>{names.join('  ·  ')}</strong>
        </div>
      )}
      {status === 'open' && can_vote && (
        <div className="notice">{my_vote === null ? 'Clique sur le gage de ton choix pour voter.' : 'Ton vote est enregistré — tu peux en changer tant que le vote est ouvert.'}</div>
      )}

      {options.length > 0 && (
        <div className="poll-grid">
          {options.map((o, i) => (
            <PollCard key={o.position} o={o} index={i} status={status} mine={my_vote === o.position} win={winners.includes(o.position)}
              canVote={can_vote} showCounts={showCounts} total={total} isAdmin={is_admin} busy={busy}
              onVote={() => vote(o.position)} onEdit={() => setEditing(o.position)} />
          ))}
        </div>
      )}

      {editing !== null && (
        <OptionEditor option={options[editing]} onClose={() => setEditing(null)} onSaved={load} />
      )}
    </div>
  );
}

function PollCard({ o, index, status, mine, win, canVote, showCounts, total, isAdmin, busy, onVote, onEdit }) {
  const empty = !o.text && !o.image_url;
  const clickable = canVote && !busy && !empty;
  const pct = showCounts && total > 0 ? Math.round(((o.votes || 0) / total) * 100) : 0;
  return (
    <div className={`poll-card${mine ? ' mine' : ''}${win ? ' win' : ''}${clickable ? ' clickable' : ''}${empty ? ' empty' : ''}`}
      onClick={clickable ? onVote : undefined}
      role={clickable ? 'button' : undefined} tabIndex={clickable ? 0 : undefined}
      onKeyDown={clickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onVote(); } } : undefined}>
      <span className="poll-num">{index + 1}</span>
      {win && <span className="poll-crown" title="Gagnant">🏆</span>}
      {o.image_url && <img className="poll-img" src={o.image_url} alt="" />}
      <div className="poll-text">{o.text || (empty ? 'Gage à définir' : '')}</div>
      {mine && <span className="poll-mine">✓ Ton vote</span>}
      {showCounts && (
        <div className="poll-result">
          <div className="poll-bar"><span style={{ width: `${pct}%` }} /></div>
          <span className="poll-count">{o.votes || 0} vote{(o.votes || 0) > 1 ? 's' : ''} · {pct} %</span>
        </div>
      )}
      {isAdmin && status === 'draft' && (
        <button className="btn btn-ghost btn-sm poll-edit" onClick={(e) => { e.stopPropagation(); onEdit(); }}>
          {empty ? 'Définir' : 'Modifier'}
        </button>
      )}
    </div>
  );
}

function OptionEditor({ option, onClose, onSaved }) {
  const [text, setText]           = useState(option.text || '');
  const [image, setImage]         = useState(null);      // { base64, contentType, preview }
  const [removeImg, setRemoveImg] = useState(false);
  const [busy, setBusy]           = useState(false);
  const [error, setError]         = useState(null);
  const fileRef = useRef(null);
  const preview = removeImg ? null : (image?.preview || option.image_url);

  const pick = async (file) => {
    if (!file) return;
    try {
      const img = await prepareImage(file);
      setImage({ ...img, preview: `data:${img.contentType};base64,${img.base64}` });
      setRemoveImg(false);
    } catch (e) { setError(e.message); }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const payload = { text };
      if (image) payload.image = { base64: image.base64, contentType: image.contentType };
      else if (removeImg) payload.remove_image = true;
      await pollApi.saveOption(option.position, payload);
      await onSaved();
      onClose();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3 className="modal-title">Gage {option.position + 1}</h3>
        <div className="field">
          <label>Texte du gage</label>
          <textarea className="input textarea" rows={4} maxLength={500} value={text} autoFocus onChange={e => setText(e.target.value)} />
        </div>
        <div className="field">
          <label>Image (facultative)</label>
          {preview && <img src={preview} alt="" className="bingo-edit-preview" />}
          <div className="row wrap">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>{preview ? "Changer l'image" : 'Choisir une image'}</button>
            {preview && <button type="button" className="btn btn-ghost btn-sm danger" onClick={() => { setImage(null); setRemoveImg(true); }}>Retirer l'image</button>}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        </div>
        {error && <div className="error-box">{error}</div>}
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>Annuler</button>
          <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? '…' : 'Enregistrer'}</button>
        </div>
      </div>
    </div>
  );
}

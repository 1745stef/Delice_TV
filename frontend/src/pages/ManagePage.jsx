import { useEffect, useMemo, useRef, useState } from 'react';
import { adminApi } from '../lib/api';
import { prepareImage } from '../lib/images';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import Avatar from '../components/Avatar';
import Loading from '../components/Loading';

// Gestion. Chaque section n'apparaît que si l'un des groupes de la personne la lui accorde :
//   Profils des joueurs · Modifier les groupes des autres · Modifier les groupes · Paramètres du Bingo · Aspect visuel
//   (+ « Accès aux paramètres » = la porte). La suppression de comptes reste réservée au super admin.
// Déléguer les groupes ne permet jamais de s'élever : on n'accorde que des droits qu'on a soi-même (vérifié par le serveur).
export default function ManagePage() {
  const { access, can } = useAuth();
  const isSuper = !!access?.is_superadmin;
  const [tab, setTab] = useState(null);

  const tabs = [
    (can('settings.users') || can('settings.members')) && { key: 'users', label: 'Usagers' },
    can('settings.groups')   && { key: 'groups', label: 'Groupes' },
    can('settings.bingo')    && { key: 'bingo',  label: 'Bingo' },
    can('settings.visual')   && { key: 'visual', label: 'Aspect visuel' },
  ].filter(Boolean);
  const current = tabs.some(t => t.key === tab) ? tab : tabs[0]?.key;

  if (!tabs.length) {
    return <div className="panel"><p className="muted">Aucune section de paramètres ne t'est accessible pour l'instant.</p></div>;
  }

  return (
    <div className="manage">
      <div className="auth-tabs manage-tabs">
        {tabs.map(t => (
          <button key={t.key} className={current === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </div>
      {current === 'users'    && <UsersTab isSuper={isSuper} />}
      {current === 'groups'   && <GroupsTab />}
      {current === 'bingo'    && <BingoTab />}
      {current === 'visual'   && <VisualTab />}
    </div>
  );
}

/* ─── Profils des joueurs ─────────────────────────────────────────────────── */
function UsersTab({ isSuper }) {
  const { user: me, can } = useAuth();
  const canMembers = can('settings.members');   // ajouter / retirer des gens dans les groupes
  const canUsers   = can('settings.users');     // réinitialiser les mots de passe
  const [data, setData] = useState(null);       // { users, groups }
  const [q, setQ]       = useState('');
  const [open, setOpen] = useState(null);       // id de l'usager déplié
  const [temp, setTemp] = useState(null);       // { username, temp_password }
  const [error, setError] = useState(null);

  useEffect(() => { adminApi.users().then(setData).catch(e => setError(e.message)); }, []);

  const users  = data?.users || [];
  const groups = data?.groups || [];
  const setUsers = (fn) => setData(d => ({ ...d, users: fn(d.users) }));

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return users.filter(u => `${u.username} ${u.display_name || ''}`.toLowerCase().includes(needle));
  }, [users, q]);
  const waiting = users.filter(u => !u.is_superadmin && u.group_ids.length === 0).length;

  if (!data) return error ? <div className="panel"><div className="error-box">{error}</div></div> : <Loading />;

  const toggleGroup = async (u, gid) => {
    const next = u.group_ids.includes(gid) ? u.group_ids.filter(x => x !== gid) : [...u.group_ids, gid];
    setUsers(prev => prev.map(x => (x.id === u.id ? { ...x, group_ids: next } : x)));   // affichage immédiat
    try {
      const res = await adminApi.setUserGroups(u.id, next);
      setUsers(prev => prev.map(x => (x.id === u.id ? { ...x, group_ids: res.group_ids } : x)));
      setError(null);
    } catch (e) { setError(e.message); setUsers(prev => prev.map(x => (x.id === u.id ? u : x))); }
  };

  const reset = async (u) => {
    if (!confirm(`Générer un mot de passe temporaire pour ${u.username} ?`)) return;
    try { setTemp(await adminApi.resetPassword(u.id)); setError(null); }
    catch (e) { setError(e.message); }
  };

  const remove = async (u) => {
    if (!confirm(`Supprimer définitivement le compte de ${u.username} ?`)) return;
    try { await adminApi.deleteUser(u.id); setUsers(prev => prev.filter(x => x.id !== u.id)); setError(null); }
    catch (e) { setError(e.message); }
  };

  return (
    <div className="panel wide">
      <input className="input" placeholder="Rechercher un usager…" value={q} onChange={e => setQ(e.target.value)} />
      {canMembers && waiting > 0 && <div className="notice">{waiting} inscrit{waiting > 1 ? 's' : ''} sans groupe : ouvre-les pour leur donner accès.</div>}
      {error && <div className="error-box" onClick={() => setError(null)}>{error} ✕</div>}

      <div className="users-list tall">
        {list.map(u => {
          const mine = groups.filter(g => u.group_ids.includes(g.id));
          // On ne modifie ni ses propres groupes, ni ceux d'un super admin (sauf si on est super admin soi-même)
          const lockedSelf  = !isSuper && u.id === me.id;
          const lockedSuper = !isSuper && u.is_superadmin;
          const canEditGroups = canMembers && !lockedSelf && !lockedSuper;
          return (
            <div key={u.id} className="user-card">
              <button className="user-head" onClick={() => setOpen(open === u.id ? null : u.id)}>
                <Avatar user={u} size={36} />
                <span className="user-name">
                  <strong>{u.display_name || u.username}</strong>
                  <span className="muted small">@{u.username}</span>
                </span>
                <span className="chips">
                  {u.is_superadmin && <span className="chip chip-super">Super admin</span>}
                  {!u.is_superadmin && mine.length === 0 && <span className="chip chip-none">Sans groupe</span>}
                  {mine.map(g => <span key={g.id} className="chip" style={{ '--c': g.color }}>{g.name}</span>)}
                </span>
                <span className="caret">{open === u.id ? '▾' : '▸'}</span>
              </button>

              {open === u.id && (
                <div className="user-body">
                  {canMembers && (
                    <div className="field">
                      <label>Groupes (plusieurs possibles)</label>
                      {lockedSelf && <span className="muted small">Tu ne peux pas modifier tes propres groupes.</span>}
                      {lockedSuper && <span className="muted small">Seul un super admin peut modifier les groupes d'un super admin.</span>}
                      {groups.length === 0 && <span className="muted small">Aucun groupe pour l'instant.</span>}
                      <div className="check-grid">
                        {groups.map(g => {
                          const allowed = canEditGroups && g.can_assign;
                          return (
                            <label key={g.id} className={`check${allowed ? '' : ' disabled'}`}
                              title={canEditGroups && !g.can_assign ? 'Ce groupe donne plus de droits que toi' : undefined}>
                              <input type="checkbox" checked={u.group_ids.includes(g.id)} disabled={!allowed} onChange={() => toggleGroup(u, g.id)} />
                              <span className="dot" style={{ background: g.color }} />{g.name}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="row wrap">
                    {canUsers && (u.can_reset
                      ? <button className="btn btn-ghost btn-sm" onClick={() => reset(u)}>🗝️ Mot de passe temporaire</button>
                      : <span className="muted small">Mot de passe : réservé (ce compte a plus de droits que toi).</span>)}
                    {isSuper && !u.is_superadmin && u.id !== me.id && (
                      <button className="btn btn-ghost btn-sm danger" onClick={() => remove(u)}>Supprimer le compte</button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {list.length === 0 && <p className="muted">Aucun usager.</p>}
      </div>

      {temp && (
        <div className="modal-overlay" onClick={() => setTemp(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 className="modal-title">Mot de passe temporaire</h3>
            <p className="muted small">Pour <strong>{temp.username}</strong>. Il ne sera plus affiché : transmets-le maintenant. La personne devra en choisir un nouveau à sa prochaine connexion.</p>
            <div className="temp-pw">{temp.temp_password}</div>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => navigator.clipboard?.writeText(temp.temp_password)}>Copier</button>
              <button className="btn btn-primary" onClick={() => setTemp(null)}>Fermer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Groupes (droit « Modifier les groupes ») ────────────────────────────── */
function GroupsTab() {
  const { access } = useAuth();
  const isSuper = !!access?.is_superadmin;
  const [groups, setGroups]   = useState(null);
  const [modules, setModules] = useState([]);
  const [grantable, setGrantable] = useState([]);   // les droits que CETTE personne peut accorder (les siens)
  const [newName, setNewName]   = useState('');
  const [newColor, setNewColor] = useState('#d4af37');
  const [error, setError]       = useState(null);

  useEffect(() => {
    Promise.all([adminApi.groups(), adminApi.modules()])
      .then(([g, m]) => { setGroups(g); setModules(m.modules); setGrantable(m.grantable); })
      .catch(e => setError(e.message));
  }, []);

  if (!groups) return error ? <div className="panel"><div className="error-box">{error}</div></div> : <Loading />;

  const create = async () => {
    if (!newName.trim()) return;
    try {
      const g = await adminApi.createGroup({ name: newName.trim(), color: newColor });
      setGroups(prev => [...prev, g].sort((a, b) => a.name.localeCompare(b.name)));
      setNewName('');
      setError(null);
    } catch (e) { setError(e.message); }
  };

  const patch = async (g, data) => {
    try {
      const upd = await adminApi.updateGroup(g.id, data);
      setGroups(prev => prev.map(x => (x.id === g.id ? upd : x)));
      setError(null);
      return true;
    } catch (e) { setError(e.message); return false; }
  };

  const remove = async (g) => {
    if (!confirm(`Supprimer le groupe « ${g.name} » ? Ses ${g.member_count} membre(s) perdront les droits que ce groupe leur donnait.`)) return;
    try { await adminApi.deleteGroup(g.id); setGroups(prev => prev.filter(x => x.id !== g.id)); setError(null); }
    catch (e) { setError(e.message); }
  };

  return (
    <div className="panel wide">
      <p className="muted small">Un groupe décide de ce que ses membres peuvent voir et faire. Une personne peut être dans plusieurs groupes : elle a alors la somme de leurs droits. Le profil, lui, est ouvert à tout le monde.{!isSuper && ' Tu ne peux accorder que les droits que tu as toi-même, et seulement modifier les groupes qui ne donnent pas plus de droits que toi.'}</p>
      {error && <div className="error-box" onClick={() => setError(null)}>{error} ✕</div>}

      <div className="row">
        <input type="color" className="swatch-input" value={newColor} onChange={e => setNewColor(e.target.value)} aria-label="Couleur du groupe" />
        <input className="input" placeholder="Nom du nouveau groupe" maxLength={40} value={newName}
          onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key === 'Enter' && create()} />
        <button className="btn btn-primary" onClick={create} disabled={!newName.trim()}>+ Ajouter</button>
      </div>

      <div className="group-list">
        {groups.map(g => <GroupCard key={g.id} g={g} members={g.member_count} modules={modules} grantable={grantable} patch={patch} remove={remove} />)}
        {groups.length === 0 && <p className="muted">Aucun groupe pour l'instant.</p>}
      </div>
    </div>
  );
}

function GroupCard({ g, members, modules, grantable, patch, remove }) {
  const [name, setName] = useState(g.name);
  const commitName = async () => {
    const n = name.trim();
    if (!n) return setName(g.name);
    if (n !== g.name && !(await patch(g, { name: n }))) setName(g.name);
  };

  const roles    = modules.filter(m => m.category === 'roles');
  const pollRights = modules.filter(m => m.category === 'poll');
  const screens  = modules.filter(m => m.category === 'screens');
  const door     = modules.find(m => m.key === 'settings');
  const sections = modules.filter(m => m.parent === 'settings');
  const has = (k) => g.module_keys.includes(k);
  const locked = !g.editable;   // groupe plus puissant que soi : lecture seule

  // Cocher une section coche aussi la porte ; décocher la porte décoche toutes les sections
  const toggle = (key) => {
    if (locked) return;
    const next = new Set(g.module_keys);
    if (next.has(key)) {
      next.delete(key);
      if (key === 'settings') sections.forEach(s => next.delete(s.key));
    } else {
      next.add(key);
      if (key.startsWith('settings.')) next.add('settings');
    }
    patch(g, { module_keys: [...next] });
  };

  const row = (m, sub) => (
    <label key={m.key} className={`module-row${sub ? ' sub' : ''}${locked || (!has(m.key) && !grantable.includes(m.key)) ? ' disabled' : ''}`}>
      <input type="checkbox" checked={has(m.key)} onChange={() => toggle(m.key)}
        disabled={locked || (!has(m.key) && !grantable.includes(m.key))}
        title={!locked && !has(m.key) && !grantable.includes(m.key) ? "Tu ne peux accorder que les droits que tu as toi-même" : undefined} />
      <span><strong>{m.label}</strong><span className="muted small"> — {m.description}</span></span>
    </label>
  );

  return (
    <div className="group-card" style={{ '--c': g.color }}>
      <div className="group-head">
        <input type="color" className="swatch-input" value={g.color} onChange={e => patch(g, { color: e.target.value })} aria-label="Couleur" disabled={locked} />
        <input className="input group-name" value={name} maxLength={40} disabled={locked}
          onChange={e => setName(e.target.value)} onBlur={commitName} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />
        <span className="muted small">{members} membre{members > 1 ? 's' : ''}</span>
        <button className="btn btn-ghost btn-sm danger" onClick={() => remove(g)} disabled={locked}>Supprimer</button>
      </div>
      {locked && <div className="notice">Ce groupe donne plus de droits que toi : lecture seule.</div>}

      <div className="rights">
        <div className="rights-block">
          <div className="rights-title">Rôles dans le Bingo</div>
          {roles.map(m => row(m))}
        </div>
        {pollRights.length > 0 && (
          <div className="rights-block">
            <div className="rights-title">Sondage du toupet suprême</div>
            {pollRights.map(m => row(m))}
          </div>
        )}
        {screens.length > 0 && (
          <div className="rights-block">
            <div className="rights-title">Écrans</div>
            {screens.map(m => row(m))}
          </div>
        )}
        {door && (
          <div className="rights-block">
            <div className="rights-title">Paramètres (onglet Gestion)</div>
            {row(door)}
            {sections.map(m => row(m, true))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Paramètres du Bingo : grille et images ──────────────────────────────── */
const IMAGE_SLOTS = [
  { slot: 'puzzle', label: 'Image du casse-tête',   hint: 'Découpée en morceaux : chaque case encore cachée en montre un, comme un puzzle. L\'image est toujours affichée en entier et centrée, rien n\'est coupé.' },
  { slot: 'gage',   label: 'Dos des gages',         hint: 'La même image, entière et centrée, est répétée sur chaque carte gage (lignes, colonnes, diagonale).' },
  { slot: 'full',   label: 'Dos du gage suprême',   hint: 'Une image unique, entière et centrée, pour la dernière carte (une longue bande tout en bas : une image large y est plus à l\'aise).' },
  { slot: 'toupet', label: 'Dos du toupet suprême', hint: 'Une image unique, entière et centrée, pour la carte à part (à gauche de la grille). Aucun texte n\'est écrit dessus : la surprise est gardée.' },
];

function BingoTab() {
  const [cfg, setCfg]     = useState(null);   // { cols, rows, images: { puzzle, gage, full } }
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => { adminApi.bingoSettings().then(setCfg).catch(e => setError(e.message)); }, []);
  if (!cfg) return error ? <div className="panel"><div className="error-box">{error}</div></div> : <Loading />;

  const save = async () => {
    try {
      const upd = await adminApi.saveBingoSettings({ cols: cfg.cols, rows: cfg.rows, show_full: cfg.showFull });
      setCfg(upd);
      setSaved(true); setError(null);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) { setError(e.message); }
  };

  return (
    <div className="panel">
      <h2 className="panel-title">🎯 Grille du Bingo</h2>
      <div className="field">
        <label>Colonnes × lignes</label>
        <div className="row">
          <input type="number" min="1" max="10" className="input input-num" value={cfg.cols}
            onChange={e => setCfg(c => ({ ...c, cols: parseInt(e.target.value) || 1 }))} />
          <span className="times">×</span>
          <input type="number" min="1" max="10" className="input input-num" value={cfg.rows}
            onChange={e => setCfg(c => ({ ...c, rows: parseInt(e.target.value) || 1 }))} />
        </div>
        <span className="hint">La diagonale n'existe que si la grille est carrée. Les cases hors de la nouvelle grille sont masquées (pas effacées). L'image du casse-tête se redécoupe toute seule.</span>
      </div>

      <label className="check" style={{ marginTop: 4 }}>
        <input type="checkbox" checked={cfg.showFull} onChange={e => setCfg(c => ({ ...c, showFull: e.target.checked }))} />
        Afficher le Gage suprême
      </label>
      <span className="hint">Masque ou affiche cette carte pour tout le monde (joueurs et admins), au besoin — sans effacer son contenu.</span>

      {error && <div className="error-box" onClick={() => setError(null)}>{error} ✕</div>}
      <div className="modal-actions">
        {saved && <span className="saved">✓ Enregistré</span>}
        <button className="btn btn-primary" onClick={save}>Enregistrer</button>
      </div>

      <h2 className="panel-title" style={{ marginTop: 8 }}>🖼️ Dos des cartes</h2>
      <p className="muted small">Visibles par les joueurs sur les cartes encore cachées. Sans image, le style rouge et or par défaut est utilisé. Les changements sont enregistrés tout de suite.</p>
      <div className="image-slots">
        {IMAGE_SLOTS.map(s => (
          <ImageSlot key={s.slot} label={s.label}
            upload={(image) => adminApi.bingoImage(s.slot, { image }).then(r => r.images)}
            remove={() => adminApi.bingoImage(s.slot, { remove: true }).then(r => r.images)}
            hint={s.slot === 'puzzle' ? `${s.hint} Pour qu'elle remplisse toute la grille, vise le format ${cfg.cols}:${cfg.rows}${cfg.cols === cfg.rows ? ' (carré)' : ''} ; sinon, des bandes de velours rouge complètent les bords.` : s.hint}
            url={cfg.images?.[s.slot]} onChange={(images) => setCfg(c => ({ ...c, images }))} />
        ))}
      </div>
    </div>
  );
}

// Emplacement d'image réutilisable : upload(image) et remove() renvoient les images à jour
function ImageSlot({ label, hint, url, upload, remove, onChange }) {
  const [busy, setBusy]   = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  const send = async (file) => {
    if (!file) return;
    setBusy(true); setError(null);
    try { onChange(await upload(await prepareImage(file))); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const clear = async () => {
    setBusy(true); setError(null);
    try { onChange(await remove()); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="image-slot">
      {url ? <img className="image-slot-preview" src={url} alt="" /> : <div className="image-slot-preview">Aucune</div>}
      <div className="image-slot-body">
        <strong>{label}</strong>
        <div className="muted small">{hint}</div>
        {error && <div className="error-box">{error}</div>}
        <div className="row wrap" style={{ marginTop: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? '…' : url ? 'Changer l\'image' : 'Choisir une image'}
          </button>
          {url && <button className="btn btn-ghost btn-sm danger" onClick={clear} disabled={busy}>Retirer</button>}
          <input ref={fileRef} type="file" accept="image/*" hidden
            onChange={e => { send(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </div>
    </div>
  );
}

/* ─── Aspect visuel du site ───────────────────────────────────────────────── */
const THEME_SLOTS = [
  { slot: 'favicon',   label: 'Icône du site',                          hint: "La petite image de l'onglet du navigateur. Carrée de préférence (PNG, SVG ou ICO)." },
  { slot: 'logo',      label: 'Logo',                                    hint: "Remplace le 🔮 dans la barre du haut et sur l'écran de connexion." },
  { slot: 'bg',        label: "Arrière-plan du site",                    hint: "Derrière toutes les pages. Règle « Assombrir le fond » pour garder le texte lisible." },
  { slot: 'bgLogin',   label: "Arrière-plan de l'écran de connexion",    hint: "Si vide, l'arrière-plan du site est utilisé." },
  { slot: 'obsButton', label: 'Image du bouton « Son OBS »',             hint: "Affichée sur le bouton qui déclenche le son, dans la vue admin du Bingo. Carrée de préférence." },
];

function VisualTab() {
  const { theme, setTheme, patchImages } = useTheme();
  const [name, setName]   = useState(theme.name);
  const [dim, setDim]     = useState(theme.dim);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    try {
      setTheme(await adminApi.saveTheme({ name, dim }));
      setSaved(true); setError(null);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) { setError(e.message); }
  };

  return (
    <div className="panel wide">
      <h2 className="panel-title">🎨 Aspect visuel du site</h2>

      <div className="field">
        <label>Nom du site</label>
        <input className="input" maxLength={30} value={name} onChange={e => setName(e.target.value)} />
        <span className="hint">Affiché dans la barre du haut, sur l'écran de connexion et dans l'onglet du navigateur.</span>
      </div>

      <div className="field">
        <label>Assombrir le fond : {dim} %</label>
        <input type="range" min="0" max="80" step="5" value={dim} onChange={e => setDim(Number(e.target.value))} className="range" />
        <span className="hint">Seulement quand une image d'arrière-plan est utilisée : plus c'est sombre, plus le texte est lisible.</span>
      </div>

      {error && <div className="error-box" onClick={() => setError(null)}>{error} ✕</div>}
      <div className="modal-actions">
        {saved && <span className="saved">✓ Enregistré</span>}
        <button className="btn btn-primary" onClick={save}>Enregistrer</button>
      </div>

      <h3 className="obs-title">Images</h3>
      <p className="muted small">Les images sont enregistrées tout de suite. Elles sont visibles par tout le monde (même avant la connexion).</p>
      <div className="image-slots">
        {THEME_SLOTS.map(t => (
          <ImageSlot key={t.slot} label={t.label} hint={t.hint} url={theme.images[t.slot]}
            upload={(image) => adminApi.themeImage(t.slot, { image }).then(r => r.images)}
            remove={() => adminApi.themeImage(t.slot, { remove: true }).then(r => r.images)}
            onChange={patchImages} />
        ))}
      </div>
    </div>
  );
}

/* The page in front of the ERP: sign in, choose a password from a one-time link, or make the owner's login. */
(() => {
  'use strict';
  const box = document.getElementById('box'), kind = location.pathname.slice(1), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let code = '';
  if (kind !== 'login') { code = decodeURIComponent(location.hash.slice(1)); if (code) history.replaceState(null, '', location.pathname); }      // a one-time code should not stay in the address bar
  if (kind !== 'login') addEventListener('hashchange', () => { if (location.hash.length > 1) location.reload(); });      // the link pasted into a tab that shows this page already
  async function post(url, d) {
    let r, j; try { r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-erp': '1' }, body: JSON.stringify(d) }); j = await r.json(); } catch (e) { throw { message: 'The server did not answer. Check your internet and try again.' }; }
    if (!r.ok) throw (j && j.err) || { message: 'That did not work. Try again.' }; return j;
  }
  const pass = (label, auto, help) => `<div class="f"><label for="pw">${label}</label><div class="pw"><input id="pw" name="password" type="password" autocomplete="${auto}" required maxlength="200"><button type="button" id="see" aria-pressed="false">Show</button></div>${help ? `<small>${help}</small>` : ''}</div>`;
  const field = (id, label, o = '', help = '') => `<div class="f"><label for="${id}">${label}</label><input id="${id}" name="${id}" ${o}>${help ? `<small>${help}</small>` : ''}</div>`;
  const enter = () => location.replace('/' + (kind === 'login' ? location.hash : ''));
  function draw(html, label, run) {
    box.innerHTML = `<form novalidate>${html}<p class="err" id="err" role="alert" hidden></p><button class="go">${label}</button></form>`; const f = box.querySelector('form'), err = document.getElementById('err'), go = f.querySelector('.go'), see = document.getElementById('see');
    if (see) see.addEventListener('click', () => { const p = document.getElementById('pw'), on = p.type === 'password'; p.type = on ? 'text' : 'password'; see.textContent = on ? 'Hide' : 'Show'; see.setAttribute('aria-pressed', on); p.focus(); });
    f.addEventListener('submit', async e => { e.preventDefault(); if (go.disabled) return; err.hidden = true; const empty = [...f.querySelectorAll('input[required]')].find(i => !i.value.trim()); if (empty) { empty.focus(); return; } go.disabled = true; const was = go.textContent; go.textContent = 'One moment…'; try { await run(Object.fromEntries(new FormData(f))); enter(); } catch (x) { err.textContent = x.message || 'That did not work. Try again.'; err.hidden = false; go.disabled = false; go.textContent = was; const p = document.getElementById('pw'); if (p && x.code === 'wrong') p.select(); } });
    const first = f.querySelector('input:not([value]),input[value=""]') || f.querySelector('input'); if (first && matchMedia('(hover:hover)').matches) first.focus();
  }
  function login() {
    draw(`<h1>Sign in</h1><p class="sub">For the team of Umbrella Fashion Company.</p>${field('login', 'Email or phone number', 'autocomplete="username" autocapitalize="none" spellcheck="false" required')}${pass('Password', 'current-password')}<label class="k"><input type="checkbox" name="keep" value="1" checked><span>Keep me signed in<small>Untick this on a computer that others use.</small></span></label>`, 'Sign in', d => post('/api/login', { login: d.login, password: d.password, keep: !!d.keep }));
    box.insertAdjacentHTML('beforeend', '<p class="foot">Forgot your password? Ask the person who runs the ERP for a new sign-in link.</p>');
  }
  const stop = (h, p) => { box.innerHTML = `<h1>${h}</h1><p class="sub">${p}</p><p class="foot"><a href="/login">Go to sign in</a></p>`; };
  async function join() {
    if (!code) return stop('This link is not complete', 'Open the whole link you were sent, or ask for a new one.'); let who; try { who = await post('/api/join', { code }); } catch (e) { return stop('This link no longer works', esc(e.message)); }
    draw(`<h1>Hello ${esc(who.name.split(' ')[0])}</h1><p class="sub">Choose a password. You sign in with <b>${esc(who.login)}</b>.</p><input type="text" autocomplete="username" value="${esc(who.login)}" hidden>${pass('New password', 'new-password', '8 characters or more. Three words you will remember work well.')}`, 'Save and open the ERP', d => post('/api/join', { code, password: d.password }));
  }
  function setup() {
    draw(`<h1>Set up the ERP</h1><p class="sub">Make the owner’s login. You add your team afterwards.</p>${code ? '' : field('code', 'Setup code', 'required autocomplete="off" spellcheck="false"', 'The installer shows it at the end.')}${field('name', 'Your name', 'required autocomplete="name"')}${field('login', 'Email or phone number', 'required autocomplete="username" autocapitalize="none" spellcheck="false"', 'You sign in with this.')}${pass('Password', 'new-password', '8 characters or more. Three words you will remember work well.')}`, 'Make my login', d => post('/api/setup', { code: code || String(d.code || '').split('#').pop().trim(), name: d.name, login: d.login, password: d.password }));
  }
  ({ login, join, setup }[kind] || login)();
})();

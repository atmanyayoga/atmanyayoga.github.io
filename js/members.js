// Member accounts: sign-up, login and personal dashboard
(function () {
  'use strict';

  const API = 'https://api.atmanyayoga.in';
  const page = document.body.getAttribute('data-member-page') || '';

  async function call(path, options) {
    const opts = options || {};
    const response = await fetch(API + path, {
      method: opts.method || (opts.body ? 'POST' : 'GET'),
      credentials: 'include',
      headers: opts.body ? { 'Content-Type': 'application/json' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    let data = {};
    try { data = await response.json(); } catch (_) { /* ignore */ }
    if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }

  function showMessage(el, text, isError) {
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    el.classList.toggle('form-confirm--error', !!isError);
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null || value === '' ? '—' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function formValue(form, name) {
    const el = form.elements[name];
    return el ? el.value.trim() : '';
  }

  async function initAuth(kind) {
    const form = document.getElementById(kind + 'Form');
    if (!form) return;
    const message = document.getElementById(kind + 'Message');
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (message) message.classList.remove('show');
      const password = formValue(form, 'password');
      if (kind === 'signup' && password !== formValue(form, 'confirm')) {
        showMessage(message, 'The passwords do not match.', true);
        return;
      }
      if (kind === 'signup' && password.length < 8) {
        showMessage(message, 'Please choose a password of at least 8 characters.', true);
        return;
      }
      const body = kind === 'signup'
        ? { name: formValue(form, 'name'), email: formValue(form, 'email'), phone: formValue(form, 'phone'), password: password }
        : { email: formValue(form, 'email'), password: password };
      const button = form.querySelector('button[type=submit]');
      if (button) button.disabled = true;
      try {
        await call('/api/' + (kind === 'signup' ? 'signup' : 'login'), { method: 'POST', body: body });
        window.location.href = 'account.html' + (kind === 'signup' ? '?welcome=1' : '');
      } catch (error) {
        showMessage(message, error.message, true);
        if (button) button.disabled = false;
      }
    });
  }

  const RECORDS = {
    registration: {
      list: 'registrationsList',
      fields: [
        { key: 'plan', label: 'Plan' },
        { key: 'sessions_per_week', label: 'Sessions/week' },
        { key: 'batch', label: 'Batch' },
        { key: 'status', label: 'Status' },
        { key: 'note', label: 'Note' }
      ]
    },
    payment: {
      list: 'paymentsList',
      fields: [
        { key: 'plan', label: 'Plan' },
        { key: 'amount', label: 'Amount' },
        { key: 'currency', label: 'Currency' },
        { key: 'method', label: 'Method' },
        { key: 'reference', label: 'Reference' },
        { key: 'status', label: 'Status' },
        { key: 'note', label: 'Note' }
      ]
    },
    class: {
      list: 'classesList',
      fields: [
        { key: 'batch', label: 'Batch' },
        { key: 'schedule', label: 'Schedule' },
        { key: 'meeting_info', label: 'Meeting info' },
        { key: 'status', label: 'Status' },
        { key: 'note', label: 'Note' }
      ]
    }
  };

  function renderRecords(kind, rows) {
    const config = RECORDS[kind];
    const list = document.getElementById(config.list);
    if (!list) return;
    list.innerHTML = '';
    if (!rows || !rows.length) {
      const empty = document.createElement('li');
      empty.className = 'record-empty';
      empty.textContent = 'No records yet.';
      list.appendChild(empty);
      return;
    }
    rows.forEach(function (row) {
      const li = document.createElement('li');
      li.className = 'record-item';
      const info = document.createElement('div');
      info.innerHTML = config.fields.map(function (field) {
        return '<span><strong>' + field.label + ':</strong> ' + escapeHtml(row[field.key]) + '</span>';
      }).join('');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn--outline btn--small';
      remove.textContent = 'Delete';
      remove.addEventListener('click', async function () {
        if (!window.confirm('Delete this record?')) return;
        try {
          await call('/api/' + kind + '?id=' + encodeURIComponent(row.id), { method: 'DELETE' });
          await loadAccount();
        } catch (error) {
          window.alert(error.message);
        }
      });
      li.appendChild(info);
      li.appendChild(remove);
      list.appendChild(li);
    });
  }

  function fillProfile(user, profile) {
    const form = document.getElementById('profileForm');
    if (!form) return;
    const values = {
      name: user.name || '',
      phone: user.phone || '',
      country: profile.country || '',
      city: profile.city || '',
      time_zone: profile.time_zone || '',
      level: profile.level || '',
      notes: profile.notes || ''
    };
    Object.keys(values).forEach(function (key) {
      if (form.elements[key]) form.elements[key].value = values[key];
    });
    const nameEl = document.getElementById('memberName');
    if (nameEl) nameEl.textContent = user.name || user.email;
    const emailEl = document.getElementById('memberEmail');
    if (emailEl) emailEl.textContent = user.email;
  }

  async function loadAccount() {
    try {
      const data = await call('/api/me');
      document.getElementById('memberSignedOut').hidden = true;
      document.getElementById('memberDashboard').hidden = false;
      fillProfile(data.user, data.profile || {});
      renderRecords('registration', data.registrations);
      renderRecords('payment', data.payments);
      renderRecords('class', data.classes);
      if (new URLSearchParams(window.location.search).get('welcome') === '1') {
        const welcome = document.getElementById('memberWelcome');
        if (welcome) welcome.hidden = false;
      }
    } catch (_) {
      document.getElementById('memberSignedOut').hidden = false;
      document.getElementById('memberDashboard').hidden = true;
    }
  }

  async function initAccount() {
    await loadAccount();

    const profileForm = document.getElementById('profileForm');
    if (profileForm) profileForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      const message = document.getElementById('profileMessage');
      const body = {
        name: formValue(profileForm, 'name'), phone: formValue(profileForm, 'phone'),
        country: formValue(profileForm, 'country'), city: formValue(profileForm, 'city'),
        time_zone: formValue(profileForm, 'time_zone'), level: formValue(profileForm, 'level'),
        notes: formValue(profileForm, 'notes')
      };
      try {
        await call('/api/profile', { method: 'PATCH', body: body });
        showMessage(message, 'Your profile has been saved.', false);
        await loadAccount();
      } catch (error) { showMessage(message, error.message, true); }
    });

    Object.keys(RECORDS).forEach(function (kind) {
      const form = document.getElementById(kind + 'Form');
      if (!form) return;
      form.addEventListener('submit', async function (event) {
        event.preventDefault();
        const body = {};
        RECORDS[kind].fields.forEach(function (field) {
          body[field.key] = formValue(form, field.key);
        });
        const message = document.getElementById(kind + 'Message');
        try {
          await call('/api/' + kind, { method: 'POST', body: body });
          form.reset();
          showMessage(message, 'Record added.', false);
          await loadAccount();
        } catch (error) { showMessage(message, error.message, true); }
      });
    });

    const logout = document.getElementById('logoutBtn');
    if (logout) logout.addEventListener('click', async function () {
      try { await call('/api/logout', { method: 'POST' }); } catch (_) { /* ignore */ }
      window.location.href = 'index.html';
    });
  }

  if (page === 'signup') initAuth('signup');
  else if (page === 'login') initAuth('login');
  else if (page === 'account') initAccount();
})();

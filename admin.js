/* admin.js – full admin dashboard logic */

let currentFilter = 'all';
let allOrders = [];
let adminDb, adminUpdateDoc, adminDocRef;

/* ── Wait for Firebase ── */
function init() {
  const F = window.__adminAuth;
  adminDb        = F.db;
  adminUpdateDoc = F.updateDoc;
  adminDocRef    = F.doc;

  /* Check Session state */
  const isAuth = sessionStorage.getItem('isAdminAuthenticated') === 'true';
  if (isAuth) {
    showDashboard({ displayName: 'المسؤول' }, F);
  } else {
    showLogin();
  }

  /* Enter Passcode Button */
  const enterBtn = document.getElementById('btn-enter-code');
  const codeInp = document.getElementById('admin-code-input');
  const errEl = document.getElementById('code-error');

  function attemptLogin() {
    const code = codeInp.value.trim();
    if (code === 'HICHSAI') {
      errEl.classList.add('hidden');
      
      sessionStorage.setItem('isAdminAuthenticated', 'true');
      showDashboard({ displayName: 'المسؤول' }, F);
      codeInp.value = '';
    } else {
      errEl.classList.remove('hidden');
      codeInp.style.borderColor = 'var(--red)';
      codeInp.style.animation = 'shake 0.4s ease';
      setTimeout(() => {
        codeInp.style.borderColor = '';
        codeInp.style.animation = '';
      }, 500);
    }
  }

  enterBtn.addEventListener('click', attemptLogin);
  codeInp.addEventListener('keydown', e => {
    if (e.key === 'Enter') attemptLogin();
  });

  /* Logout */
  document.getElementById('btn-logout').addEventListener('click', () => {
    sessionStorage.removeItem('isAdminAuthenticated');
    document.getElementById('screen-dashboard').classList.add('hidden');
    document.getElementById('screen-login').classList.remove('hidden');
  });

  /* Filter tabs */
  document.querySelectorAll('.ftab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.ftab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentFilter = tab.dataset.filter;
      renderOrders();
    });
  });
}

function showLogin() {
  document.getElementById('screen-login').classList.remove('hidden');
  document.getElementById('screen-dashboard').classList.add('hidden');
}

function showDashboard(user, F) {
  document.getElementById('screen-login').classList.add('hidden');
  document.getElementById('screen-dashboard').classList.remove('hidden');
  document.getElementById('nav-user-info').innerHTML = `👤 المسؤول`;

  /* Sign in anonymously in background so Firestore auth rules pass */
  F.signInAnonymously(F.auth)
    .then(() => startOrdersListener(F))
    .catch(err => {
      console.error('Anonymous auth error:', err);
      /* Try without auth anyway (for public rules) */
      startOrdersListener(F);
    });
}

function startOrdersListener(F) {
  const grid = document.getElementById('orders-grid');

  try {
    const q = F.query(F.collection(F.db, 'orders'), F.orderBy('createdAt', 'desc'));
    F.onSnapshot(q, snapshot => {
      allOrders = [];
      snapshot.forEach(docSnap => {
        allOrders.push({ id: docSnap.id, ...docSnap.data() });
      });
      updateStats();
      renderOrders();
    }, err => {
      console.error('Firestore error:', err);
      grid.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">⚠️</span>
          <p>فشل تحميل الطلبات</p>
          <p style="font-size:.8rem;color:#ef4444;margin-top:.5rem">${err.code || err.message}</p>
          <p style="font-size:.75rem;color:#94a3b8;margin-top:1rem">
            اذهب إلى Firebase Console → Firestore → Rules<br/>
            وضع: <code style="color:#f59e0b">allow read, write: if true;</code>
          </p>
        </div>`;
    });
  } catch(e) {
    console.error(e);
    grid.innerHTML = `<div class="empty-state"><span class="empty-icon">⚠️</span><p>${e.message}</p></div>`;
  }
}

function updateStats() {
  const pending  = allOrders.filter(o => o.status === 'pending').length;
  const approved = allOrders.filter(o => o.status === 'approved').length;
  const rejected = allOrders.filter(o => o.status === 'rejected').length;
  document.getElementById('cnt-pending').textContent  = pending;
  document.getElementById('cnt-approved').textContent = approved;
  document.getElementById('cnt-rejected').textContent = rejected;
}

function renderOrders() {
  const grid = document.getElementById('orders-grid');
  const filtered = currentFilter === 'all'
    ? allOrders
    : allOrders.filter(o => o.status === currentFilter);

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">📭</span>
        <p>لا توجد طلبات ${currentFilter === 'all' ? '' : 'في هذه الفئة'}</p>
      </div>`;
    return;
  }

  grid.innerHTML = filtered.map(order => buildCard(order)).join('');

  /* Attach action buttons */
  grid.querySelectorAll('.btn-approve').forEach(btn => {
    btn.addEventListener('click', () => updateOrderStatus(btn.dataset.id, 'approved'));
  });
  grid.querySelectorAll('.btn-reject').forEach(btn => {
    btn.addEventListener('click', () => updateOrderStatus(btn.dataset.id, 'rejected'));
  });
}

function buildCard(o) {
  const statusLabel = { pending: '⏳ انتظار', approved: '✅ موافق', rejected: '❌ مرفوض' };
  const isPending = o.status === 'pending';
  const time = o.createdAt?.toDate
    ? o.createdAt.toDate().toLocaleString('ar-MA')
    : 'غير محدد';

  const serviceIcon = { followers: '👥', views: '👁️', shares: '↗️', likes: '❤️' };

  return `
  <div class="order-card ${o.status}">
    <div class="card-header">
      <span class="order-id">#${o.orderId || o.id.slice(0,6).toUpperCase()}</span>
      <span class="status-badge ${o.status}">${statusLabel[o.status] || o.status}</span>
    </div>

    <div class="user-section">
      <div class="user-avatar">👤</div>
      <div>
        <div class="user-name">${escHtml(o.userName || 'مجهول')}</div>
        <div class="user-email">${escHtml(o.userEmail || '')}</div>
      </div>
    </div>

    <div class="card-info">
      <div class="info-row">
        <span class="info-label">📸 حساب</span>
        <span class="info-val username">${escHtml(o.username || '-')}</span>
      </div>
      <div class="info-row">
        <span class="info-label">${serviceIcon[o.service] || '⚙️'} خدمة</span>
        <span class="info-val">${escHtml(o.serviceName || o.service || '-')}</span>
      </div>
      <div class="info-row">
        <span class="info-label">📊 كمية</span>
        <span class="info-val">${o.qty || '-'}</span>
      </div>
      <div class="info-row">
        <span class="info-label">💰 سعر</span>
        <span class="info-val price">${o.price || '-'} درهم</span>
      </div>
    </div>

    <div class="card-time">${time}</div>

    <div class="card-actions">
      <button class="action-btn btn-approve ${!isPending?'done':''}"
        data-id="${o.id}" ${!isPending?'disabled':''}>
        ✅ موافقة
      </button>
      <button class="action-btn btn-reject ${!isPending?'done':''}"
        data-id="${o.id}" ${!isPending?'disabled':''}>
        ❌ رفض
      </button>
    </div>
  </div>`;
}

async function updateOrderStatus(docId, status) {
  try {
    const ref = adminDocRef(adminDb, 'orders', docId);
    await adminUpdateDoc(ref, { status });
    showToast(status === 'approved' ? '✅ تم قبول الطلب!' : '❌ تم رفض الطلب');
  } catch(e) {
    console.error(e);
    showToast('خطأ: ' + e.message);
  }
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function showToast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

/* Boot */
if (window.__adminAuth) init();
else window.addEventListener('admin-ready', init);

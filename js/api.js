/**
 * ============================================================
 * DMI SMART CAMPUS - SHARED API CLIENT
 * ============================================================
 */

const API_URL = 'https://script.google.com/macros/s/AKfycbxqdum1O0Vdjrh2GH0ocb1DzKfzeMmIlMkbK9N_u5L2PMPNE7cOLMhhd3EmH17eluvdoQ/exec';

// A private Google session stays in its own tab. Never promote a password login.
function campusOwnerTab(){
  try {return JSON.parse(sessionStorage.getItem('dmi_director_v1')||'null')}catch(_){return null}
}
function campusToken(){
  return campusOwnerTab()?.token||localStorage.getItem('dmi_token')||'';
}
function campusStandardAdmin(user){
  return user?.role==='admin'&&!user.owner;
}
function clearCampusLogin(){
  if(campusOwnerTab())sessionStorage.removeItem('dmi_director_v1');
  else localStorage.clear();
}
async function apiCall(action, params = {}) {
  const token = action==='campusOwnerEntry'?'':campusToken();
  const body = JSON.stringify({ action, token, ...params });
  
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      mode: 'cors',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: body
    });
    
    const data = await response.json();
    
    if (data.error === 'Invalid or expired session') {
      if(token!==campusToken())return null;
      clearCampusLogin();
      window.location.href = 'login.html';
      return null;
    }
    
    if(data?.success&&action==='createStudent')window.DMIAdmissionTargets?.refresh(true);
    return courseViewData(data);
  } catch (err) {
    console.error('API error:', err);
    return { success: false, error: 'Network error: ' + err.message };
  }
}

function getUser() {
  const director=campusOwnerTab();
  if(director)return director.user;
  const u = localStorage.getItem('dmi_user');
  if(!u)return null;
  const staff=JSON.parse(u);
  if(staff)delete staff.owner;
  return staff;
}

function setSession(token, user) {
  if(user?.owner===true&&user.userId==='DMI-DIRECTOR'&&user.role==='admin'&&token.startsWith('director.')){
    sessionStorage.setItem('dmi_director_v1',JSON.stringify({token,user}));
    return;
  }
  sessionStorage.removeItem('dmi_director_v1');
  localStorage.setItem('dmi_token', token);
  localStorage.setItem('dmi_user', JSON.stringify(user));
}

function logout() {
  const director=campusOwnerTab();
  if(director){
    fetch(API_URL,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({action:'campusOwnerLogout',token:director.token})}).catch(()=>{});
  }
  clearCampusLogin();
  window.location.href = 'login.html';
}

function requireAuth(allowedRoles = []) {
  const user = getUser();
  if (!user) {
    window.location.href = 'login.html';
    return null;
  }
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    alert('Access denied for your role');
    window.location.href = 'login.html';
    return null;
  }
  return user;
}

function showToast(message, type = 'info') {
  const colors = {
    success: 'bg-emerald-600',
    error: 'bg-rose-600',
    info: 'bg-slate-800',
    warning: 'bg-amber-600'
  };
  
  const toast = document.createElement('div');
  toast.style.cssText = `position:fixed;top:1.5rem;right:1.5rem;z-index:50;padding:0.75rem 1.25rem;border-radius:8px;color:white;box-shadow:0 10px 25px rgba(0,0,0,0.2);max-width:24rem;font-weight:500;transform:translateX(120%);transition:transform 300ms;`;
  
  const bgs = { success: '#059669', error: '#dc2626', info: '#1e293b', warning: '#d97706' };
  toast.style.background = bgs[type] || bgs.info;
  toast.textContent = message;
  document.body.appendChild(toast);
  
  setTimeout(() => toast.style.transform = 'translateX(0)', 50);
  setTimeout(() => {
    toast.style.transform = 'translateX(120%)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function showLoader(show = true) {
  let loader = document.getElementById('global-loader');
  if (show) {
    if (!loader) {
      loader = document.createElement('div');
      loader.id = 'global-loader';
      loader.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.4);backdrop-filter:blur(4px);z-index:50;display:flex;align-items:center;justify-content:center;';
      loader.innerHTML = `<div style="background:white;border-radius:1rem;padding:1.5rem 2rem;box-shadow:0 25px 50px rgba(0,0,0,0.25);display:flex;align-items:center;gap:1rem;"><div style="width:1.5rem;height:1.5rem;border:2px solid #1e3a8a;border-top-color:transparent;border-radius:9999px;animation:spin 0.8s linear infinite"></div><span style="font-weight:500;color:#334155">Loading...</span></div>`;
      document.body.appendChild(loader);
    }
  } else if (loader) {
    loader.remove();
  }
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatTime(timeStr) {
  if (!timeStr) return '-';
  return timeStr.toString().substring(0, 5);
}


// Shared course identity rules. Preserve C, C++ and C# as different courses.
const DMI_COURSE_ALIASES={autocat:'autocad',phython:'python',webdovelopment:'webdevelopment',hardware:'computerhardware',hardwara:'computerhardware',grapic:'graphicdesign',starter:'starters'};
const DMI_COURSE_LABELS={};
['AutoCAD','DITEC','DPCA','DOA','DMO','DWD','DVPM','DGD','MS Office','Web Development','Graphic Design','Computer Hardware','Programming','JAVA','PYTHON','C','C++','C#','JCCS','JCGA','JCCP','JCDG','JDCS','JDGA','JCDC','JCDS','JJDGA','STARTERS','MOVERS','FLYERS','KET','IELTS','PTE','A1','Foundation','Spoken English','Business English','Diploma in English Part 1','Diploma in English Part 2','Beauty','Tailoring','Cake Icing','Aari Work','Other','IT','English','School IT','Level 1','Level 3','QB','Quikbook','Canva','Software Engineering','PC Application','Video Production','Photoshop','Computer Science','Computer Networks','Webdesiging','Typing','Database Systems','IT Management','Cloud Computing','Cybersecurity','SINGALA'].forEach(name=>DMI_COURSE_LABELS[name.normalize('NFKC').toLowerCase().replace(/[\s._-]+/g,'')]=name);
function courseKey(name){const key=String(name||'').normalize('NFKC').trim().toLowerCase().replace(/[\s._-]+/g,'');return DMI_COURSE_ALIASES[key]||key;}
function courseDisplayName(name){const clean=String(name||'').normalize('NFKC').trim().replace(/\s+/g,' ');return DMI_COURSE_LABELS[courseKey(clean)]||clean;}
function isCourseChoice(name){const key=courseKey(name);return !!key&&/[a-z\u0080-\uffff]/i.test(key)&&!['female','adhn','autocadghghgh','auto'].includes(key);}
function courseViewData(value,context=''){
  if(Array.isArray(value)){
    if(context==='courses'){
      const seen=new Set();return value.map(item=>typeof item==='string'?courseDisplayName(item):Object.assign({},item,{name:courseDisplayName(item.name)})).filter(item=>{const name=typeof item==='string'?item:item.name,key=(typeof item==='string'?'':(item.department||item.category||'')+':')+courseKey(name);if(!isCourseChoice(name)||seen.has(key))return false;seen.add(key);return true;});
    }
    return value.map(item=>courseViewData(item));
  }
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,['Course','CourseName','courseName'].includes(key)||key==='course'&&typeof v==='string'?courseDisplayName(v):courseViewData(v,key)]));
  return value;
}

// Admission target figures are requested only for signed-in admin/reception accounts.
(function(){const source=document.currentScript?.src;if(!source)return;window.DMIAdmissionTargetBaseURL=new URL('../',source).href;const scriptURL=new URL('admission-targets.js?office=40',source).href;function loadStaffTargets(){let u;try{u=getUser();}catch(e){return;}if(!u||!['admin','reception'].includes(u.role)||!campusToken())return;const script=document.createElement('script');script.src=scriptURL;script.defer=true;document.head.appendChild(script);}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',loadStaffTargets,{once:true});else loadStaffTargets();})();

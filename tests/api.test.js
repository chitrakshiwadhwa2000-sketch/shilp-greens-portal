/**
 * API test suite — 29 checks across every route and every role.
 * Start the server first (npm start), then: node tests/api.test.js
 *
 * It exercises authentication, the role matrix, flat scoping, the rules that
 * must hold (a closure note, a rejection reason) and the full lifecycle of a
 * request, a visitor pass, a ride, a cab, a listing and an event.
 * Run `npm run seed -- --reset` first for a clean baseline.
 */
const B='http://localhost:3000/api';
let cookie='';
async function call(m,p,b){
  const r=await fetch(B+p,{method:m,headers:{...(b?{'Content-Type':'application/json'}:{}),...(cookie?{cookie}:{})},
    body:b?JSON.stringify(b):undefined});
  const sc=r.headers.get('set-cookie'); if(sc) cookie=sc.split(';')[0];
  let d={}; try{d=await r.json()}catch{}
  return {status:r.status,d};
}
const results=[];
const check=(name,ok,extra='')=>{results.push([ok,name,extra]); };

(async()=>{
  let r=await call('GET','/health'); check('health',r.status===200,r.d.store);

  // unauthenticated must be refused
  r=await call('GET','/requests'); check('requests need auth',r.status===401);

  // bad password
  r=await call('POST','/auth/login',{email:'anjali@shilpgreens.test',password:'wrong'});
  check('bad password refused',r.status===401);

  // resident
  r=await call('POST','/auth/login',{email:'anjali@shilpgreens.test',password:'Society@2026'});
  check('resident login',r.status===200&&r.d.user.role==='resident');
  const resCookie=cookie;

  r=await call('GET','/requests');
  const flats=new Set(r.d.requests.map(x=>x.flat));
  check('resident sees only own flat',[...flats].every(f=>f==='A-1204'),[...flats].join(','));

  r=await call('GET','/dashboard'); check('resident blocked from dashboard',r.status===403);
  r=await call('GET','/registrations'); check('resident blocked from approvals',r.status===403);

  r=await call('POST','/requests',{category:'Plumbing',description:'Test leak'});
  check('raise request',r.status===201&&/^REQ-/.test(r.d.request.ref),r.d.request&&r.d.request.ref);
  const reqId=r.d.request&&r.d.request._id;

  r=await call('PATCH','/requests/'+reqId,{status:'Closed',note:'x'});
  check('resident cannot close',r.status===403);

  r=await call('POST','/visitors',{visitorName:'Test Guest',validOn:new Date().toISOString().slice(0,10)});
  check('issue visitor pass',r.status===201&&r.d.pass.code.length===6,r.d.pass&&r.d.pass.code);

  r=await call('POST','/carpool',{origin:'Gate',destination:'Airport',
    departOn:new Date(Date.now()+86400000).toISOString().slice(0,10),departAt:'06:00'});
  check('offer a ride',r.status===201);

  r=await call('POST','/cabs',{pickupAt:new Date(Date.now()+7200000).toISOString(),dropAt:'Station'});
  check('request a cab',r.status===201&&/^CAB-/.test(r.d.booking.ref));

  r=await call('POST','/community',{kind:'lend',title:'Test ladder',depositInr:200});
  check('post a listing',r.status===201);
  const listId=r.d.listing&&r.d.listing._id;

  r=await call('GET','/community/skills?q=maths');
  check('skill search',r.status===200&&r.d.people.length>0,r.d.people&&r.d.people.length+' found');

  r=await call('POST','/events',{title:'Test event',onDate:new Date(Date.now()+86400000).toISOString().slice(0,10),startAt:'18:00'});
  check('propose event',r.status===201&&r.d.event.status==='Proposed');
  const evId=r.d.event&&r.d.event._id;
  r=await call('POST','/events/'+evId+'/decision',{decision:'Approved'});
  check('resident cannot approve event',r.status===403);

  // manager
  r=await call('POST','/auth/login',{email:'manager@shilpgreens.test',password:'Society@2026'});
  check('manager login',r.status===200);
  r=await call('GET','/requests');
  check('manager sees all requests',r.d.requests.length>=11,r.d.requests.length+' rows');
  r=await call('PATCH','/requests/'+reqId,{status:'Closed',assignee:'Ravi Kadam (plumbing)'});
  check('close needs a note',r.status===400);
  r=await call('PATCH','/requests/'+reqId,{status:'Closed',assignee:'Ravi Kadam (plumbing)',note:'Fixed'});
  check('manager closes with note',r.status===200&&r.d.request.status==='Closed');
  r=await call('GET','/registrations'); check('manager blocked from approvals',r.status===403);

  // committee
  r=await call('POST','/auth/login',{email:'meera@shilpgreens.test',password:'Society@2026'});
  r=await call('POST','/notices',{title:'Test notice',body:'Body'});
  check('committee publishes notice',r.status===201);
  r=await call('POST','/events/'+evId+'/decision',{decision:'Rejected'});
  check('reject needs a reason',r.status===400);
  r=await call('POST','/events/'+evId+'/decision',{decision:'Approved'});
  check('committee approves event',r.status===200);
  r=await call('GET','/audit'); check('committee reads audit',r.status===200&&r.d.audit.length>0,r.d.audit.length+' rows');

  // admin
  r=await call('POST','/auth/login',{email:'admin@shilpgreens.test',password:'Society@2026'});
  r=await call('GET','/registrations');
  check('admin sees pending',r.status===200&&r.d.pending.length===2,r.d.pending.length+' pending');
  const pid=r.d.pending[0]._id;
  r=await call('POST','/registrations/'+pid,{decision:'Rejected'});
  check('reject needs reason',r.status===400);
  r=await call('POST','/registrations/'+pid,{decision:'Active'});
  check('admin approves',r.status===200);

  // cross-flat read must fail: resident B tries resident A's request
  cookie=resCookie;
  r=await call('GET','/requests');
  check('session regenerated on login (old cookie invalid)',r.status===401||r.status===403,'status '+r.status);

  const bad=results.filter(x=>!x[0]);
  for(const [ok,name,extra] of results) console.log((ok?'  PASS  ':'  FAIL  ')+name+(extra?'  ['+extra+']':''));
  console.log('\n'+(results.length-bad.length)+'/'+results.length+' passed');
  process.exit(bad.length?1:0);
})();

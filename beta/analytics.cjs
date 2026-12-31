'use strict';
const {timingSafeEqual,randomBytes}=require('node:crypto');
const {exact,digest,uuid}=require('./store.cjs');
const DAY=86400000,ages=[1,3,7,14,30],day=t=>Math.floor(t/DAY);
const denied={status:'denied'},ok={status:'ok'};
const caps={tour:60000,daily:3600000,endless:3600000,boss:600000,duel:120000};

const catalog=require('./features.json');
function validProgress(p){
  const bounded=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  if(!exact(p,['seconds','hits','misses','combo','features','heat'])||!bounded(p.seconds,60)||
     !bounded(p.hits,1000)||!bounded(p.misses,1000)||!bounded(p.combo,p.hits)||
     !p.features||typeof p.features!=='object'||Array.isArray(p.features))return false;
  const h=p.heat,m=p.features.mega_hit;
  if(!exact(h,['fever','inferno','multiple','empty','invalid'])||
     !Object.values(h).every(n=>bounded(n,1000))||h.fever>p.hits||h.inferno>h.fever||
     h.multiple>(m?.triggers??0)||h.empty+h.invalid+(m?.triggers??0)>(m?.attempts??0))return false;
  return Object.entries(p.features).every(([name,f])=>{
    if(!Object.hasOwn(catalog,name)||!exact(f,['opportunities','attempts','triggers','choices','picks']))return false;
    const {opportunities,attempts,triggers,choices,picks}=f;
    return bounded(opportunities,1000)&&bounded(attempts,opportunities)&&bounded(triggers,attempts)&&
      bounded(choices,opportunities)&&bounded(picks,Math.min(attempts,choices))&&
      attempts-picks<=opportunities-choices&&
      (!['multi_hit','draft_link'].includes(name)||(opportunities<=p.hits+p.misses&&triggers<=p.hits));
  });
}

function analytics({sql,transaction,exec},clock,adminHash,enabled){
  exec(`CREATE TABLE IF NOT EXISTS guests(
    owner TEXT PRIMARY KEY, since INTEGER NOT NULL, first INTEGER NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS child_invites(hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS child_grants(owner TEXT PRIMARY KEY, since INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS child_days(owner TEXT REFERENCES child_grants ON DELETE CASCADE,
      day INTEGER, PRIMARY KEY(owner,day)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS guest_expiry ON guests(expires);
    CREATE TABLE IF NOT EXISTS guest_days(
      owner TEXT REFERENCES guests ON DELETE CASCADE, day INTEGER, PRIMARY KEY(owner,day)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS guest_visits ON guest_days(day,owner);
    CREATE TABLE IF NOT EXISTS guest_runs(
      owner TEXT REFERENCES guests ON DELETE CASCADE, id TEXT, day INTEGER, at INTEGER,
      mode TEXT, level INTEGER, ms INTEGER, state TEXT, PRIMARY KEY(owner,id)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS guest_activity ON guest_runs(day,owner);
    CREATE TABLE IF NOT EXISTS guest_progress(
      owner TEXT, id TEXT, seconds INTEGER, hits INTEGER, misses INTEGER, combo INTEGER,
      fever INTEGER, inferno INTEGER, multiple INTEGER, empty INTEGER, invalid INTEGER,
      PRIMARY KEY(owner,id), FOREIGN KEY(owner,id) REFERENCES guest_runs ON DELETE CASCADE) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS guest_features(
      owner TEXT, id TEXT, name TEXT, opportunities INTEGER, attempts INTEGER,
      triggers INTEGER, choices INTEGER, picks INTEGER, PRIMARY KEY(owner,id,name),
      FOREIGN KEY(owner,id) REFERENCES guest_runs ON DELETE CASCADE) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS guest_revoked(owner TEXT PRIMARY KEY, expires INTEGER);`);
  // Issued only after the operator has recorded parental permission out of band.
  // This capability cannot log in to a cloud account.
  function childInvite(){
    const code=randomBytes(24).toString('base64url');
    sql('INSERT INTO child_invites VALUES(?,?)').run(digest(code),clock()+7*DAY);
    return code;
  }
  function clean(now){
    sql('DELETE FROM child_invites WHERE expires<=?').run(now);
    sql('DELETE FROM child_grants WHERE since<=?').run(now-90*DAY);
    sql('DELETE FROM guests WHERE expires<=?').run(now);
    sql('DELETE FROM guest_revoked WHERE expires<=?').run(now);
  }
  function saveProgress(owner,{id,progress:p}){
    if(!p)return;
    sql('INSERT OR REPLACE INTO guest_progress VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .run(owner,id,p.seconds,p.hits,p.misses,p.combo,p.heat.fever,p.heat.inferno,p.heat.multiple,p.heat.empty,p.heat.invalid);
    for(const [name,f] of Object.entries(p.features))
      sql('INSERT OR REPLACE INTO guest_features VALUES(?,?,?,?,?,?,?,?)')
        .run(owner,id,name,f.opportunities,f.attempts,f.triggers,f.choices,f.picks);
  }
  function ingest(token,b){
    if(!token)return denied;
    const owner=digest('guest-v1:'+token),now=clock();
    if(b.op==='forget'&&exact(b,['op'])){
      return transaction(()=>{
        sql('DELETE FROM child_grants WHERE owner=?').run(owner);
        sql('DELETE FROM guests WHERE owner=?').run(owner);
        // No activity remains. Refuse delayed requests even if deletion arrived first.
        sql('INSERT OR REPLACE INTO guest_revoked VALUES(?,?)').run(owner,now+91*DAY);
        return ok;
      });
    }
    if(!enabled)return denied;
    const {op,since,at,id,mode,level,ms,state}=b;
    const child=sql('SELECT since FROM child_grants WHERE owner=?').get(owner);
    if(op==='bindChild'){
      if(!exact(b,['op','code','since'])||typeof b.code!=='string'||!/^[-_a-zA-Z0-9]{32}$/.test(b.code)||
         !Number.isSafeInteger(since)||Math.abs(since-now)>120000||child||
         sql('SELECT 1 FROM guests WHERE owner=? UNION SELECT 1 FROM guest_revoked WHERE owner=?').get(owner,owner))return denied;
      return transaction(()=>{
        if(!sql('DELETE FROM child_invites WHERE hash=? AND expires>?').run(digest(b.code),now).changes)return denied;
        sql('INSERT INTO child_grants VALUES(?,?)').run(owner,since);
        return ok;
      });
    }
    if(child){
      if(op!=='childDay'||!exact(b,['op','day'])||!Number.isSafeInteger(b.day)||
         child.since<=now-90*DAY||b.day<day(child.since)||b.day<day(now)-7||b.day>day(now))return denied;
      sql('INSERT OR IGNORE INTO child_days VALUES(?,?)').run(owner,b.day);
      return ok;
    }
    const fields=['op','at','since','adult','policy'];
    if(b.adult!==true||b.policy!==1||!Number.isSafeInteger(since)||!Number.isSafeInteger(at)||
       since<=now-90*DAY||since>at||at>now+120000||at<now-7*DAY)return denied;
    if(op==='round'){
      if(mode==='tour'){
        fields.push('progress');
        if(!validProgress(b.progress))return denied;
      }
      if(!exact(b,[...fields,'id','mode','level','ms','state'])||!uuid(id)||
         typeof mode!=='string'||!Object.hasOwn(caps,mode)||!Number.isInteger(level)||
         (mode==='tour'?(level<1||level>50):level!==0)||
         !Number.isInteger(ms)||ms<0||ms>caps[mode]||ms>now-at+120000||
         !['active','quit',...(mode==='tour'?['won','lost']:['done'])].includes(state))return denied;
    }else if(op!=='visit'||!exact(b,fields))return denied;
    return transaction(()=>{
      if(sql('SELECT 1 FROM guest_revoked WHERE owner=?').get(owner))return denied;
      const guest=sql('SELECT since FROM guests WHERE owner=?').get(owner);
      if(guest&&guest.since!==since)return denied;
      const d=day(at);
      if(op==='round'){
        const old=sql('SELECT * FROM guest_runs WHERE owner=? AND id=?').get(owner,id);
        if(old){
          if(old.at!==at||old.mode!==mode||old.level!==level)return denied;
          if(old.state==='active'&&ms>=old.ms){
            sql('UPDATE guest_runs SET ms=?,state=? WHERE owner=? AND id=?').run(ms,state,owner,id);
            saveProgress(owner,b);
          }
          return ok;
        }
        if(sql('SELECT count(*) n FROM guest_runs WHERE owner=? AND day=?').get(owner,d).n>=500)return denied;
      }
      sql(`INSERT INTO guests VALUES(?,?,?,?) ON CONFLICT(owner)
           DO UPDATE SET first=min(first,excluded.first)`).run(owner,since,d,since+90*DAY);
      sql('INSERT OR IGNORE INTO guest_days VALUES(?,?)').run(owner,d);
      if(op==='round'){
        sql('INSERT INTO guest_runs VALUES(?,?,?,?,?,?,?,?)').run(owner,id,d,at,mode,level,ms,state);
        saveProgress(owner,b);
      }
      return ok;
    });
  }
  function report(token,b){
    if(!token||!adminHash||!/^[a-f0-9]{64}$/.test(adminHash)||
       !timingSafeEqual(Buffer.from(digest(token),'hex'),Buffer.from(adminHash,'hex'))||
       !exact(b,['days'])||![7,14,30,60].includes(b.days))return denied;
    const now=clock(),today=day(now),from=today-b.days+1;
    clean(now);
    const rows=Array.from({length:b.days},(_,i)=>({day:i+from,visitors:0,fresh:0,players:0,runs:0,ms:0,finished:0}));
    const merge=data=>data.forEach(r=>Object.assign(rows[r.day-from],r));
    merge(sql('SELECT day,count(*) visitors FROM guest_days WHERE day BETWEEN ? AND ? GROUP BY day').all(from,today));
    merge(sql('SELECT first day,count(*) fresh FROM guests WHERE first BETWEEN ? AND ? GROUP BY first').all(from,today));
    const stats=`count(DISTINCT owner) players,count(*) runs,sum(ms) ms,
                 sum(state IN ('won','lost','done')) finished`;
    const range=' FROM guest_runs WHERE day BETWEEN ? AND ? ';
    merge(sql('SELECT day,'+stats+range+'GROUP BY day').all(from,today));
    const visitors=sql('SELECT count(DISTINCT owner) n FROM guest_days WHERE day BETWEEN ? AND ?').get(from,today).n;
    const modes=sql('SELECT mode,'+stats+range+'GROUP BY mode ORDER BY runs DESC').all(from,today);
    const levels=sql("SELECT level,sum(state='won') wins,"+stats+range+"AND mode='tour' GROUP BY level ORDER BY level").all(from,today);
    const progress=sql(`SELECT level,count(DISTINCT CASE WHEN state='won' THEN owner END) winners,
      sum(hits) hits,sum(misses) misses,sum(combo) combos,
      sum(fever>0) feverGames,sum(inferno>0) infernoGames,sum(fever) fevers,sum(inferno) infernos,
      sum(multiple) multiple,sum(empty) empty,sum(invalid) invalid,
      sum(seconds>=15) at15,sum(seconds>=30) at30,sum(seconds>=45) at45,
      sum(state='quit') quits,sum(state='active') incomplete
      FROM guest_runs JOIN guest_progress USING(owner,id)
      WHERE day BETWEEN ? AND ? GROUP BY level`).all(from,today);
    for(const r of progress)Object.assign(levels.find(l=>l.level===r.level),r);
    // Aggregate across levels independently. Summing level users would double count them.
    const features=sql(`WITH decisions AS (
        SELECT level,owner,name,opportunities,attempts,triggers,choices,picks
        FROM guest_runs JOIN guest_features USING(owner,id) WHERE day BETWEEN ? AND ?
      ), per_player AS (
        SELECT scope,name,owner,count(*) games,sum(opportunities>0) eligibleGames,
          sum(triggers>0) usedGames,sum(opportunities) opportunities,sum(attempts) attempts,
          sum(triggers) triggers,sum(choices) choices,sum(picks) picks
        FROM (SELECT level scope,* FROM decisions UNION ALL SELECT 0 scope,* FROM decisions)
        GROUP BY scope,name,owner
      ) SELECT scope level,name,count(*) players,sum(games) games,sum(eligibleGames) eligibleGames,
        sum(usedGames) usedGames,sum(eligibleGames>0) eligible,sum(usedGames>0) users,
        sum(eligibleGames>=2 AND usedGames>0) repeatBase,sum(usedGames>=2) repeatUsers,
        sum(opportunities) opportunities,sum(attempts) attempts,sum(triggers) triggers,
        sum(choices) choices,sum(picks) picks FROM per_player GROUP BY scope,name ORDER BY scope,name`)
      .all(from,today);
    // One row per returning profile/day, never per play. Exclude partial return days.
    const cohorts=rows.filter(r=>r.fresh).map(({day,fresh})=>({day,fresh,
      returns:ages.map(age=>day+age<today?0:null)}));
    const index=new Map(cohorts.map(c=>[c.day,c]));
    for(const r of sql(`SELECT first,day-first age,count(DISTINCT owner) n
      FROM guest_runs JOIN guests USING(owner)
      WHERE day>=? AND day<? AND first>=? AND day-first IN (1,3,7,14,30)
      GROUP BY first,day`).all(from,today,from)){
      index.get(r.first).returns[ages.indexOf(r.age)]=r.n;
    }
    const retention=ages.map((age,i)=>{
      let eligible=0,returned=0;
      for(const c of cohorts)if(c.returns[i]!==null){eligible+=c.fresh;returned+=c.returns[i];}
      return {age,eligible,returned};
    });
    // Day zero is the first observed play, never the invitation or its redemption.
    const counts=sql(`WITH starts AS (SELECT owner,min(day) first FROM child_days GROUP BY owner)
      SELECT first,day-first age,count(*) n FROM starts JOIN child_days USING(owner)
      WHERE first BETWEEN ? AND ? AND day<=? AND day-first IN (0,1,3,7,14,30)
      GROUP BY first,day`).all(from,today,today);
    const childRetention=ages.map(age=>{
      let eligible=0,returned=0;
      for(const row of counts)if(row.first+age<today){
        if(row.age===0)eligible+=row.n;
        if(row.age===age)returned+=row.n;
      }
      return {age,eligible,returned};
    });
    return {status:'ok',childRetention,enabled,now,visitors,rows,levels,catalog,features,modes,retention,cohorts};
  }
  return {clean,ingest,report,childInvite};
}
module.exports={analytics};

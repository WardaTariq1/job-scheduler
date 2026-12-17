import {fail,required,number,id,now,words,similarity,completion} from './server.mjs';
export const serviceName="Task Clock";
export const operations=[
  {
    "path": "/api/schedule",
    "title": "Schedule job",
    "description": "Create delayed or recurring tasks.",
    "method": "POST",
    "example": {
      "name": "Daily total",
      "kind": "sum",
      "payload": {
        "values": [
          4,
          7,
          9
        ]
      },
      "delaySeconds": 0,
      "intervalSeconds": 0
    }
  },
  {
    "path": "/api/tick",
    "title": "Run due jobs",
    "description": "Claim and execute the next due batch.",
    "method": "POST",
    "example": {
      "limit": 10
    }
  },
  {
    "path": "/api/jobs",
    "title": "Scheduled jobs",
    "description": "Review state and next execution time.",
    "method": "GET",
    "example": {}
  },
  {
    "path": "/api/runs",
    "title": "Execution history",
    "description": "Inspect actual results and errors.",
    "method": "GET",
    "example": {}
  },
  {
    "path": "/api/cancel",
    "title": "Cancel job",
    "description": "Cancel queued/retry work.",
    "method": "POST",
    "example": {
      "id": "paste-job-id"
    }
  }
];
export function setup(db){db.exec(`CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,name TEXT,kind TEXT,payload TEXT,due INTEGER,interval_ms INTEGER,status TEXT,attempts INTEGER,lease_until INTEGER);CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,job_id TEXT REFERENCES jobs(id),status TEXT,output TEXT,created TEXT);`);}
export const handlers={

 'POST /api/schedule':(d,b)=>{const name=required(b.name,'name'),kind=required(b.kind,'kind');if(!['echo','sum','webhook'].includes(kind))fail('Unknown task kind');const delay=number(b.delaySeconds??0,'delaySeconds')*1000,interval=number(b.intervalSeconds??0,'intervalSeconds')*1000;if(interval>0&&interval<1000)fail('Repeat interval must be >=1 second');const job={id:id(),name,kind,payload:b.payload||{},due:Date.now()+delay,interval_ms:interval,status:'queued',attempts:0,lease_until:0};d.prepare('INSERT INTO jobs VALUES(?,?,?,?,?,?,?,?,?)').run(job.id,name,kind,JSON.stringify(job.payload),job.due,interval,'queued',0,0);return job;},
 'POST /api/tick':async(d,b)=>{const count=Math.min(25,Math.floor(number(b.limit??10,'limit',1))),t=Date.now();const jobs=d.prepare("SELECT * FROM jobs WHERE (status IN ('queued','retry') AND due<=?) OR (status='running' AND lease_until<=?) ORDER BY due LIMIT ?").all(t,t,count),results=[];for(const j of jobs){const claim=d.prepare("UPDATE jobs SET status='running',lease_until=?,attempts=attempts+1 WHERE id=? AND ((status IN ('queued','retry') AND due<=?) OR (status='running' AND lease_until<=?))").run(t+60000,j.id,t,t);if(!claim.changes)continue;let status='completed',output;try{const p=JSON.parse(j.payload);if(j.kind==='echo')output=p;else if(j.kind==='sum'){if(!Array.isArray(p.values)||p.values.some(v=>typeof v!=='number'||!Number.isFinite(v)))throw Error('values must contain finite numbers');output={total:p.values.reduce((a,b)=>a+b,0)};}else{if(!process.env.JOB_WEBHOOK)throw Error('Webhook not configured');const r=await fetch(process.env.JOB_WEBHOOK,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:j.id,payload:p}),signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Webhook HTTP '+r.status);output={status:r.status};}}catch(e){output={error:e.message};status=j.attempts>=4?'failed':'retry';}
 d.exec('BEGIN');try{d.prepare('INSERT INTO runs VALUES(?,?,?,?,?)').run(id(),j.id,status,JSON.stringify(output),now());const next=status==='completed'&&j.interval_ms>0?'queued':status;d.prepare("UPDATE jobs SET status=?,due=?,lease_until=0,attempts=? WHERE id=? AND status='running'").run(next,Date.now()+(next==='queued'?j.interval_ms:1000*2**j.attempts),next==='queued'?0:j.attempts+1,j.id);d.exec('COMMIT');}catch(e){d.exec('ROLLBACK');throw e;}results.push({id:j.id,status,output});}return results;},
 'GET /api/jobs':d=>d.prepare('SELECT * FROM jobs ORDER BY due').all().map(j=>({...j,payload:JSON.parse(j.payload)})),
 'GET /api/runs':d=>d.prepare('SELECT * FROM runs ORDER BY created DESC LIMIT 200').all().map(r=>({...r,output:JSON.parse(r.output)})),
 'POST /api/cancel':(d,b)=>({cancelled:d.prepare("UPDATE jobs SET status='cancelled' WHERE id=? AND status IN ('queued','retry')").run(required(b.id,'id')).changes===1})

};

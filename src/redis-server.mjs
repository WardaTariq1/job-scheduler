import {createServer} from 'node:http';
import {Queue} from 'bullmq';
import {createHash,randomUUID} from 'node:crypto';
import {connection,queueName} from './redis-config.mjs';
const queue=new Queue(queueName,{connection});
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});}
function text(v,name){if(typeof v!=='string'||!v.trim())fail(name+' is required');return v.trim();}
function seconds(v){const n=Number(v||0);if(!Number.isFinite(n)||n<0)fail('Invalid delay or interval');return n*1000;}
async function list(){const jobs=await queue.getJobs(['waiting','active','delayed','completed','failed','prioritized'],0,199);return Promise.all(jobs.map(async j=>({id:j.id,name:j.name,data:j.data,status:await j.getState(),attempts:j.attemptsMade,result:j.returnvalue,error:j.failedReason})))}

async function dispatch(method,path,b){
 if(method==='GET'&&path==='/api/jobs')return list();
 if(method==='GET'&&path==='/api/runs')return (await list()).filter(j=>['completed','failed'].includes(j.status));
 if(method==='POST'&&path==='/api/schedule'){const name=text(b.name,'name'),kind=text(b.kind,'kind');if(!['echo','sum','webhook'].includes(kind))fail('Unknown task kind');const delay=seconds(b.delaySeconds),interval=seconds(b.intervalSeconds);if(interval&&interval<1000)fail('Repeat interval must be at least one second');const jobId=randomUUID();const job=await queue.add(kind,{name,payload:b.payload||{}},{jobId,delay,attempts:5,backoff:{type:'exponential',delay:1000},...(interval?{repeat:{every:interval}}:{})});return {id:job.id,repeatKey:job.repeatJobKey||null,status:await job.getState()};}
 if(method==='POST'&&path==='/api/cancel'){if(b.repeatKey){await queue.removeRepeatableByKey(text(b.repeatKey,'repeatKey'));return {cancelled:true};}const job=await queue.getJob(text(b.id,'id'));if(!job)fail('Job not found',404);if(await job.getState()==='active')fail('Job is active',409);await job.remove();return {cancelled:true};}
 fail('Not found',404);
}

const server=createServer(async(req,res)=>{res.setHeader('Content-Type','application/json');try{if(req.url==='/health'){res.end(JSON.stringify({ok:true,storage:'redis'}));return;}if(process.env.APP_API_KEY&&req.headers.authorization!=='Bearer '+process.env.APP_API_KEY)fail('Unauthorized',401);let raw='';for await(const c of req){raw+=c;if(raw.length>1048576)fail('Body too large',413);}let body={};if(raw)try{body=JSON.parse(raw)}catch{fail('Invalid JSON');}res.end(JSON.stringify(await dispatch(req.method,req.url,body)));}catch(e){res.writeHead(e.status||500).end(JSON.stringify({error:e.status?e.message:'Operation failed'}));}});
server.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1');
const stop=async()=>{server.close();await queue.close();await connection.quit();process.exit(0)};process.on('SIGINT',stop);process.on('SIGTERM',stop);

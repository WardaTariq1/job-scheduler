import {Worker} from 'bullmq';
import {connection,queueName} from './redis-config.mjs';
const worker=new Worker(queueName,async job=>{

 const payload=job.data.payload;
 if(job.name==='echo')return payload;
 if(job.name==='sum'){if(!Array.isArray(payload.values)||payload.values.some(v=>typeof v!=='number'||!Number.isFinite(v)))throw Error('values must contain finite numbers');return {total:payload.values.reduce((a,b)=>a+b,0)};}
 if(!process.env.JOB_WEBHOOK)throw Error('Webhook not configured');
 const response=await fetch(process.env.JOB_WEBHOOK,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:job.id,payload}),signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Webhook HTTP '+response.status);return {status:response.status};

},{connection,concurrency:5});
worker.on('failed',(job,error)=>console.error(job?.id,error.message));
worker.on('error',error=>console.error(error.message));
const stop=async()=>{await worker.close();await connection.quit();process.exit(0)};process.on('SIGINT',stop);process.on('SIGTERM',stop);

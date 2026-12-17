const base=process.env.SERVICE_URL||'http://127.0.0.1:3000';
const interval=Math.max(1000,Number(process.env.WORKER_INTERVAL_MS||5000));
let stopped=false;process.on('SIGTERM',()=>{stopped=true;});process.on('SIGINT',()=>{stopped=true;});
while(!stopped){try{const response=await fetch(base+'/api/tick',{method:'POST',headers:{'Content-Type':'application/json',...(process.env.APP_API_KEY?{Authorization:'Bearer '+process.env.APP_API_KEY}:{})},body:JSON.stringify({limit:10}),signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('HTTP '+response.status);console.log(await response.json());}catch(e){console.error(e.message);}await new Promise(resolve=>setTimeout(resolve,interval));}

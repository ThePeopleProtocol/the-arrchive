// Local UI preview only. Never starts the package runtime or contacts its services.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {sources}=require('../.mos/arrchive/source-setup.cjs');
const root=path.resolve(__dirname,'../.mos/arrchive');
const port=Number(process.env.PREVIEW_PORT||4173);
let scenario='mixed',job=null,quality='balanced',generation=0;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function send(response,status,value){response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});response.end(JSON.stringify(value));}
function start(preset){
  if(job?.running)return;
  const current={preset,running:true,results:sources.filter(row=>row.preset===preset).map(({id,name})=>({id,name,status:'waiting'})),sync:'waiting'};
  const run=++generation;job=current;
  void(async()=>{
    for(let i=0;i<current.results.length;i++){
      if(run!==generation)return;
      const row=current.results[i];row.status='testing';await sleep(3600);
      if(run!==generation)return;
      row.status=scenario==='existing'?'already configured':scenario==='success'?'added':i===1||preset==='additional'&&i===2?'unavailable; manage manually for details':i===2?'already configured':'added';
    }
    current.sync='requesting';await sleep(1600);
    if(run!==generation)return;
    current.sync='requested; check movie and series readiness below';current.running=false;
  })();
}
const server=http.createServer(async(request,response)=>{
  try{
    const url=new URL(request.url,'http://127.0.0.1:'+port),route=url.pathname;
    if(request.method==='POST'||request.method==='PUT'){
      if(request.headers.origin&&request.headers.origin!=='http://127.0.0.1:'+port&&request.headers.origin!=='http://localhost:'+port)return send(response,403,{error:'Use the local preview origin.'});
      let raw='';for await(const chunk of request){raw+=chunk;if(raw.length>4096)return send(response,413,{});}
      const body=raw?JSON.parse(raw):{};
      if(route==='/api/source-setup'){
        if(!['selected','additional'].includes(body.preset))return send(response,400,{error:'Unknown preset'});
        start(body.preset);return send(response,200,{job});
      }
      if(route==='/api/quality'){quality=body.quality;return send(response,200,{quality});}
      if(route==='/api/quick-connect')return send(response,400,{error:'This is a local preview. No device was paired.'});
      if(route==='/api/login'||route==='/api/logout')return send(response,200,{});
      return send(response,404,{});
    }
    if(request.method!=='GET')return send(response,405,{});
    if(route==='/api/sign-in')return send(response,200,{mos:true});
    if(route==='/api/source-setup')return send(response,200,{sources,job});
    if(route==='/api/status')return send(response,200,{
      canManage:true,authMode:'mos',username:'owner@example.test',quality,ready:true,storage:true,
      sources:job?.results.filter(row=>['added','already configured'].includes(row.status)).length||0,
      searchable:{movies:1,series:1},
      urls:{watch:'/preview/jellyfin',requests:'/preview/seerr',sources:'/preview/prowlarr',movies:'/preview/radarr',series:'/preview/sonarr',downloads:'/preview/qbittorrent'},watchSignIn:'/preview/jellyfin'
    });
    if(route.startsWith('/preview/')){
      response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      return response.end('<!doctype html><link rel="stylesheet" href="/web.css"><main><h1>Local UI preview</h1><p>This link opens the real service in the installed app. No service is contacted in this preview.</p><a href="/">Back to the project</a></main>');
    }
    if(route==='/'){
      if(url.searchParams.has('scenario')){scenario=['mixed','success','existing'].includes(url.searchParams.get('scenario'))?url.searchParams.get('scenario'):'mixed';job=null;generation++;}
      let html=fs.readFileSync(path.join(root,'web.html'),'utf8');
      const options=[['mixed','Mixed results'],['success','All reachable'],['existing','Already configured']].map(([value,label])=>'<option value="'+value+'"'+(scenario===value?' selected':'')+'>'+label+'</option>').join('');
      const banner='<aside class="preview-banner"><strong>LOCAL UI PREVIEW</strong><span>Simulated checks. No trackers, downloads or lab services are contacted.</span><form method="get"><label>Demo outcome<select name="scenario">'+options+'</select></label><button>Reset demo</button></form></aside>';
      html=html.replace('<body>','<body>'+banner).replace('</head>','<style>.preview-banner{max-width:912px;margin:16px auto 0;padding:16px 20px;border:1px dashed #7b8a83;border-radius:12px;background:#fff}.preview-banner>strong{font-size:.7rem;letter-spacing:.1em;color:#526960}.preview-banner>span{display:block;font-size:.85rem;margin:5px 0 12px}.preview-banner form{gap:10px}.preview-banner label{font-size:.8rem;max-width:240px}.preview-banner select,.preview-banner button{font-size:.85rem;padding:8px 12px}@media(max-width:600px){.preview-banner{margin:12px 16px 0}}</style></head>');
      response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return response.end(html);
    }
    const allowed=['/web.js','/web.css'];
    if(!allowed.includes(route)&&!/^\/brand\/[a-z]+\.svg$/.test(route))return send(response,404,{});
    const file=path.join(root,route.slice(1));if(!fs.existsSync(file))return send(response,404,{});
    const type=route.endsWith('.js')?'text/javascript':route.endsWith('.css')?'text/css':'image/svg+xml';
    response.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'});response.end(fs.readFileSync(file));
  }catch{send(response,500,{error:'The local preview could not complete this action.'});}
});
server.listen(port,'127.0.0.1',()=>console.log('Local UI preview: http://127.0.0.1:'+port+'/'));
server.on('error',error=>{console.error(error.message);process.exitCode=1;});

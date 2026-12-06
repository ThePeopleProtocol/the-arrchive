const readline=require('node:readline');
const {provision,SetupError}=require('./runtime.cjs');
(async()=>{
  const lines=readline.createInterface({input:process.stdin,terminal:false});let account;
  for await(const line of lines){if(line.length>4096)throw new Error('Invalid account input');account=JSON.parse(line);break;}lines.close();
  try{await provision(account);console.log(JSON.stringify({result:'updated'}));}
  finally{if(account)account.password=null;}
})().catch(error=>{console.log(JSON.stringify({error:error instanceof SetupError?error.kind:'failed',detail:error instanceof SetupError?error.message:'Arrchive could not finish account setup. Retry after its services are ready.'}));process.exitCode=1;});

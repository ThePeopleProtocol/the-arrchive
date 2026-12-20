const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const http=require('node:http');
const net=require('node:net');
const {selectedMedia,matches}=require('./workflow_media.cjs');

function bencode(value){
  if(Buffer.isBuffer(value))return Buffer.concat([Buffer.from(value.length+':'),value]);
  if(typeof value==='string')return bencode(Buffer.from(value));
  if(typeof value==='number')return Buffer.from('i'+value+'e');
  if(Array.isArray(value))return Buffer.concat([Buffer.from('l'),...value.map(bencode),Buffer.from('e')]);
  return Buffer.concat([Buffer.from('d'),...Object.keys(value).sort().flatMap(key=>[bencode(key),bencode(value[key])]),Buffer.from('e')]);
}

module.exports=async function workflow({apps,root,run,request,until,redactions,importMode='hardlink',submitRequest=null,onArtifact=async()=>{},verifyPlayback=async()=>{},automaticAvailability=false}){
  assert(['hardlink','copy'].includes(importMode));
  const address=process.env.FIXTURE_BIND_ADDRESS;
  assert(net.isIPv4(address),'Set FIXTURE_BIND_ADDRESS to the disposable lab private IPv4 address');
  assert(/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address),'The fixture must bind a private address');
  const media=selectedMedia();
  const player=[...apps.values()].find(item=>item.role==='player'),downloader=apps.get('qbittorrent'),manager=apps.get(media.manager);
  const archive=process.env.ARRCHIVE_ARCHIVE||'';assert(['','zip','rar'].includes(archive));
  if(archive)assert(apps.has('unpackerr'),'Archive qualification requires the real extractor');
  const name=archive?media.name.replace(/\.mp4$/,'.'+archive):media.name;
  const file=path.join(root,name),generated=path.join(root,media.name),inside='/cache/arrchive-generated-'+path.basename(root)+'.mp4';
  await onArtifact({kind:'player-cache',path:inside});
  // Generated test bars carry a real metadata title solely to exercise matching and import.
  await run('docker',['exec',player.container,'/usr/lib/jellyfin-ffmpeg/ffmpeg','-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=blue:s='+(media.name.includes('.720p.')?'1280x720':'1920x1080')+':r=2','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t',media.type==='tv'?'1200':'600','-c:v','libx264','-preset','ultrafast','-b:v','1500k','-minrate','1500k','-maxrate','1500k','-bufsize','3000k','-x264-params','nal-hrd=cbr:force-cfr=1','-c:a','aac','-b:a','96k','-movflags','+faststart',inside],{timeout:300000});
  await run('docker',['cp',player.container+':'+inside,generated]);
  const generatedDigest=crypto.createHash('sha256').update(fs.readFileSync(generated)).digest('hex');
  if(archive)await run('python3',[path.join(__dirname,'archive_fixture.py'),generated,file,archive]);
  const bytes=fs.readFileSync(file),pieceLength=262144,pieces=[];
  for(let offset=0;offset<bytes.length;offset+=pieceLength)pieces.push(crypto.createHash('sha1').update(bytes.subarray(offset,offset+pieceLength)).digest());
  let torrent,hash,base;
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://fixture');
    if(url.pathname==='/fixture.torrent' && torrent){res.writeHead(200,{'Content-Type':'application/x-bittorrent'}).end(torrent);return;}
    if(url.pathname==='/api'){
      const caps='<?xml version="1.0"?><caps><server version="1.0" title="Generated Arrchive fixture"/><limits max="100" default="100"/><searching><search available="yes" supportedParams="q"/><movie-search available="yes" supportedParams="q,imdbid,tmdbid"/><tv-search available="yes" supportedParams="q,tvdbid,season,ep"/></searching><categories><category id="2000" name="Movies"><subcat id="2040" name="HD"/></category><category id="5000" name="TV"><subcat id="5040" name="HD"/></category></categories></caps>';
      const identifiers=media.type==='tv'?`<torznab:attr name="tvdbid" value="${media.tvdbId}"/><torznab:attr name="season" value="1"/><torznab:attr name="episode" value="1"/>`:'<torznab:attr name="imdb" value="1254207"/>';
      const rss=`<?xml version="1.0"?><rss version="2.0" xmlns:torznab="http://torznab.com/schemas/2015/feed"><channel><title>Generated Arrchive fixture</title><description>Generated test bars only</description><link>${base}/</link><torznab:response offset="0" total="1"/><item><title>${name.replace(/\.mp4$/,'')}</title><guid isPermaLink="false">${hash}</guid><link>${base}/fixture.torrent</link><pubDate>${new Date().toUTCString()}</pubDate><size>${bytes.length}</size><enclosure url="${base}/fixture.torrent" length="${bytes.length}" type="application/x-bittorrent"/><torznab:attr name="category" value="${media.torznabCategory}"/><torznab:attr name="seeders" value="1"/><torznab:attr name="peers" value="1"/><torznab:attr name="infohash" value="${hash}"/><torznab:attr name="tmdbid" value="${media.tmdbId}"/>${identifiers}</item></channel></rss>`;
      res.writeHead(200,{'Content-Type':'application/xml'}).end(url.searchParams.get('t')==='caps'?caps:rss);return;
    }
    if(req.url!=='/'+name){res.writeHead(404).end();return;}
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(Number(range[2]),bytes.length-1):bytes.length-1;
    if(start>end||start>=bytes.length){res.writeHead(416).end();return;}
    res.writeHead(range?206:200,{'Content-Length':end-start+1,'Accept-Ranges':'bytes','Content-Type':'application/octet-stream',...(range?{'Content-Range':`bytes ${start}-${end}/${bytes.length}`}:{})});
    if(req.method==='HEAD')res.end();else fs.createReadStream(file,{start,end}).pipe(res);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,address,resolve);});
  try{
    const info={length:bytes.length,name,'piece length':pieceLength,pieces:Buffer.concat(pieces),private:1};
    hash=crypto.createHash('sha1').update(bencode(info)).digest('hex');
    await onArtifact({kind:'torrent',hash});
    base=`http://${address}:${server.address().port}`;
    torrent=bencode({info,'url-list':[base+'/'+name]});
    const automatic=process.env.ARRCHIVE_INDEXER==='1';
    if(automatic){
      const schema=(await request('prowlarr','/api/v1/indexer/schema')).find(row=>row.name==='Generic Torznab');assert(schema);
      const profile=(await request('prowlarr','/api/v1/appprofile')).find(row=>row.enableAutomaticSearch);assert(profile);
      const indexer={...schema,name:'Arrchive generated fixture '+path.basename(root),enable:true,priority:25,appProfileId:profile.id,fields:schema.fields.map(field=>({...field,...(field.name==='baseUrl'?{value:base}:field.name==='apiKey'?{value:'lab-fixture-only'}:{})}))};
      const {createSetup,identity}=require('../../.mos/arrchive/source-setup.cjs');
      const setup=createSetup({authorized:async()=>true,catalog:[{preset:'selected',id:identity(indexer),name:indexer.name,url:base}],request:async(service,route,options)=>{
        if(route.endsWith('/schema'))return [indexer];
        if(route.endsWith('/appprofile'))return [profile];
        return request(service,route,options);
      }});
      setup.start('selected');await until('Automatic source setup completes',async()=>assert(!setup.snapshot().running));
      assert.equal(setup.snapshot().results[0].status,'added');
      const created=(await request('prowlarr','/api/v1/indexer')).find(row=>row.name===indexer.name);assert(created);
      await onArtifact({kind:'indexer',id:created.id,name:created.name});
      setup.start('selected');await until('Repeated source setup completes',async()=>assert(!setup.snapshot().running));
      assert.equal(setup.snapshot().results[0].status,'already configured');
      assert.equal((await request('prowlarr','/api/v1/indexer')).filter(row=>row.name===indexer.name).length,1);
      console.log('SOURCE_SETUP_NATIVE_TEST_SAVE_SYNC_AND_IDEMPOTENCE_PASSED');
      await until('Prowlarr synchronizes the generated source',async()=>assert((await request(media.manager,'/api/v3/indexer')).some(row=>row.name.startsWith(indexer.name))));
      console.log('WORKFLOW_INDEXER_SYNCHRONIZED');
    }
    const createdRequest=submitRequest?await submitRequest(media):await request('seerr','/api/v1/request',{method:'POST',data:{mediaType:media.type,mediaId:media.tmdbId,is4k:false,...(media.type==='tv'?{seasons:[1]}:{})}});
    await onArtifact({kind:'request',id:createdRequest.id,mediaId:createdRequest.media?.id});
    const entry=await until('Seerr request reaches '+media.manager,async()=>{const found=(await request(media.manager,'/api/v3/'+media.collection)).find(row=>matches(row,media));assert(found);return found;});
    await onArtifact({kind:'library-entry',id:entry.id});
    console.log('WORKFLOW_REQUEST_ACCEPTED');
    if(!automatic){
      const form=new FormData();form.append('torrents',new Blob([torrent]),'fixture.torrent');form.append('category',media.category);form.append('savepath','/data/downloads/torrents/'+media.category);
      const added=await fetch(`http://${downloader.ip}:8080/api/v2/torrents/add`,{method:'POST',headers:{Authorization:'Bearer qbt_'+downloader.secrets.apiKey,Host:'qbittorrent:8080'},body:form,signal:AbortSignal.timeout(15000)});
      assert(added.ok,'qBittorrent accepts the local fixture torrent');
    }
    const completed=await until('qBittorrent webseed download',async()=>{const rows=await request('qbittorrent','/api/v2/torrents/info?hashes='+hash);assert.equal(rows.length,1);assert.equal(rows[0].progress,1);return rows[0];},180000);
    console.log('WORKFLOW_DOWNLOAD_COMPLETED');
    const diagnostics = () => require('./archive_diagnostics.cjs')({
      hash, media, archiveName: name, completed, manager, request, run,
    });
    const imported=await until(media.manager+' automatic completed-download import',async()=>{
      const row=media.type==='tv'?(await request('sonarr','/api/v3/episode?seriesId='+entry.id)).find(item=>item.seasonNumber===1&&item.episodeNumber===1):await request('radarr','/api/v3/movie/'+entry.id);
      assert(row?.hasFile);return row;
    },240000).catch(async error => {
      if (archive) await diagnostics();
      throw error;
    });
    if (archive) await diagnostics();
    const mediaFile=await request(media.manager,'/api/v3/'+media.fileCollection+'/'+imported[media.fileId]);
    const inode=async target=>(await run('docker',['exec',manager.container,'stat','-c','%d:%i:%h',target])).stdout.trim();
    const files=await request('qbittorrent','/api/v2/torrents/files?hash='+hash);assert.equal(files.length,1);
    const originalPath=path.posix.join(completed.save_path,files[0].name);
    const checksum=async target=>(await run('docker',['exec',manager.container,'sha256sum',target])).stdout.split(/\s/)[0];
    assert.equal(await checksum(mediaFile.path),generatedDigest,'Imported media differs from the generated original');
    let downloadedPath=originalPath;
    if(archive){
      const found=(await run('docker',['exec',manager.container,'find',completed.save_path,'-type','f','-name',media.name])).stdout.trim().split('\n').filter(Boolean);
      assert.equal(found.length,1,'Expected the generated extracted video');downloadedPath=found[0];
      assert.equal(await checksum(originalPath),crypto.createHash('sha256').update(bytes).digest('hex'),'Seeding archive changed during extraction');
      console.log('WORKFLOW_'+archive.toUpperCase()+'_AUTOMATIC_EXTRACTION_AND_ARCHIVE_PRESERVATION_PASSED');
    }
    await onArtifact({kind:'library-file',path:mediaFile.path});
    await onArtifact({kind:'download-file',path:downloadedPath});
    assert(downloadedPath.startsWith('/data/downloads/torrents/'+media.category+'/'),'Unexpected managed download path: '+downloadedPath);
    const original=await inode(downloadedPath),library=await inode(mediaFile.path);
    if(importMode==='hardlink'){
      assert.equal(original,library,'Import must preserve the torrent source as a hardlink');
      assert(Number(library.split(':')[2])>=2);
      console.log('WORKFLOW_HARDLINK_IMPORT_COMPLETED');
    }else{
      assert.notEqual(original.split(':').slice(0,2).join(':'),library.split(':').slice(0,2).join(':'));
      assert.equal(await checksum(downloadedPath),await checksum(mediaFile.path),'Copied import must preserve the complete downloaded file');
      console.log('WORKFLOW_COPY_IMPORT_COMPLETED');
    }
    const key=player.apiKey || (await run('docker',['exec',player.container,'cat','/config/mos-api-key'])).stdout.trim();redactions.push(key);
    const playerBase=`http://${player.ip}:8096`,headers={Authorization:`MediaBrowser Client="Arrchive Test", Device="Lab", DeviceId="arrchive-workflow", Version="1", Token="${key}"`};
    if(!automaticAvailability){
      const refreshed=await fetch(playerBase+'/Library/Refresh',{method:'POST',headers,signal:AbortSignal.timeout(20000)});assert(refreshed.ok,'Jellyfin library refresh returned '+refreshed.status);
    }
    const readerRoot=player.libraryRoot || Object.values(player.manifest.integrations).find(slot=>slot.apply.kind==='shared-storage').apply.path;
    const playerPath=path.posix.join(readerRoot,path.posix.relative('/data/media',mediaFile.path));
    const item=await until('Jellyfin indexes imported media',async()=>{const response=await fetch(playerBase+'/Items?Recursive=true&IncludeItemTypes='+media.itemType+'&Fields=Path,MediaSources',{headers,signal:AbortSignal.timeout(20000)});assert(response.ok);const data=await response.json();const found=data.Items.find(row=>row.Path===playerPath);assert(found);return found;},180000);
    let parentId=item.SeriesId;
    if(media.type==='tv'&&!parentId){
      const response=await fetch(playerBase+'/Items?Recursive=true&IncludeItemTypes=Series&Fields=Path,ProviderIds',{headers,signal:AbortSignal.timeout(20000)});assert(response.ok);
      const seriesPath=path.posix.join(readerRoot,path.posix.relative('/data/media',entry.path));
      parentId=(await response.json()).Items.find(row=>row.Path===seriesPath)?.Id;
      assert(parentId,'The generated episode must have a tracked series for cleanup');
    }
    await onArtifact({kind:'player-item',id:item.Id,...(media.type==='tv'?{parentId}:{})});
    if(automaticAvailability){
      await until('Seerr recognizes the indexed media',async()=>{
        const row=await request('seerr','/api/v1/request/'+createdRequest.id);
        const status=media.type==='tv'?row.media?.seasons?.find(season=>season.seasonNumber===1)?.status:row.media?.status;
        assert((media.type==='tv'?[4,5]:[5]).includes(status),'Seerr availability is '+status);
      },180000);
      console.log('WORKFLOW_AUTOMATIC_SEERR_AVAILABILITY_PASSED');
    }
    const stream=await fetch(playerBase+`/Videos/${item.Id}/stream?static=true`,{headers:{...headers,Range:'bytes=0-65535'},signal:AbortSignal.timeout(30000)});
    assert.equal(stream.status,206);assert.equal((await stream.arrayBuffer()).byteLength,65536);
    console.log('WORKFLOW_PLAYBACK_STREAM_VERIFIED');
    await verifyPlayback({itemId:item.Id});
    if(archive){
      const extractor=apps.get('unpackerr');
      await run('docker',['restart',extractor.container]);
      await until('Unpackerr resumes and cleans imported extraction only',async()=>{
        const present=await run('docker',['exec',manager.container,'test','-e',originalPath]);assert.equal(present.code,undefined);
        const sourceGone=await run('docker',['exec',manager.container,'test','!','-e',downloadedPath]);assert.equal(sourceGone.code,undefined);
        const digest=(await run('docker',['exec',manager.container,'sha256sum',mediaFile.path])).stdout.split(/\s/)[0];assert.equal(digest,generatedDigest);
      },420000);
      const after=(await request('qbittorrent','/api/v2/torrents/info?hashes='+hash))[0];assert(after&&after.progress===1);
      assert.equal((await run('docker',['exec',manager.container,'sha256sum',originalPath])).stdout.split(/\s/)[0],crypto.createHash('sha256').update(bytes).digest('hex'));
      console.log('UNPACKERR_RESTART_CLEANUP_PRESERVES_LIBRARY_AND_ORIGINAL_SEED');
    }
    return ['seerr-'+media.type+'-request',...(automatic?['prowlarr-source-sync','automatic-release-selection']:['explicit-fixture-torrent-add']),'qbittorrent-download',...(archive?[archive+'-automatic-extraction']:[]),'automatic-'+media.manager+'-import',importMode==='hardlink'?'hardlinked-library-file':'verified-copied-library-file','jellyfin-library-index','jellyfin-byte-range-stream',...(archive?['extractor-restart-resume','extraction-cleanup-keeps-library-and-seed']:[])];
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
};

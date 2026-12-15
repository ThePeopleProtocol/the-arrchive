const fixtures={
  movie:{type:'movie',tmdbId:10378,manager:'radarr',collection:'movie',fileCollection:'moviefile',fileId:'movieFileId',category:'movies',torznabCategory:2040,itemType:'Movie',name:'Big.Buck.Bunny.2008.1080p.WEB-DL.AAC2.0.H.264-ARRCHIVETEST.mp4'},
  tv:{type:'tv',tmdbId:58474,tvdbId:260586,manager:'sonarr',collection:'series',fileCollection:'episodefile',fileId:'episodeFileId',category:'tv',torznabCategory:5040,itemType:'Episode',name:'Cosmos.2014.S01E01.1080p.WEB-DL.AAC2.0.H.264-ARRCHIVETEST.mp4'},
};
function selectedMedia(){
  const media=fixtures[process.env.ARRCHIVE_MEDIA||'movie'];
  if(!media)throw Error('ARRCHIVE_MEDIA must be movie or tv');
  const quality=process.env.ARRCHIVE_QUALITY||'balanced';
  if(!['saver','balanced','bluray'].includes(quality))throw Error('Unknown fixture quality');
  return {...media,name:media.name.replace('1080p',quality==='saver'?'720p':'1080p').replace('WEB-DL',quality==='bluray'?'BluRay':'WEB-DL')};
}
const matches=(row,media)=>media.type==='tv'?row.tvdbId===media.tvdbId:row.tmdbId===media.tmdbId;
module.exports={selectedMedia,matches};
